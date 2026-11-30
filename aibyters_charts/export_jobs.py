"""Bounded, site-local document export jobs.

Redis/RQ and the DocType contain metadata only. Request bindings, snapshots and
artifacts live outside private/files. Delivery repeats the permission-filtered
queries: arbitrary source permission hooks cannot be invalidated by a role hash.
This is an ordinary request-boundary check, not a transaction-wide scope proof.
"""
import copy
import datetime as dt
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import stat
import time
from urllib.parse import urlsplit
import uuid

import frappe

from . import api, dashboard_api as dash, snapshot_api

DOCTYPE = "AI Byters Export Job"
QUEUE = "aibyters_exports"
JOB_SECONDS = 240
EXPIRY_SECONDS = 3600
MAX_ACTIVE = 4
MAX_RETAINED = 32
MAX_STORAGE = 256 * 1024 * 1024
MAX_INPUT = 1024 * 1024
MAX_OUTPUT = 20 * 1024 * 1024
FORMATS = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}
ACTIVE = ("queued", "running", "cancelling")
TERMINAL = ("ready", "failed", "cancelled", "expired")
FIELDS = ["name", "requester", "dashboard", "export_format", "request_key", "status",
          "progress", "message", "expires_at", "deadline", "creation", "artifact_bytes"]
MESSAGES = {
    "queued": "Waiting for the export worker.",
    "running": "Preparing the document.",
    "ready": "Document is ready to download.",
    "failed": "Export could not be completed; check access and worker availability, then retry.",
    "cancelled": "Export cancelled.",
    "cancelling": "Cancellation requested; an executing query or render finishes within its deadline.",
    "expired": "Export expired or its saved content is no longer available; request a fresh export.",
}


class ExportFailure(Exception):
    """Internal failure deliberately carries no source or transport details."""


class ExportCancelled(ExportFailure):
    pass


def _now():
    # Frappe Datetime storage uses naive site-local values.
    from frappe.utils import now_datetime
    return now_datetime()


def _datetime(value):
    from frappe.utils import get_datetime
    return get_datetime(value)


def _id(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{32}", value):
        frappe.throw("Export is not available", frappe.PermissionError)
    return value


def _json(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True,
                      separators=(",", ":")).encode("utf-8")


def worker_config():
    """Server-owned configuration only; never include it in a public response."""
    url = frappe.conf.get("aibyters_report_worker_url")
    token = frappe.conf.get("aibyters_report_worker_token")
    if not isinstance(url, str) or not isinstance(token, str) or len(token) < 32:
        raise ExportFailure()
    try:
        parsed = urlsplit(url)
        if (parsed.scheme not in ("http", "https") or not parsed.hostname
                or parsed.username is not None or parsed.password is not None
                or parsed.query or parsed.fragment or parsed.path not in ("", "/")):
            raise ValueError()
        # Validate malformed/out-of-range port before making any request.
        parsed.port
        loopback = parsed.hostname.lower() == "localhost"
        try:
            loopback = loopback or ipaddress.ip_address(parsed.hostname).is_loopback
        except ValueError:
            pass
        if parsed.scheme == "http" and not loopback and not frappe.conf.get("aibyters_report_allow_http"):
            raise ValueError()
        if any(ord(c) < 33 for c in token) or any(ord(c) < 33 for c in url):
            raise ValueError()
    except (ValueError, TypeError):
        raise ExportFailure() from None
    return url.rstrip("/") + "/v1/render", token


def enabled():
    try:
        worker_config()
        workers = frappe.conf.get("workers", {})
        return isinstance(workers, dict) and QUEUE in workers
    except ExportFailure:
        return False


def _base(create=False):
    private = Path(frappe.get_site_path("private"))
    # Site path is administrator-owned. Reject symlinks from private onward;
    # resolve alone would turn a symlink into apparent containment.
    if private.is_symlink() or not private.is_dir():
        raise ExportFailure()
    base = private / "aibyters_exports"
    if base.is_symlink():
        raise ExportFailure()
    if create:
        base.mkdir(mode=0o700, exist_ok=True)
        os.chmod(base, 0o700)
    if not base.exists():
        return base
    if not base.is_dir() or base.resolve().parent != private.resolve():
        raise ExportFailure()
    return base


def _directory(job, create=False):
    job = _id(job)
    base = _base(create)
    target = base / job
    if target.is_symlink():
        raise ExportFailure()
    if create:
        target.mkdir(mode=0o700, exist_ok=True)
        os.chmod(target, 0o700)
    if target.exists() and (not target.is_dir() or target.resolve().parent != base.resolve()):
        raise ExportFailure()
    return target


def _write(job, filename, content):
    if filename not in ("binding.json", "snapshot.json", "artifact"):
        raise ExportFailure()
    directory = _directory(job, create=True)
    target = directory / filename
    if target.is_symlink():
        raise ExportFailure()
    temporary = directory / (".partial-" + uuid.uuid4().hex)
    fd = os.open(str(temporary), os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, target)
        os.chmod(target, 0o600)
    finally:
        temporary.unlink(missing_ok=True)


def _read(job, filename, limit):
    if filename not in ("binding.json", "snapshot.json", "artifact"):
        raise ExportFailure()
    target = _directory(job) / filename
    if target.is_symlink():
        raise ExportFailure()
    fd = os.open(str(target), os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
    with os.fdopen(fd, "rb") as stream:
        if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
            raise ExportFailure()
        value = stream.read(limit + 1)
    if len(value) > limit:
        raise ExportFailure()
    return value


def _remove(job):
    """Remove only regular owned files, never recurse into unknown directories."""
    directory = _directory(job)
    if not directory.exists():
        return
    for item in directory.iterdir():
        if item.is_symlink() or not item.is_file():
            raise ExportFailure()
        if item.name not in ("binding.json", "snapshot.json", "artifact") and not re.fullmatch(r"\.partial-[0-9a-f]{32}", item.name):
            raise ExportFailure()
    for item in directory.iterdir():
        item.unlink()
    directory.rmdir()


def _lock(purpose, timeout=300, blocking_timeout=5):
    cache = frappe.cache
    # v15 exposes a callable RedisWrapper, v16 also exposes the object.
    if not hasattr(cache, "lock"):
        cache = cache()
    return cache.lock(cache.make_key("aibyters_exports:" + purpose), timeout=timeout,
                      blocking_timeout=blocking_timeout)


def _load(job, for_update=False):
    row = frappe.db.get_value(DOCTYPE, _id(job), FIELDS, as_dict=True, for_update=for_update)
    if row is None:
        frappe.throw("Export is not available", frappe.PermissionError)
    return row


def _update(job, status, progress=0, **extra):
    frappe.db.set_value(DOCTYPE, _id(job), {"status": status, "progress": progress,
        "message": MESSAGES[status], **extra}, update_modified=False)


def _transition(job, expected, status, progress=0, **extra):
    # Locking reads see the latest committed row under MariaDB REPEATABLE READ.
    # A cancel must never be overwritten by a stale worker's next progress write.
    row = _load(job, for_update=True)
    if row.status in ("cancelling", "cancelled", "expired"):
        raise ExportCancelled()
    if row.status != expected:
        raise ExportFailure()
    _update(job, status, progress, **extra)


def metadata(row):
    return {"job": row.name, "status": row.status, "progress": row.progress or 0,
            "message": MESSAGES.get(row.status, MESSAGES["failed"]),
            "expires_at": str(row.expires_at)}


def owned(job):
    api._system_user()
    row = _load(job)
    if row.requester != frappe.session.user:
        frappe.throw("Export is not available", frappe.PermissionError)
    return row


def _binding(row):
    value = json.loads(_read(row.name, "binding.json", api.MAX_BYTES * 2))
    if (not isinstance(value, dict) or value.get("requester") != row.requester
            or value.get("name") != row.dashboard or value.get("format") != row.export_format
            or hashlib.sha256(_json(value)).hexdigest() != row.request_key):
        raise ExportFailure()
    return value


def _finish(job, status):
    _remove(job)
    _update(job, status, artifact_bytes=0)


def reconcile(row):
    """Bound stale/crashed work even if a worker died before its finally block."""
    status = None
    if _datetime(row.expires_at) <= _now():
        status = "expired"
    elif row.status in ACTIVE:
        if row.deadline and _datetime(row.deadline) <= _now():
            status = "cancelled" if row.status == "cancelling" else "failed"
        else:
            from frappe.utils.background_jobs import get_job
            handle = get_job("aibyters-export-" + row.name)
            if handle:
                state = str(handle.get_status(refresh=True))
                state = state.rsplit(".", 1)[-1].lower()
                if state in ("failed", "stopped", "canceled", "cancelled", "finished"):
                    status = "cancelled" if row.status == "cancelling" else "failed"
            elif (_now() - _datetime(row.creation)).total_seconds() > 30:
                status = "cancelled" if row.status == "cancelling" else "failed"
    if status and row.status != status:
        if status != "expired":
            current = _load(row.name, for_update=True)
            # A poll can read "running" just before a successful worker commits
            # ready, then observe RQ "finished". Do not destroy that new result.
            if current.status not in ACTIVE:
                return current
            row = current
            if row.status == "cancelling":
                status = "cancelled"
        _finish(row.name, status)
        row = _load(row.name)
    return row


def validate_request(name, modified, context, refresh=False):
    api._system_user()
    if refresh:
        # Fresh transaction plus framework user/metadata caches, including custom
        # permission hooks backed by arbitrary records. No data-derived cache key
        # is treated as proof that saved rows are still authorized.
        frappe.clear_cache(user=frappe.session.user)
        frappe.clear_cache(doctype=dash.DOCTYPE)
    saved = dash.get_dashboard(name)
    if not isinstance(modified, str) or saved["modified"] != modified:
        dash._fail("Dashboard changed; reload before requesting an export")
    if refresh:
        raw = saved["config"]
        for source in {p["source_doctype"] for p in raw["panels"]}:
            frappe.clear_cache(doctype=source)
    config = dash.validate_config(saved["config"])
    context = dash.validate_context(config.get("context") if context is None else context)
    for panel in config["panels"]:
        _, _, _, _, filters = dash._validate_panel(panel)
        dash._context_filters(panel, context, filters)
    return {"name": saved["name"], "modified": modified, "context": context}


def request(name, modified, export_format, context=None):
    if not isinstance(export_format, str) or export_format not in FORMATS:
        dash._fail("Unsupported export format")
    if not enabled():
        dash._fail("Document export worker is not configured")
    binding = validate_request(name, modified, context)
    binding.update({"requester": frappe.session.user, "format": export_format})
    key = hashlib.sha256(_json(binding)).hexdigest()
    lock = _lock("admission", timeout=60)
    if not lock.acquire():
        dash._fail("Export queue is busy; retry shortly")
    deferred = False
    job = None
    try:
        # The authorization reads before lock acquisition may have established a
        # REPEATABLE READ view. Admission must observe the preceding lock owner's
        # committed jobs, otherwise concurrent requests can exceed the site cap.
        # This endpoint has performed no writes or registered callbacks yet.
        frappe.db.rollback()
        validate_request(name, modified, binding["context"])
        for row in frappe.get_all(DOCTYPE, filters={"status": ["in", ACTIVE]}, fields=FIELDS):
            reconcile(row)
        duplicate = frappe.db.get_value(DOCTYPE, {"request_key": key, "status": ["in", ACTIVE]}, "name")
        if duplicate:
            return metadata(_load(duplicate))
        if frappe.db.count(DOCTYPE, {"status": ["in", ACTIVE]}) >= MAX_ACTIVE:
            dash._fail("Export queue is full; wait for an active export to finish")
        retained = frappe.get_all(DOCTYPE, filters={"status": ["in", (*ACTIVE, "ready")]},
                                  fields=["status", "artifact_bytes"])
        # Reserve the maximum output for each accepted active job under the same
        # atomic admission lock. Ready documents retain their actual byte count;
        # never delete another user's unexpired report to make room.
        reserved = sum(MAX_OUTPUT if row.status in ACTIVE else (row.artifact_bytes or 0) for row in retained)
        if len(retained) >= MAX_RETAINED or reserved + MAX_OUTPUT > MAX_STORAGE:
            dash._fail("Export storage is full; wait for reports to expire or cancel your unused reports")
        job = uuid.uuid4().hex
        _write(job, "binding.json", _json(binding))
        # db_insert intentionally bypasses the controller's unconditional native
        # mutation denial. No caller-controlled flag can enable internal writes.
        now = _now()
        document = frappe.get_doc({"doctype": DOCTYPE, "name": job,
            "owner": binding["requester"], "modified_by": binding["requester"],
            "creation": now, "modified": now, "docstatus": 0,
            "requester": binding["requester"], "dashboard": binding["name"],
            "export_format": export_format, "request_key": key, "status": "queued",
            "progress": 0, "message": MESSAGES["queued"],
            "expires_at": now + dt.timedelta(seconds=EXPIRY_SECONDS)})
        document.db_insert()

        def enqueue_committed():
            try:
                frappe.enqueue("aibyters_charts.export_jobs.execute", queue=QUEUE,
                    timeout=JOB_SECONDS, job_id="aibyters-export-" + job, job=job,
                    on_failure="aibyters_charts.export_jobs.rq_failed")
            except Exception:
                # No raw exception logging: requests can contain source values.
                _finish(job, "failed")
                frappe.db.commit()
            finally:
                if lock.owned():
                    lock.release()

        def rolled_back():
            try:
                _remove(job)
            finally:
                if lock.owned():
                    lock.release()

        frappe.db.after_commit.add(enqueue_committed)
        frappe.db.after_rollback.add(rolled_back)
        deferred = True
        return metadata(_load(job))
    except Exception:
        if job:
            _remove(job)
        raise
    finally:
        if not deferred and lock.owned():
            lock.release()


def cancel(row):
    row = reconcile(_load(row.name, for_update=True))
    if row.status == "running":
        _update(row.name, "cancelling", row.progress)
    elif row.status == "queued" or row.status == "ready":
        if row.status == "queued":
            from frappe.utils.background_jobs import get_job
            handle = get_job("aibyters-export-" + row.name)
            if handle and str(handle.get_status(refresh=True)).rsplit(".", 1)[-1].lower() == "queued":
                # Remove queued work from RQ as well as denying execution in the
                # app record. A concurrently dequeued worker still checks the
                # cancelled record before any source query.
                handle.cancel()
        _finish(row.name, "cancelled")
    return metadata(_load(row.name))


def _checkpoint(job, end):
    # Commit progress before each boundary; a new transaction observes a cancel
    # from another connection even under MariaDB REPEATABLE READ.
    frappe.db.commit()
    row = _load(job)
    if row.status in ("cancelling", "cancelled", "expired"):
        raise ExportCancelled()
    if row.status not in ("queued", "running"):
        raise ExportFailure()
    if time.monotonic() >= end or _datetime(row.expires_at) <= _now():
        raise ExportFailure()
    api._system_user()
    return row


def _transport(export_format, snapshot, end, checkpoint):
    import requests
    url, token = worker_config()
    payload = _json({"format": export_format, "snapshot": snapshot})
    if len(payload) > MAX_INPUT:
        raise ExportFailure()
    for attempt in range(3):
        checkpoint()
        remaining = end - time.monotonic()
        if remaining < 5:
            raise ExportFailure()
        # No environment proxy, credential netrc, redirects or insecure TLS.
        with requests.Session() as session:
            session.trust_env = False
            with session.post(url, data=payload, headers={"Authorization": "Bearer " + token,
                    "Content-Type": "application/json"}, stream=True, allow_redirects=False,
                    verify=True, timeout=(min(3, remaining / 4), min(95, remaining - 3))) as response:
                if response.status_code == 429 and attempt < 2:
                    # This trusted worker's contract guarantees 429 means no
                    # accepted work. Ambiguous disconnects/timeouts never retry.
                    time.sleep(min(1, max(0, end - time.monotonic())))
                    continue
                if response.status_code != 200 or response.headers.get("Content-Type", "").strip() != FORMATS[export_format]:
                    raise ExportFailure()
                length = response.headers.get("Content-Length")
                if length is not None and (not length.isdigit() or int(length) > MAX_OUTPUT):
                    raise ExportFailure()
                chunks, size = [], 0
                for chunk in response.iter_content(chunk_size=65536):
                    checkpoint()
                    size += len(chunk)
                    if size > MAX_OUTPUT:
                        raise ExportFailure()
                    chunks.append(chunk)
                value = b"".join(chunks)
                signature = b"%PDF-" if export_format == "pdf" else b"PK\x03\x04"
                if not value.startswith(signature):
                    raise ExportFailure()
                return value
    raise ExportFailure()


def canonical(snapshot):
    """Discard only known observation fields; preserve business timestamps."""
    value = copy.deepcopy(snapshot)
    for key in ("snapshot_id", "started_at", "completed_at"):
        value.pop(key, None)
    for panel in value.get("results", []):
        panel.get("result", {}).get("metadata", {}).pop("fetched_at", None)
    return _json(value)


def execute(job):
    job = _id(job)
    previous_user = frappe.session.user
    end = time.monotonic() + JOB_SECONDS - 5
    lock = _lock("render", timeout=JOB_SECONDS + 60, blocking_timeout=JOB_SECONDS - 20)
    acquired = False
    try:
        row = _load(job)
        if row.status != "queued":
            return
        _transition(job, "queued", "queued", deadline=_now() + dt.timedelta(seconds=JOB_SECONDS - 5))
        frappe.db.commit()
        acquired = lock.acquire()
        if not acquired:
            raise ExportFailure()
        row = _checkpoint(job, end)
        if row.status != "queued":
            return
        binding = _binding(row)
        frappe.set_user(row.requester)
        _transition(job, "queued", "running", 10)
        _checkpoint(job, end)
        validate_request(binding["name"], binding["modified"], binding["context"], refresh=True)
        _checkpoint(job, end)
        snapshot = snapshot_api.create_snapshot(binding["name"], binding["modified"], binding["context"])
        _checkpoint(job, end)
        _write(job, "snapshot.json", _json(snapshot))
        _transition(job, "running", "running", 50)
        artifact = _transport(row.export_format, snapshot, end, lambda: _checkpoint(job, end))
        _checkpoint(job, end)
        _write(job, "artifact", artifact)
        _checkpoint(job, end)
        _transition(job, "running", "ready", 100, artifact_bytes=len(artifact))
        frappe.db.commit()
    except ExportCancelled:
        _finish(job, "cancelled")
        frappe.db.commit()
    except Exception:
        # Includes query/HTTP deadline failures. Never rethrow into RQ's raw
        # traceback logger, which could capture SQL or source values.
        frappe.db.rollback()
        try:
            row = _load(job)
            terminal = "expired" if row.status == "expired" else "cancelled" if row.status in ("cancelling", "cancelled") else "failed"
            _finish(job, terminal)
            frappe.db.commit()
        except Exception:
            frappe.db.rollback()
    finally:
        if acquired and lock.owned():
            lock.release()
        frappe.set_user(previous_user)


def rq_failed(rq_job, connection, exc_type, exc_value, traceback):
    """RQ hard timeouts/process deaths may skip execute's Python finally."""
    # Frappe's job wrapper may already have destroyed its local connection.
    site = rq_job.kwargs.get("site")
    job = rq_job.kwargs.get("kwargs", {}).get("job")
    if not isinstance(job, str) or not re.fullmatch(r"[0-9a-f]{32}", job):
        return
    initialized = not getattr(frappe.local, "site", None)
    try:
        if initialized:
            frappe.init(site=site)
            frappe.connect()
        row = _load(job)
        if row.status in ACTIVE:
            _finish(job, "cancelled" if row.status == "cancelling" else "failed")
            frappe.db.commit()
    except Exception:
        if getattr(frappe.local, "db", None):
            frappe.db.rollback()
    finally:
        if initialized:
            frappe.destroy()


def deliver(row):
    """Freshly repeat every source query before releasing any stored bytes.

    Changed data is conservatively rejected even if the change was harmless.
    An in-flight SQL statement/remote render is bounded, not forcibly killed by
    cancellation. Download performs no remote render for equal current content.
    """
    previous_status = row.status
    row = reconcile(row)
    if row.status != previous_status:
        frappe.db.commit()
    if row.status != "ready":
        dash._fail(MESSAGES.get(row.status, MESSAGES["failed"]))
    try:
        binding = _binding(row)
        # This endpoint has performed reads only so far. Start a new transaction
        # to avoid an older request-level repeatable-read view of permission data.
        frappe.db.rollback()
        validate_request(binding["name"], binding["modified"], binding["context"], refresh=True)
        current = snapshot_api.create_snapshot(binding["name"], binding["modified"], binding["context"])
        original = json.loads(_read(row.name, "snapshot.json", MAX_INPUT))
        if canonical(original) != canonical(current):
            raise ExportFailure()
        # Re-open the transaction after source checks for concurrent cancel,
        # expiry or source dashboard changes. Ordinary request-boundary TOCTOU
        # remains; no universal invalidation guarantee is claimed.
        frappe.db.rollback()
        row = owned(row.name)
        row = _load(row.name, for_update=True)
        row = reconcile(row)
        if row.status != "ready":
            raise ExportFailure()
        validate_request(binding["name"], binding["modified"], binding["context"], refresh=True)
        value = _read(row.name, "artifact", MAX_OUTPUT)
        signature = b"%PDF-" if row.export_format == "pdf" else b"PK\x03\x04"
        if not value.startswith(signature):
            raise ExportFailure()
    except Exception:
        _finish(row.name, "expired")
        # Permission exceptions normally roll back the POST. Persist revocation
        # and delete immediately before returning a generic denial.
        frappe.db.commit()
        frappe.throw("Export content or access changed; request a fresh export", frappe.PermissionError)
    frappe.response.update({"type": "download", "filename": "aibyters-report." + row.export_format,
        "filecontent": value, "content_type": FORMATS[row.export_format], "display_content_as": "attachment"})


def cleanup_expired():
    """Hourly expiry, stale-worker reconciliation and bounded orphan cleanup."""
    for row in frappe.get_all(DOCTYPE, fields=FIELDS):
        reconcile(row)
    base = _base()
    if base.exists():
        cutoff = time.time() - EXPIRY_SECONDS
        for directory in base.iterdir():
            if (re.fullmatch(r"[0-9a-f]{32}", directory.name) and not directory.is_symlink()
                    and directory.is_dir() and directory.stat().st_mtime < cutoff
                    and not frappe.db.exists(DOCTYPE, directory.name)):
                _remove(directory.name)


def has_permission(doc, ptype=None, user=None, debug=False):
    # APIs explicitly select safe metadata and independently validate requester.
    # Native Administrator bypass still sees only metadata; no disk paths/bytes.
    return False


def permission_query(user=None):
    return "1=0"
