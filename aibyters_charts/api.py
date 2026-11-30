"""Desk API: only explicit fields and permission-filtered Frappe list queries."""
import datetime
import decimal
import json
import math
from pathlib import Path

import frappe
from frappe import _
from .license import FREE_KINDS, license_state

MAX_BYTES = 65536
MAX_FIELDS = 12
MAX_ROWS = 1000
NUMERIC = {"Int", "Float", "Currency", "Percent", "Rating"}
DATE = {"Date", "Datetime"}
TEXT = {"Data", "Link", "Dynamic Link", "Select", "Small Text", "Text", "Long Text", "Read Only", "Barcode"}
ALLOWED = NUMERIC | DATE | TEXT | {"Check"}
OPERATORS = {"=", "!=", ">", ">=", "<", "<=", "like", "not like", "in", "not in", "is"}


def _fail(message):
    frappe.throw(_(message), frappe.ValidationError)


def _system_user():
    user = frappe.session.user
    if user == "Guest" or frappe.db.get_value("User", user, "user_type") != "System User" or not frappe.db.get_value("User", user, "enabled"):
        frappe.throw(_("System User access required"), frappe.PermissionError)


def _plan():
    return license_state(frappe.conf.get("aibyters_license_public_key"), frappe.conf.get("aibyters_license_token"), frappe.local.site)


def _catalog():
    with (Path(__file__).parent / "chart_catalog.json").open(encoding="utf-8") as f:
        return json.load(f)["kinds"]


def _entry(kind):
    if not isinstance(kind, str) or len(kind) > 100:
        _fail("Invalid chart kind")
    entry = next ( (e for e in _catalog() if e["kind"] == kind), None)
    if entry is None:
        _fail("Unknown chart kind")
    if kind not in FREE_KINDS and _plan()[0] != "premium":
        frappe.throw(_("This chart requires a premium license"), frappe.PermissionError)
    return entry


def _parsed(value, expected):
    try:
        if isinstance(value, str):
            if len(value.encode("utf-8")) > MAX_BYTES:
                raise ValueError()
            value = json.loads(value)
        if not isinstance(value, expected):
            raise ValueError()
        if len(json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")) > MAX_BYTES:
            raise ValueError()
        return value
    except (ValueError, TypeError, OverflowError):
        _fail("Invalid or oversized chart configuration")


def _readable_source(meta, doctype):
    return not (meta.issingle or meta.istable or getattr(meta, "is_virtual", False)) and frappe.has_permission(doctype, "read")


def _fields(doctype):
    if not isinstance(doctype, str) or not doctype or len(doctype) > 140:
        _fail("Invalid source")
    try:
        meta = frappe.get_meta(doctype)
    except Exception:
        _fail("Unknown source")
    if not _readable_source(meta, doctype):
        frappe.throw(_("Source is not readable"), frappe.PermissionError)
    fields = {"name": {"fieldname": "name", "label": _("ID"), "fieldtype": "Data"}}
    for field in meta.fields:
        # Exclude masked fields even for native unmask-authorized users. Native
        # result masking does not reliably protect aliased aggregates/groups or
        # prevent inference through filters. This shared allowlist protects all
        # discovery, bindings, filters and database aggregate terms on each run.
        # v15 has no mask flag; getattr preserves its existing behavior.
        if field.fieldname and field.fieldtype in ALLOWED and not (field.permlevel or 0) and not getattr(field, "hidden", 0) and not getattr(field, "is_virtual", 0) and not getattr(field, "mask", 0):
            fields[field.fieldname] = {"fieldname": field.fieldname, "label": field.label or field.fieldname, "fieldtype": field.fieldtype}
    return fields


def _validate(chart_kind, source_doctype, fields, filters, encodings):
    entry = _entry(chart_kind)
    allowed = _fields(source_doctype)
    fields = _parsed(fields, list)
    filters = _parsed(filters, list)
    encodings = _parsed(encodings, dict)
    if len(json.dumps([fields, filters, encodings], ensure_ascii=False).encode("utf-8")) > MAX_BYTES:
        _fail("Chart configuration exceeds 64 KiB")
    if not fields or len(fields) > MAX_FIELDS or any(not isinstance(f, str) or f not in allowed for f in fields) or len(set(fields)) != len(fields):
        _fail("Select between 1 and 12 distinct readable fields")
    roles = entry.get("encodings", {})
    if set(encodings) - set(roles):
        _fail("Unknown encoding")
    for role, definition in roles.items():
        if role not in encodings:
            if not definition.get("optional"):
                _fail("A required encoding is missing")
            continue
        val = encodings[role]
        refs = val if isinstance(val, list) else [val]
        if not refs or (isinstance(val, list) and not definition.get("many")) or any(not isinstance(x, str) or x not in fields for x in refs):
            _fail("Encoding must refer to selected fields")
        if definition.get("type") == "measure" and any(allowed[x]["fieldtype"] not in NUMERIC for x in refs):
            _fail("Measure encodings require numeric fields")
    if len(filters) > 20:
        _fail("Too many filters")
    normalized = []
    for item in filters:
        if not isinstance(item, dict) or set(item) != {"field", "operator", "value"}:
            _fail("Invalid filter")
        field, op, value = item["field"], item["operator"], item["value"]
        if not isinstance(field, str) or field not in allowed or not isinstance(op, str) or op not in OPERATORS:
            _fail("Invalid filter field or operator")
        typ = allowed[field]["fieldtype"]
        if op in {"like", "not like"} and typ not in TEXT:
            _fail("Text operator requires a text field")
        if op == "is":
            if value not in ("set", "not set"):
                _fail("Invalid is filter")
        else:
            vals = value if op in {"in", "not in"} else [value]
            if not isinstance(vals, list) or not vals or len(vals) > 100:
                _fail("Invalid filter values")
            for v in vals:
                if isinstance(v, (dict, list)) or v is None or isinstance(v, bool) or not isinstance(v, (str, int, float)) or (isinstance(v, float) and not math.isfinite(v)):
                    _fail("Invalid filter value")
                if typ in NUMERIC | {"Check"} and (not isinstance(v, (int, float)) or isinstance(v, bool)):
                    _fail("Numeric filter requires a number")
                if typ in TEXT | DATE and not isinstance(v, str):
                    _fail("Text and date filters require text")
        normalized.append([field, op, value])
    return entry, allowed, fields, filters, encodings, normalized


def _type(fieldtype):
    return "number" if fieldtype in NUMERIC else "boolean" if fieldtype == "Check" else "date" if fieldtype in DATE else "string"


def _value(value, fieldtype):
    if value is None:
        return None
    if fieldtype == "Check":
        return bool(value)
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime.date, datetime.datetime, datetime.time)):
        return value.isoformat()
    return value


def _execute(chart_kind, source_doctype, fields, filters, encodings, title):
    entry, allowed, fields, _, encodings, normalized = _validate(chart_kind, source_doctype, fields, filters, encodings)
    limit = min(MAX_ROWS, entry.get("maxRows") or MAX_ROWS)
    if entry.get("rows") == "one":
        limit = 1
    records = frappe.get_list(source_doctype, fields=fields, filters=normalized, order_by="name asc", limit_page_length=limit + 1)
    if entry.get("rows") == "one" and len(records) != 1:
        _fail("This chart requires exactly one matching record; refine the filters")
    warnings = []
    if len(records) > limit:
        warnings.append("Results truncated to %s rows; refine filters for the full dataset." % limit)
        records = records[:limit]
    result = {"spec": {"kind": chart_kind, "title": title, "encodings": encodings}, "frame": {"fields": [{"key": f, "label": allowed[f]["label"], "type": _type(allowed[f]["fieldtype"])} for f in fields], "rows": [{f: _value(row.get(f), allowed[f]["fieldtype"]) for f in fields} for row in records]}, "warnings": warnings, "plan": _plan()[0]}
    def size():
        return len(json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf-8"))
    if size() > MAX_BYTES - 256:
        if entry.get("rows") == "one":
            _fail("Result exceeds the 64 KiB response limit")
        warnings.append("Results truncated to fit the 64 KiB response limit.")
        all_rows = result["frame"]["rows"]
        low, high = 0, len(all_rows)
        while low < high:
            middle = (low + high + 1) // 2
            result["frame"]["rows"] = all_rows[:middle]
            if size() <= MAX_BYTES - 256:
                low = middle
            else:
                high = middle - 1
        result["frame"]["rows"] = all_rows[:low]
        if size() > MAX_BYTES - 256:
            _fail("Result exceeds the 64 KiB response limit")
    return result


@frappe.whitelist()
def get_catalog():
    _system_user()
    plan, status = _plan()
    return {"kinds": [{**e, "tier": "free" if e["kind"] in FREE_KINDS else "premium", "available": e["kind"] in FREE_KINDS or plan == "premium"} for e in _catalog()], "plan": plan, "license_status": status, "free_kinds": list(FREE_KINDS)}


@frappe.whitelist()
def list_sources():
    _system_user()
    # Metadata enumeration only; record data is always fetched via get_list.
    result = []
    for row in frappe.get_all("DocType", fields=["name", "module", "issingle", "istable"], filters={"issingle": 0, "istable": 0}, limit_page_length=0):
        try:
            # Expected omissions must not enqueue permission-error dialogs in Desk.
            if _readable_source(frappe.get_meta(row.name), row.name):
                result.append({"name": row.name, "label": row.name})
        except (frappe.PermissionError, frappe.ValidationError):
            continue
    return sorted(result, key=lambda x: x["label"])


@frappe.whitelist()
def get_fields(doctype):
    _system_user()
    return list(_fields(doctype).values())


@frappe.whitelist()
def list_charts():
    _system_user()
    return frappe.get_list("AI Byters Chart", fields=["name", "title", "chart_kind"], order_by="modified desc", limit_page_length=1000)


def _chart_access(doc, permission):
    user = frappe.session.user
    if doc.owner != user and "System Manager" not in frappe.get_roles(user) and user != "Administrator":
        frappe.throw(_("Only the chart owner or a System Manager can access it"), frappe.PermissionError)
    doc.check_permission(permission)


@frappe.whitelist(methods=["POST"])
def save_chart(title, chart_kind, source_doctype, fields, filters, encodings, chart_name=None):
    _system_user()
    if not isinstance(title, str) or not title.strip() or len(title) > 140:
        _fail("A title of at most 140 characters is required")
    _, _, fields, filters, encodings, _ = _validate(chart_kind, source_doctype, fields, filters, encodings)
    if chart_name:
        doc = frappe.get_doc("AI Byters Chart", chart_name)
        _chart_access(doc, "write")
    else:
        doc = frappe.new_doc("AI Byters Chart")
        doc.check_permission("create")
    doc.update({"title": title.strip(), "chart_kind": chart_kind, "source_doctype": source_doctype, "fields_json": json.dumps(fields), "filters_json": json.dumps(filters), "encodings_json": json.dumps(encodings)})
    doc.save()
    return {"name": doc.name}


@frappe.whitelist()
def run_chart(chart_name):
    _system_user()
    doc = frappe.get_doc("AI Byters Chart", chart_name)
    _chart_access(doc, "read")
    return _execute(doc.chart_kind, doc.source_doctype, doc.fields_json, doc.filters_json, doc.encodings_json, doc.title)


@frappe.whitelist(methods=["POST"])
def preview_chart(chart_kind, source_doctype, fields, filters, encodings):
    _system_user()
    return _execute(chart_kind, source_doctype, fields, filters, encodings, chart_kind.replace("_", " ").title())
