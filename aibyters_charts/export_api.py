"""Authenticated metadata polling and native binary delivery for queued exports."""
from functools import wraps

import frappe

from . import api, export_jobs as jobs


def _sanitized(function):
    @wraps(function)
    def call(*args, **kwargs):
        try:
            return function(*args, **kwargs)
        except (frappe.PermissionError, frappe.ValidationError):
            raise
        except Exception:
            # Do not propagate transport/filesystem/Redis exception chains into
            # framework error responses or logs, even in developer mode.
            raise frappe.ValidationError("Export service is unavailable; retry later") from None
    return call


@frappe.whitelist(methods=["GET"])
@_sanitized
def get_status():
    api._system_user()
    return {"enabled": jobs.enabled(), "formats": ["docx", "pdf", "xlsx", "pptx"],
            "limits": {"active_per_site": jobs.MAX_ACTIVE, "job_seconds": jobs.JOB_SECONDS,
                       "expiry_seconds": jobs.EXPIRY_SECONDS, "input_bytes": jobs.MAX_INPUT,
                       "artifact_bytes": jobs.MAX_OUTPUT, "retained_per_site": jobs.MAX_RETAINED,
                       "retained_bytes_per_site": jobs.MAX_STORAGE}}


@frappe.whitelist(methods=["POST"])
@_sanitized
def request_export(name, modified, format, context=None):
    api._system_user()
    return jobs.request(name, modified, format, context)


@frappe.whitelist(methods=["GET"])
@_sanitized
def get_export(job):
    row = jobs.owned(job)
    current = jobs.reconcile(row)
    if current.status != row.status:
        # Frappe normally rolls back GET transactions. Persist stale-worker and
        # expiry reconciliation, which never modifies source documents.
        frappe.db.commit()
    return jobs.metadata(current)


@frappe.whitelist(methods=["POST"])
@_sanitized
def cancel_export(job):
    return jobs.cancel(jobs.owned(job))


@frappe.whitelist(methods=["POST"])
@_sanitized
def download_export(job):
    jobs.deliver(jobs.owned(job))
