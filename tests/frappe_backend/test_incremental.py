"""Progressive-refresh result boundaries; native scope is tested in Bench."""
import copy
import json
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from test_validation import frappe
from test_dashboards import panel
from aibyters_charts import api, dashboard_api as dash


class IncrementalTests(unittest.TestCase):
    def setUp(self):
        self.doc = SimpleNamespace(name='dashboard', modified='revision-1', config_json=json.dumps({'panels':[panel()]}))
        self.result = {'metadata':{'fetched_at':'2026-11-30T00:00:00Z'}, 'frame':{'rows':[{'value':42}]}}
        self.permissions = type('Denied', (Exception,), {})
        self.missing = type('Missing', (Exception,), {})
        self.timeout = type('Deadline', (Exception,), {})
        for p in [patch.object(api, '_system_user'), patch.object(dash, '_access'),
                  patch.object(dash, '_validate_panel'),
                  patch.object(frappe, 'PermissionError', self.permissions, create=True),
                  patch.object(frappe, 'DoesNotExistError', self.missing, create=True),
                  patch.object(frappe, 'QueryTimeoutError', self.timeout, create=True)]:
            p.start()
            self.addCleanup(p.stop)

    def run_panel(self, *, docs=None, execute=None, modified='revision-1', panel_id='p1'):
        with patch.object(frappe, 'get_doc', side_effect=docs or [self.doc, self.doc], create=True), \
             patch.object(dash, '_execute_panel', side_effect=execute, return_value=self.result) as query:
            value = dash.run_panel('dashboard', panel_id, modified)
        return value, query

    def test_success_is_fresh_version_bound_and_rechecks_access(self):
        result, query = self.run_panel()
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(result['result'], self.result)
        self.assertEqual(result['modified'], 'revision-1')
        self.assertEqual(dash._access.call_count, 2)
        self.assertEqual(query.call_count, 1)

    def test_stale_request_and_missing_panel_never_execute(self):
        for kwargs, code in [({'modified':'old'}, 'dashboard_changed'), ({'panel_id':'missing'}, 'panel_missing')]:
            with self.subTest(code=code):
                result, query = self.run_panel(**kwargs)
                self.assertEqual(result['error']['code'], code)
                self.assertEqual(result['status'], 'invalidated')
                query.assert_not_called()
                self.assertNotIn('result', result)

    def test_change_during_query_discards_values(self):
        changed = copy.copy(self.doc)
        changed.modified = 'revision-2'
        result, _ = self.run_panel(docs=[self.doc, changed])
        self.assertEqual(result['error']['code'], 'dashboard_changed')
        self.assertNotIn('result', result)

    def test_revoked_delivery_discards_values(self):
        dash._access.side_effect = [None, self.permissions('secret')]
        result, _ = self.run_panel()
        self.assertEqual(result['error']['code'], 'access_revoked')
        self.assertNotIn('result', result)
        self.assertNotIn('secret', json.dumps(result))

    def test_error_codes_and_no_raw_exception_or_payload_leak(self):
        for error, code, status in [(self.missing('secret'), 'dashboard_missing', 'invalidated'),
                                    (self.permissions('secret'), 'access_revoked', 'invalidated'),
                                    (self.timeout('secret'), 'query_timeout', 'error'),
                                    (frappe.ValidationError('secret'), 'panel_invalid', 'error'),
                                    (RuntimeError('secret SQL'), 'execution_failed', 'error')]:
            with self.subTest(code=code):
                result, _ = self.run_panel(execute=error)
                self.assertEqual(result['error']['code'], code)
                self.assertEqual(result['status'], status)
                self.assertNotIn('result', result)
                self.assertNotIn('secret', json.dumps(result))


if __name__ == '__main__':
    unittest.main()
