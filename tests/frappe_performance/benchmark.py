"""Opt-in, disposable-site benchmark; never run against a customer site.

Run with Bench's Python. See README.md for ownership, limits and interpretation.
Only fixture generation uses bulk insertion; measured reads use the real APIs.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import hashlib
import json
import math
import os
from pathlib import Path
import re
import resource
import secrets
import signal
import threading
import time
import traceback
from unittest.mock import patch
from urllib.parse import urlparse

import frappe
import requests

from aibyters_charts import dashboard_api, sharing_api


class HarnessError(RuntimeError):
    """Only static, non-sensitive harness diagnostics may be reported."""


def arguments():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--sites', required=True)
    p.add_argument('--expected-db', required=True, help='Exact disposable database name; never its password')
    p.add_argument('--url', default='http://127.0.0.1:8000')
    p.add_argument('--output', required=True)
    p.add_argument('--rows', type=int, choices=(1000, 100000), default=1000)
    p.add_argument('--recover', action='store_true', help='Clean only this output directory\'s recorded fixtures')
    return p.parse_args()


def summarize(values):
    ordered = sorted(values)
    if not ordered:
        return {'samples': 0}
    return {'samples': len(ordered), 'p50_ms': ordered[math.ceil(.5 * len(ordered)) - 1],
            'p95_ms': ordered[math.ceil(.95 * len(ordered)) - 1], 'max_ms': ordered[-1]}


def fixture_row(i):
    return {'scope': 'A' if i % 5 else 'B', 'category': '' if i % 17 == 0 else ['Core', 'Growth', 'Other'][i % 3],
            'amount_units': 0 if i % 29 == 0 else (i * 37 % 20001) - 10000,
            'observed_on': (date(2026, 1, 1) + timedelta(days=i % 90)).isoformat(),
            'status': 'Open' if i % 7 else 'Closed'}


GROUPS = [[], [], [('category', 'none')], [('observed_on', 'month')],
          [('status', 'none')], [('scope', 'none'), ('category', 'none')]]
OPS = [['count'], ['sum'], ['sum', 'count'], ['sum', 'count'], ['sum', 'min', 'max', 'count'], ['sum', 'count']]


def oracle(count, scope, window=False):
    """Independent streaming integer oracle; no database or production aggregation."""
    buckets = [defaultdict(lambda: {'n': 0, 'sum': 0, 'min': None, 'max': None}) for _ in GROUPS]
    total = 0
    for i in range(count):
        row = fixture_row(i)
        if scope != 'both' and row['scope'] != scope:
            continue
        if window and not '2026-01-15' <= row['observed_on'] <= '2026-02-28':
            continue
        total += 1
        for j, groups in enumerate(GROUPS):
            key = tuple(row[f][:7] + '-01' if interval == 'month' else row[f] for f, interval in groups)
            b = buckets[j][key]
            b['n'] += 1
            value = row['amount_units']
            if value is not None:
                b['sum'] += value
                b['min'] = value if b['min'] is None else min(b['min'], value)
                b['max'] = value if b['max'] is None else max(b['max'], value)
    frames = []
    for j, grouped in enumerate(buckets):
        if not GROUPS[j] and not grouped:
            grouped[()]  # Empty ungrouped count/sum is one zero row.
        rows = []
        for key, b in sorted(grouped.items()):
            out = {f'group_{n}': value for n, value in enumerate(key)}
            out.update({f'measure_{n}': b['n' if op == 'count' else op] for n, op in enumerate(OPS[j])})
            rows.append(out)
        frames.append(rows)
    return frames, total


def panels(source):
    result = []
    for i, groups in enumerate(GROUPS):
        columns = [f'group_{n}' for n in range(len(groups))] + [f'measure_{n}' for n in range(len(OPS[i]))]
        result.append({'id': f'p{i}', 'title': f'Benchmark panel {i + 1}', 'kind': 'table',
                       'source_doctype': source, 'encodings': {'columns': columns}, 'width': 6, 'height': 260,
                       'context_fields': {'company': 'scope', 'date': 'observed_on'},
                       'query': {'mode': 'aggregate', 'filters': [],
                                 'group_by': [{'field': f, 'interval': interval} for f, interval in groups],
                                 'measures': [{'field': '' if op == 'count' else 'amount_units',
                                               'operation': op, 'label': op} for op in OPS[i]]}})
    return result


class Benchmark:
    def __init__(self, args):
        self.args = args
        self.output = Path(args.output).resolve()
        self.output.mkdir(parents=True, exist_ok=True)
        self.manifest_file = self.output / 'ownership.json'
        self.started = time.monotonic()
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.requests = 0
        self.samples = []
        self.sessions = []
        self.report = {'passed': False, 'mode': 'cleanup_only' if args.recover else 'benchmark',
                       'workload': 'permission-aware aggregate HTTP, not browser rendering',
                       'rows': args.rows, 'cache_state': 'unknown OS/database; no application result cache',
                       'timing_method': 'monotonic wall clock; nearest-rank quantiles; no retries',
                       'controlled_deployment_qualified': False, 'errors': [], 'phases': []}
        self.m = {}

    def write_manifest(self):
        temp = self.output / 'ownership.tmp'
        temp.write_text(json.dumps(self.m, indent=2) + '\n')
        os.chmod(temp, 0o600)
        temp.replace(self.manifest_file)

    def gate(self):
        if self.stop.is_set() or (self.output / 'stop').exists() or time.monotonic() - self.started > 720:
            self.stop.set()
            raise HarnessError('Admission stopped by safety or time budget')
        available = next(int(line.split()[1]) * 1024 for line in Path('/proc/meminfo').read_text().splitlines()
                         if line.startswith('MemAvailable:'))
        if available < 1024 ** 3:
            self.stop.set()
            raise HarnessError('Docker VM memory headroom below 1 GiB')

    def preflight(self):
        url = urlparse(self.args.url)
        if url.scheme != 'http' or url.hostname not in ('127.0.0.1', 'localhost') or url.path not in ('', '/') or url.username or url.password or url.query or url.fragment:
            raise HarnessError('Only explicit loopback HTTP test servers are supported')
        os.chdir(Path(self.args.sites).resolve())
        frappe.init(site='charts.localhost')
        if not frappe.conf.allow_tests or frappe.conf.db_name != self.args.expected_db:
            raise HarnessError('Disposable database allowlist or allow_tests check failed')
        frappe.connect()
        if 'aibyters_charts' not in frappe.get_installed_apps():
            raise HarnessError('Chart app is not installed on the allowlisted database')
        frappe.set_user('Administrator')
        self.report['environment'] = {'frappe': frappe.__version__, 'database': frappe.db.sql('SELECT VERSION()')[0][0],
                                      'database_identity_sha256': hashlib.sha256(self.args.expected_db.encode()).hexdigest(),
                                      'logical_cpus_visible': os.cpu_count(), 'site': 'charts.localhost'}
        app_path = Path(dashboard_api.__file__).parent
        self.report['source_sha256'] = {name: hashlib.sha256((app_path / name).read_bytes()).hexdigest()
                                        for name in ('dashboard_api.py', 'query_engine.py', 'api.py', 'dashboard_permissions.py')}
        self.report['harness_sha256'] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
        for filename in ('cpu.max', 'memory.max'):
            path = Path('/sys/fs/cgroup') / filename
            self.report['environment']['cgroup_' + filename] = path.read_text().strip() if path.exists() else 'unavailable'
        if not self.args.recover:
            self.gate()

    def setup(self):
        if self.manifest_file.exists():
            raise HarnessError('Output directory already has an ownership manifest; use --recover or a new directory')
        run = secrets.token_hex(5)
        self.m = {'version': 1, 'run': run, 'marker': 'AI Byters benchmark ' + run,
                  'source': 'AB Perf Record ' + run, 'scope': 'AB Perf Scope ' + run,
                  'role': 'AB Perf Reader ' + run, 'users': [], 'user_permissions': [], 'dashboard': None,
                  'created_users': [], 'created_doctypes': [], 'created_role': False,
                  'database_identity_sha256': self.report['environment']['database_identity_sha256']}
        self.write_manifest()
        self.source, self.scope = self.m['source'], self.m['scope']
        for kind, name in [('DocType', self.source), ('DocType', self.scope), ('Role', self.m['role'])]:
            if frappe.db.exists(kind, name):
                raise HarnessError('Fixture collision; refusing to adopt an existing object')
        frappe.get_doc({'doctype': 'Role', 'role_name': self.m['role'], 'desk_access': 1}).insert()
        self.m['created_role'] = True
        self.write_manifest()
        permissions = [{'role': 'System Manager', 'read': 1, 'write': 1, 'create': 1, 'delete': 1},
                       {'role': self.m['role'], 'read': 1}]
        for name, fields in [(self.scope, [{'fieldname': 'label', 'label': 'Label', 'fieldtype': 'Data'}]),
                             (self.source, [{'fieldname': 'scope', 'label': 'Scope', 'fieldtype': 'Link', 'options': self.scope},
                                            {'fieldname': 'category', 'label': 'Category', 'fieldtype': 'Data'},
                                            {'fieldname': 'amount_units', 'label': 'Amount units', 'fieldtype': 'Int'},
                                            {'fieldname': 'observed_on', 'label': 'Date', 'fieldtype': 'Date'},
                                            {'fieldname': 'status', 'label': 'Status', 'fieldtype': 'Data'}])]:
            frappe.get_doc({'doctype': 'DocType', 'name': name, 'custom': 1, 'module': 'AI Byters Charts',
                            'description': self.m['marker'], 'fields': fields, 'permissions': permissions}).insert()
            self.m['created_doctypes'].append(name)
            self.write_manifest()
        for scope in ('A', 'B'):
            frappe.get_doc({'doctype': self.scope, 'label': scope}).insert(set_name=scope)
        self.credentials = []
        user_count = 20 if self.args.rows == 100000 else 3
        for i in range(user_count + 1):
            self.gate()
            user, password = f'ab-perf-{run}-{i}@example.invalid', secrets.token_urlsafe(28)
            self.m['users'].append(user)
            self.write_manifest()
            scope = 'denied' if i == user_count else 'both' if i == 0 else 'A' if i % 2 else 'B'
            roles = [{'role': 'Desk User'}] + ([] if scope == 'denied' else [{'role': self.m['role']}])
            frappe.get_doc({'doctype': 'User', 'email': user, 'first_name': 'Benchmark', 'enabled': 1,
                            'user_type': 'System User', 'send_welcome_email': 0, 'new_password': password,
                            'roles': roles}).insert()
            self.m['created_users'].append(user)
            self.write_manifest()
            if scope in ('A', 'B'):
                permission = frappe.get_doc({'doctype': 'User Permission', 'user': user, 'allow': self.scope,
                                             'for_value': scope, 'apply_to_all_doctypes': 1}).insert()
                self.m['user_permissions'].append(permission.name)
                self.write_manifest()
            self.credentials.append((user, password, scope))
        now = frappe.utils.now_datetime()
        fields = ['name', 'scope', 'category', 'amount_units', 'observed_on', 'status',
                  'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx']
        for start in range(0, self.args.rows, 1000):
            self.gate()
            batch = []
            for i in range(start, min(start + 1000, self.args.rows)):
                row = fixture_row(i)
                batch.append([f'{run}-{i:06}', *[row[f] for f in fields[1:6]], 'Administrator', now, now, 'Administrator', 0, 0])
            frappe.db.bulk_insert(self.source, fields, batch)
            frappe.db.commit()
        frappe.db.add_index(self.source, ['scope', 'observed_on'], 'ab_perf_scope_date')
        frappe.db.add_index(self.source, ['category'], 'ab_perf_category')
        self.report['fixture'] = {'distribution': '80% scope A, 20% scope B; 90 dates; 4 categories; zero and signed integer amounts',
                                  'indexes': ['scope,observed_on', 'category'], 'users': user_count,
                                  'row_creation': 'streamed batches of at most 1000; no application-result cache'}
        saved = dashboard_api.save_dashboard({'version': 1, 'title': self.m['marker'], 'theme': 'light', 'panels': panels(self.source)})
        self.m['dashboard'] = saved['name']
        self.write_manifest()
        modified = saved['modified']
        for user, _, _ in self.credentials:
            modified = sharing_api.set_access(saved['name'], user, 'view', modified)['modified']
        self.modified = modified
        frappe.db.commit()
        self.expected = {(scope, window): oracle(self.args.rows, scope, window)
                         for scope in ('A', 'B', 'both') for window in (False, True)}
        self.report['setup_seconds'] = round(time.monotonic() - self.started, 3)

    def check_result(self, response, scope, panel, window=False):
        if scope == 'denied':
            if response.get('status') != 'invalidated' or 'result' in response:
                raise HarnessError('Denied source returned data or an unexpected outcome')
            return
        expected, count = self.expected[(scope, window)]
        result = response.get('result', {})
        if response.get('status') != 'complete' or result.get('warnings') or not result.get('metadata', {}).get('complete'):
            raise HarnessError('Panel was not complete')
        if result['frame']['rows'] != expected[panel] or result['row_count'] != count:
            raise HarnessError('Exact frame or authorized source-count reconciliation failed')

    @staticmethod
    def context(window):
        return {'from_date': '2026-01-15', 'to_date': '2026-02-28'} if window else {}

    def native_baseline(self):
        for user, _, scope in self.credentials[:3]:
            frappe.set_user(user)
            for repeat in range(2):
                for panel in range(6):
                    self.gate()
                    db_times = []
                    original = frappe.db.sql
                    def timed(*args, **kwargs):
                        start = time.perf_counter()
                        try:
                            return original(*args, **kwargs)
                        finally:
                            db_times.append((time.perf_counter() - start) * 1000)
                    start = time.perf_counter()
                    with patch.object(frappe.db, 'sql', side_effect=timed):
                        response = dashboard_api.run_panel(self.m['dashboard'], f'p{panel}', self.modified, self.context(bool(repeat)))
                    self.check_result(response, scope, panel, bool(repeat))
                    self.samples.append({'phase': 'native', 'scope': scope, 'panel': panel, 'window': bool(repeat),
                                         'elapsed_ms': (time.perf_counter() - start) * 1000,
                                         'db_calls_ms': sum(db_times), 'db_calls': len(db_times), 'outcome': 'complete'})
        frappe.set_user('Administrator')

    def boundaries(self):
        self.expected[('empty', False)] = oracle(self.args.rows, 'empty')
        for index, other in ((1, 'B'), (2, 'A')):
            frappe.set_user(self.credentials[index][0])
            for panel in range(6):
                self.gate()
                response = dashboard_api.run_panel(self.m['dashboard'], f'p{panel}', self.modified, {'company': other})
                self.check_result(response, 'empty', panel)
        self.report['empty_scope_checks'] = 12
        if self.args.rows > 1000:
            frappe.set_user(self.credentials[0][0])
            panel = panels(self.source)[0]
            panel['query']['group_by'] = [{'field': 'name', 'interval': 'none'}]
            panel['encodings'] = {'columns': ['group_0', 'measure_0']}
            try:
                dashboard_api.preview_panel(panel)
            except frappe.ValidationError as error:
                if 'Aggregate output exceeds the chart row limit' not in str(error):
                    raise HarnessError('Unexpected group-limit rejection reason') from None
                self.report['excessive_groups'] = 'rejected without a partial frame'
            else:
                raise HarnessError('Oversized group output was not rejected')
        frappe.set_user('Administrator')

    def post(self, session, method, data):
        self.gate()
        with self.lock:
            self.requests += 1
            if self.requests > 700:
                self.stop.set()
                raise HarnessError('HTTP request budget exhausted')
        response = session.post(self.args.url.rstrip('/') + '/api/method/' + method, json=data,
                                timeout=(3, 15), allow_redirects=False)
        if response.status_code != 200:
            raise HarnessError('HTTP request failed with status ' + str(response.status_code))
        if len(response.content) > 128 * 1024:
            raise HarnessError('Response exceeded the harness bound')
        return response.json().get('message')

    def login(self):
        start = time.monotonic()
        for user, password, scope in self.credentials:
            session = requests.Session()
            session.trust_env = False
            session.headers['X-Frappe-Site-Name'] = 'charts.localhost'
            self.sessions.append((session, scope))
            self.post(session, 'login', {'usr': user, 'pwd': password})
        # This random owned dashboard proves the HTTP server reaches the seeded database.
        saved = self.post(self.sessions[0][0], 'aibyters_charts.dashboard_api.get_dashboard', {'name': self.m['dashboard']})
        if saved['config']['title'] != self.m['marker'] or saved['modified'] != self.modified:
            raise HarnessError('HTTP site/database identity mismatch')
        self.report['authentication_seconds'] = time.monotonic() - start

    def dashboard(self, index, phase, window=False, admitted=None):
        session, scope = self.sessions[index]
        started = time.perf_counter() if admitted is None else admitted
        for panel in range(6):
            self.gate()
            before = time.perf_counter()
            sample = {'phase': phase, 'scope': scope, 'panel': panel, 'window': window, 'outcome': 'failed'}
            try:
                response = self.post(session, 'aibyters_charts.dashboard_api.run_panel',
                                     {'name': self.m['dashboard'], 'panel_id': f'p{panel}',
                                      'modified': self.modified, 'context': self.context(window)})
                self.check_result(response, scope, panel, window)
                sample['outcome'] = 'denied' if scope == 'denied' else 'complete'
            except Exception:
                self.stop.set()
                raise
            finally:
                sample['elapsed_ms'] = (time.perf_counter() - before) * 1000
                with self.lock:
                    self.samples.append(sample)
        return (time.perf_counter() - started) * 1000

    def measure(self):
        self.native_baseline()
        self.boundaries()
        self.login()
        for window in (False, True):
            for index in range(3):
                self.dashboard(index, 'http_sequential', window)
        self.dashboard(len(self.sessions) - 1, 'denied_source')
        levels = [1] if self.args.rows == 1000 else [1, 5, 10, 20, 20, 20]
        for round_no, concurrency in enumerate(levels):
            self.gate()
            start = time.perf_counter()
            durations, failures = [], 0
            # Each user issues six sequential panel requests, matching progressive refresh.
            with ThreadPoolExecutor(max_workers=concurrency) as pool:
                futures = [pool.submit(self.dashboard, i, f'concurrency_{concurrency}', False, start)
                           for i in range(concurrency)]
                for future in futures:
                    try:
                        durations.append(future.result())
                    except Exception:
                        failures += 1
            elapsed = time.perf_counter() - start
            self.report['phases'].append({'concurrency': concurrency, 'round': round_no, 'elapsed_seconds': elapsed,
                                           'offered_dashboards': concurrency, 'completed_dashboards': len(durations),
                                           'failed_dashboards': failures, 'dashboard_ms': summarize(durations),
                                           'completed_dashboards_per_second': len(durations) / elapsed})
            if failures:
                raise HarnessError('Concurrent phase failed; no later load admitted')

    def cleanup(self):
        if not self.m:
            return
        run = self.m.get('run', '')
        if not re.fullmatch('[a-f0-9]{10}', run) or self.m.get('marker') != 'AI Byters benchmark ' + run:
            raise HarnessError('Invalid recovery ownership manifest')
        if self.m.get('database_identity_sha256') != self.report['environment']['database_identity_sha256']:
            raise HarnessError('Recovery database mismatch')
        expected = {'source': 'AB Perf Record ' + run, 'scope': 'AB Perf Scope ' + run, 'role': 'AB Perf Reader ' + run}
        if any(self.m.get(key) != value for key, value in expected.items()):
            raise HarnessError('Recovery identifier mismatch')
        frappe.set_user('Administrator')
        for session, _ in self.sessions:
            session.close()
        # Validate every owned identity before any cleanup mutation.
        if any(name not in (self.m['source'], self.m['scope']) for name in self.m['created_doctypes']):
            raise HarnessError('Recovery created DocType is outside the run')
        for user in self.m['created_users']:
            if not re.fullmatch(r'ab-perf-' + run + r'-\d{1,2}@example\.invalid', user):
                raise HarnessError('Recovery user is outside the run')
        for key in ('source', 'scope'):
            if self.m[key] not in self.m['created_doctypes']:
                continue
            if frappe.db.exists('DocType', self.m[key]):
                meta = frappe.get_doc('DocType', self.m[key])
                if not meta.custom or meta.module != 'AI Byters Charts' or meta.description != self.m['marker']:
                    raise HarnessError('DocType ownership changed; cleanup refused')
                if key == 'source' and frappe.db.count(self.m[key], {'name': ['not like', run + '-%']}):
                    raise HarnessError('Source table contains unowned records; cleanup refused')
                if key == 'scope' and frappe.db.count(self.m[key], {'name': ['not in', ['A', 'B']]}):
                    raise HarnessError('Scope table contains unowned records; cleanup refused')
        if self.m['created_role']:
            holders = frappe.get_all('Has Role', filters={'role': self.m['role']}, fields=['parent', 'parenttype'])
            if any(holder.parenttype != 'User' or holder.parent not in self.m['created_users'] for holder in holders):
                raise HarnessError('Role has unrelated holders; cleanup refused')
        name = self.m.get('dashboard')
        if name and frappe.db.exists('AI Byters Dashboard', name):
            doc = frappe.get_doc('AI Byters Dashboard', name)
            if doc.title != self.m['marker'] or doc.owner != 'Administrator':
                raise HarnessError('Dashboard ownership changed; cleanup refused')
            if set(json.loads(doc.shares_json or '{}')) - set(self.m['created_users']):
                raise HarnessError('Dashboard has unrelated recipients; cleanup refused')
            frappe.delete_doc('AI Byters Dashboard', name)
        for user in self.m['created_users']:
            for name in frappe.get_all('User Permission', filters={'user': user}, pluck='name'):
                permission = frappe.get_doc('User Permission', name)
                if permission.allow != self.m['scope'] or permission.for_value not in ('A', 'B'):
                    raise HarnessError('User gained unrelated permissions; cleanup refused')
                frappe.delete_doc('User Permission', name)
        for key in ('source', 'scope'):
            name = self.m[key]
            if name not in self.m['created_doctypes']:
                continue
            # Identifiers are fixed-prefix + validated hex; never accept a caller table name.
            if frappe.db.table_exists(name):
                frappe.db.delete(name)
            if frappe.db.exists('DocType', name):
                frappe.delete_doc('DocType', name)
            frappe.db.commit()  # Explicit boundary before owned-schema DDL.
            frappe.db.sql('DROP TABLE IF EXISTS `tab' + name + '`')
        from frappe.sessions import clear_sessions
        for user in self.m['created_users']:
            clear_sessions(user=user, force=True)
            if frappe.db.exists('User', user):
                frappe.delete_doc('User', user)
        if self.m['created_role'] and frappe.db.exists('Role', self.m['role']):
            frappe.delete_doc('Role', self.m['role'])
        frappe.db.commit()
        leftovers = any(frappe.db.exists('User', user) for user in self.m['users']) or any(
            frappe.db.exists('DocType', self.m[key]) or frappe.db.table_exists(self.m[key]) for key in ('source', 'scope'))
        if leftovers or frappe.db.exists('Role', self.m['role']) or (self.m.get('dashboard') and frappe.db.exists('AI Byters Dashboard', self.m['dashboard'])):
            raise HarnessError('Owned fixture cleanup verification failed')
        self.m['cleaned'] = True
        self.write_manifest()
        self.report['cleanup'] = 'verified: owned dashboard, tables, metadata, users and role removed; sessions cleared'

    def run(self):
        try:
            self.preflight()
            if self.args.recover:
                self.m = json.loads(self.manifest_file.read_text())
            else:
                self.setup()
                self.measure()
            self.report['passed'] = True
        except Exception as error:
            # Avoid raw framework exceptions, HTTP bodies, queries and credentials.
            self.report['errors'].append({'type': type(error).__name__, 'stage': 'setup_or_measurement',
                                          'message': str(error) if isinstance(error, HarnessError) else 'Framework error details suppressed',
                                          'frames': [{'file': Path(f.filename).name, 'line': f.lineno}
                                                     for f in traceback.extract_tb(error.__traceback__)[-3:]]})
        finally:
            try:
                self.cleanup()
            except Exception as error:
                self.report['passed'] = False
                self.report['errors'].append({'type': type(error).__name__, 'stage': 'cleanup',
                                              'message': str(error) if isinstance(error, HarnessError) else 'Framework error details suppressed',
                                              'frames': [{'file': Path(f.filename).name, 'line': f.lineno}
                                                         for f in traceback.extract_tb(error.__traceback__)[-3:]]})
                self.report['cleanup'] = 'incomplete; retain ownership.json and use --recover after inspection'
            self.report['request_count'] = self.requests
            self.report['python_maxrss_kib'] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            self.report['elapsed_seconds'] = time.monotonic() - self.started
            self.report['samples'] = self.samples
            self.report['panel_timings'] = {phase: summarize([s['elapsed_ms'] for s in self.samples
                                                             if s['phase'] == phase and s['outcome'] == 'complete'])
                                            for phase in sorted({s['phase'] for s in self.samples})}
            self.report['outcomes'] = {state: sum(s['outcome'] == state for s in self.samples)
                                       for state in ('complete', 'denied', 'failed')}
            (self.output / 'result.json').write_text(json.dumps(self.report, indent=2) + '\n')
            frappe.destroy()
        print(json.dumps({k: v for k, v in self.report.items() if k != 'samples'}, indent=2))
        return 0 if self.report['passed'] else 1


if __name__ == '__main__':
    benchmark = Benchmark(arguments())
    signal.signal(signal.SIGTERM, lambda *_: benchmark.stop.set())
    signal.signal(signal.SIGINT, lambda *_: benchmark.stop.set())
    raise SystemExit(benchmark.run())
