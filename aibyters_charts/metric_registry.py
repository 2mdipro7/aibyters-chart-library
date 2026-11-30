"""Versioned operational record-count definitions, never accounting substitutes.

Definitions are server-owned data. No caller SQL, Python or import path is used.
New financial metrics require separate native-report reconciliation evidence.
"""
from copy import deepcopy

from . import api


def _count(key, title, source, unit, date, filters=()):
    return {"id": key, "version": 1, "title": title, "source_doctype": source,
            "definition": "Count of readable " + source + " records matching the stated filters.",
            "grain": "one source document", "unit": unit, "currency": None,
            "date_basis": date, "document_status": "All document states unless a listed filter excludes them",
            "filters": [{"field": field, "operator": "=", "value": value} for field, value in filters],
            "calculation": {"operation": "count", "field": ""},
            "reconciliation": "Native permission-filtered document list with identical filters",
            "scope": "Current user's source permissions; additional panel/context filters narrow the result",
            "qualification": "Operational record count; not a financial statement metric"}


DEFINITIONS = {item["id"]: item for item in (
    _count("tasks.all", "Tasks on record", "ToDo", "tasks", "date"),
    _count("tasks.open", "Open tasks", "ToDo", "tasks", "date", (("status", "Open"),)),
    _count("tasks.closed", "Closed tasks", "ToDo", "tasks", "date", (("status", "Closed"),)),
    _count("cu.members", "Members on record", "CU Member", "members", "joining_date"),
    _count("cu.active_members", "Active members", "CU Member", "members", "joining_date", (("status", "Active"),)),
    _count("cu.kyc_pending", "KYC pending review", "CU Member", "members", "joining_date", (("kyc_status", "Pending"),)),
)}


def definition(key):
    if not isinstance(key, str) or key not in DEFINITIONS:
        api._fail("Unknown metric definition")
    return deepcopy(DEFINITIONS[key])


def validate_panel(panel):
    """Prevent an edited calculation retaining an unrelated metric identity."""
    ref = panel["metric"]
    if not isinstance(ref, dict) or set(ref) != {"id", "version"}:
        api._fail("Metric reference requires only id and version")
    item = definition(ref["id"])
    if type(ref["version"]) is not int or ref["version"] != item["version"]:
        api._fail("Metric definition version is not supported")
    query = panel["query"]
    if panel["source_doctype"] != item["source_doctype"] or query["mode"] != "aggregate":
        api._fail("Metric source and aggregate calculation must match its definition")
    if len(query["measures"]) != 1 or any(query["measures"][0].get(k) != v for k, v in item["calculation"].items()):
        api._fail("Metric measure must match its definition; detach the metric to use a custom calculation")
    if any(required not in query["filters"] for required in item["filters"]):
        api._fail("Metric definition filters cannot be removed")
    date_binding = panel.get("context_fields", {}).get("date")
    if date_binding and date_binding != item["date_basis"]:
        api._fail("Metric date mapping must match its declared date basis")
    return item
