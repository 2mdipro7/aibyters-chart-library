"""Validated dashboard configuration and permission-filtered source execution."""
import datetime
import decimal
import json
import math
import re

import frappe
from . import api
from . import query_engine

DOCTYPE = "AI Byters Dashboard"
MAX_SOURCE_ROWS = 5000


class DashboardValidationError(frappe.ValidationError):
    """Messages authored by dashboard validators and safe for per-panel output."""


def _fail(message):
    frappe.throw(message, DashboardValidationError)


DEFAULT_OPTIONS = {"color": "#54d9b0", "legend": True, "decimals": 1, "prefix": "", "suffix": ""}


def _object(value, required, optional=()):
    if not isinstance(value, dict) or set(value) - set(required) - set(optional) or set(required) - set(value):
        _fail("Invalid dashboard object keys")
    return value


def _text(value, maximum, required=False):
    if not isinstance(value, str) or len(value) > maximum or (required and not value.strip()):
        _fail("Invalid dashboard text")
    return value.strip() if required else value


def _integer(value, minimum, maximum):
    if type(value) is not int or not minimum <= value <= maximum:
        _fail("Invalid dashboard integer")


def _finite(value):
    try:
        valid = type(value) in (int, float) and math.isfinite(value)
    except (ValueError, OverflowError):
        valid = False
    if not valid:
        _fail("A finite number is required")


def _presentation(kind, value):
    rules = {
        "control": {"mean": "number", "lcl": "number", "ucl": "number"},
        "volcano": {"pThreshold": "nonnegative", "fcThreshold": "nonnegative", "xAxisLabel": 80, "yAxisLabel": 80},
        "histogram": {"bins": "bins"},
        "violin": {"colorByGroup": "bool", "showMedian": "bool", "bandwidth": "bandwidth"},
        "box_plot": {"colorByGroup": "bool", "showOutliers": "bool"},
        "gauge": {"min": "number", "max": "number", "target": "number", "caption": 120},
        "line": {"curve": "curve", "showDots": "bool"},
        "donut": {"centerLabel": 80},
    }.get(kind, {})
    _object(value, rules if kind == "control" else (), () if kind == "control" else rules)
    for key, item in value.items():
        rule = rules[key]
        if type(rule) is int:
            _text(item, rule)
        elif rule == "bool":
            if type(item) is not bool:
                _fail("Invalid presentation boolean")
        elif rule == "curve":
            if not isinstance(item, str) or item not in {"linear", "smooth", "step"}:
                _fail("Invalid line curve")
        elif rule == "bins":
            _integer(item, 1, 100)
        else:
            _finite(item)
            if rule == "nonnegative" and item < 0 or rule == "bandwidth" and not 0 < item <= 1:
                _fail("Presentation number is outside its allowed range")
    if kind == "control" and not value["lcl"] <= value["mean"] <= value["ucl"]:
        _fail("Control limits require lcl <= mean <= ucl")
    if kind == "gauge" and "min" in value and "max" in value and value["min"] >= value["max"]:
        _fail("Gauge minimum must be less than maximum")
    return dict(value)


def _encodings(encodings, entry, fields):
    _object(encodings, (), entry["encodings"])
    selected = []
    for role, definition in entry["encodings"].items():
        if role not in encodings:
            if not definition.get("optional"):
                _fail("A required encoding is missing")
            continue
        value = encodings[role]
        refs = value if isinstance(value, list) else [value]
        if not refs or len(refs) > api.MAX_FIELDS or (isinstance(value, list) and not definition.get("many")):
            _fail("Invalid encoding fields")
        for field in refs:
            if not isinstance(field, str) or field not in fields:
                _fail("Encoding must refer to readable output fields")
            if definition.get("type") == "measure" and fields[field]["fieldtype"] not in api.NUMERIC:
                _fail("Measure encodings require numeric fields")
            if field not in selected:
                selected.append(field)
    if not selected or len(selected) > api.MAX_FIELDS:
        _fail("Select between 1 and 12 readable fields")
    return selected


def _validate_panel(value):
    panel = dict(_object(value, ("id", "title", "kind", "source_doctype", "encodings", "width", "height", "query"), ("description", "options", "presentation", "context_fields", "metric")))
    if not isinstance(panel["id"], str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", panel["id"]):
        _fail("Invalid panel ID")
    panel["title"] = _text(panel["title"], 140, True)
    panel["description"] = _text(panel.get("description", ""), 300)
    _integer(panel["width"], 3, 12)
    if panel["width"] not in (3, 4, 6, 8, 12):
        _fail("Invalid panel width")
    _integer(panel["height"], 180, 600)
    entry = api._entry(panel["kind"])
    allowed = api._fields(panel["source_doctype"])
    if "context_fields" in panel:
        bindings = _object(panel["context_fields"], (), ("company", "branch", "date"))
        for key, field in bindings.items():
            if not isinstance(field, str) or field not in allowed:
                _fail("Context must bind to readable source fields")
            expected = api.DATE if key == "date" else api.TEXT
            if allowed[field]["fieldtype"] not in expected:
                _fail("Context field has an incompatible type")
    query = _object(panel["query"], ("mode", "filters", "group_by", "measures"))
    if not isinstance(query["mode"], str) or query["mode"] not in {"records", "aggregate"}:
        _fail("Invalid query mode")
    if not isinstance(query["group_by"], list) or not isinstance(query["measures"], list):
        _fail("Invalid aggregate lists")
    # Reuse the existing filter types/operator rules with a known-safe binding.
    normalized = api._validate("table", panel["source_doctype"], ["name"], query["filters"], {"columns": ["name"]})[-1]
    output, source_fields = {}, []
    if query["mode"] == "records":
        if query["group_by"] or query["measures"]:
            _fail("Records queries cannot contain groups or measures")
        output = allowed
    else:
        if len(query["group_by"]) > 2 or not 1 <= len(query["measures"]) <= 4:
            _fail("Aggregates require at most 2 groups and 1 to 4 measures")
        for index, group in enumerate(query["group_by"]):
            _object(group, ("field", "interval"))
            field, interval = group["field"], group["interval"]
            if not isinstance(field, str) or field not in allowed or not isinstance(interval, str) or interval not in {"none", "day", "month", "year"}:
                _fail("Invalid group field or interval")
            if interval != "none" and allowed[field]["fieldtype"] not in api.DATE:
                _fail("Date buckets require a Date or Datetime field")
            output["group_" + str(index)] = {**allowed[field], "fieldtype": allowed[field]["fieldtype"] if interval == "none" else "Date"}
            source_fields.append(field)
        for index, measure in enumerate(query["measures"]):
            _object(measure, ("field", "operation", "label"))
            field, operation = measure["field"], measure["operation"]
            _text(measure["label"], 80)
            if not isinstance(operation, str) or operation not in {"count", "sum", "avg", "min", "max"} or not isinstance(field, str):
                _fail("Invalid aggregate measure")
            if operation == "count":
                if field != "":
                    _fail("Count must use an empty field")
            elif field not in allowed or allowed[field]["fieldtype"] not in api.NUMERIC:
                _fail("Aggregates require a readable numeric field")
            else:
                source_fields.append(field)
            output["measure_" + str(index)] = {"label": measure["label"] or ("Count" if operation == "count" else allowed[field]["label"]), "fieldtype": "Float"}
    selected = _encodings(panel["encodings"], entry, output)
    source_fields = selected if query["mode"] == "records" else list(dict.fromkeys(source_fields)) or ["name"]
    if len(source_fields) > api.MAX_FIELDS:
        _fail("Too many selected source fields")
    options = {**DEFAULT_OPTIONS, **_object(panel.get("options", {}), (), DEFAULT_OPTIONS)}
    if not isinstance(options["color"], str) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", options["color"]):
        _fail("Invalid chart color")
    if type(options["legend"]) is not bool:
        _fail("Invalid legend option")
    _integer(options["decimals"], 0, 6)
    _text(options["prefix"], 12)
    _text(options["suffix"], 12)
    panel["options"] = options
    panel["presentation"] = _presentation(panel["kind"], panel.get("presentation", {}))
    if "metric" in panel:
        from .metric_registry import validate_panel
        validate_panel(panel)
    return panel, entry, output, source_fields, normalized


def validate_config(config):
    config = dict(_object(api._parsed(config, dict), ("version", "title", "panels"), ("description", "theme", "context")))
    if type(config["version"]) is not int or config["version"] != 1:
        _fail("Unsupported dashboard version")
    config["title"] = _text(config["title"], 140, True)
    config["description"] = _text(config.get("description", ""), 500)
    config["theme"] = config.get("theme", "dark")
    if "context" in config:
        config["context"] = validate_context(config["context"])
    if not isinstance(config["theme"], str) or config["theme"] not in {"dark", "light"}:
        _fail("Invalid dashboard theme")
    if not isinstance(config["panels"], list) or not 1 <= len(config["panels"]) <= 12:
        _fail("A dashboard requires 1 to 12 panels")
    config["panels"] = [_validate_panel(panel)[0] for panel in config["panels"]]
    if len({p["id"] for p in config["panels"]}) != len(config["panels"]):
        _fail("Panel IDs must be unique")
    return api._parsed(config, dict)


def _bucket(value, interval, fieldtype):
    value = api._value(value, fieldtype)
    if value is None or interval == "none":
        return value
    try:
        date = datetime.date.fromisoformat(str(value)[:10])
    except (TypeError, ValueError):
        _fail("Source contains an invalid date")
    if interval == "month":
        date = date.replace(day=1)
    elif interval == "year":
        date = date.replace(month=1, day=1)
    return date.isoformat()


def _aggregate(records, query, allowed):
    groups = {}
    if not query["group_by"]:
        groups[()] = []
    for row in records:
        key = tuple(_bucket(row.get(g["field"]), g["interval"], allowed[g["field"]]["fieldtype"]) for g in query["group_by"])
        groups.setdefault(key, []).append(row)
    def sort_key(key):
        return tuple((0, "") if item is None else (1, item) for item in key)
    result = []
    for key in sorted(groups, key=sort_key):
        rows = groups[key]
        output = {"group_" + str(i): item for i, item in enumerate(key)}
        for index, measure in enumerate(query["measures"]):
            operation = measure["operation"]
            values = []
            if operation != "count":
                for row in rows:
                    value = row.get(measure["field"])
                    if value is not None:
                        if isinstance(value, bool) or not isinstance(value, (int, float, decimal.Decimal)) or not math.isfinite(value):
                            _fail("Source contains an invalid numeric value")
                        values.append(decimal.Decimal(str(value)))
            if operation == "count":
                value = len(rows)
            elif operation in {"sum", "avg"}:
                value = sum(values, decimal.Decimal(0))
                if operation == "avg":
                    value = value / len(values) if values else None
            else:
                value = (min(values) if operation == "min" else max(values)) if values else None
            output["measure_" + str(index)] = api._value(value, "Float")
        result.append(output)
    return result


def _size(value):
    try:
        return len(json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8"))
    except (ValueError, TypeError, OverflowError):
        _fail("Source result cannot be represented safely")


def validate_context(value=None):
    context = _object(api._parsed(value if value is not None else {}, dict), (), ("company", "branch", "from_date", "to_date"))
    result = {}
    for key, item in context.items():
        item = _text(item, 140).strip()
        if not item:
            continue
        if key.endswith("date"):
            try:
                if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", item):
                    raise ValueError()
                date = datetime.date.fromisoformat(item)
                if not 1900 <= date.year <= 9998:
                    raise ValueError()
            except ValueError:
                _fail("Context dates must be valid YYYY-MM-DD dates from 1900 to 9998")
        result[key] = item
    if result.get("from_date", "") > result.get("to_date", "9999-12-31"):
        _fail("The start date must be on or before the end date")
    return result


def _context_filters(panel, context, filters):
    bindings = panel.get("context_fields", {})
    allowed = api._fields(panel["source_doctype"])
    result = list(filters)
    for key, value in context.items():
        binding = "date" if key.endswith("date") else key
        field = bindings.get(binding)
        if not field:
            _fail("Map the " + binding + " context field for this panel before applying global filters")
        if key == "from_date":
            result.append([field, ">=", value])
        elif key == "to_date" and allowed[field]["fieldtype"] == "Datetime":
            # Calendar end dates include the entire day, not just midnight.
            result.append([field, "<", (datetime.date.fromisoformat(value) + datetime.timedelta(days=1)).isoformat()])
        else:
            result.append([field, "<=" if key == "to_date" else "=", value])
    return result


def _execute_panel(value, context=None):
    panel, entry, output, fields, filters = _validate_panel(value)
    context = validate_context(context)
    filters = _context_filters(panel, context, filters)
    aggregate = panel["query"]["mode"] == "aggregate"
    limit = 1 if entry["rows"] == "one" else min(api.MAX_ROWS, entry.get("maxRows") or api.MAX_ROWS)
    warnings = []
    if aggregate:
        rows, row_count = query_engine.aggregate(panel, filters, limit, output)
    else:
        with query_engine.bounded_query():
            records = frappe.get_list(panel["source_doctype"], fields=fields, filters=filters, order_by="name asc", limit_page_length=limit + 1)
        row_count = len(records)
        if len(records) > limit:
            warnings.append("Results truncated to %s rows; refine filters for the full dataset." % limit)
        rows = [{f: api._value(row.get(f), output[f]["fieldtype"]) for f in fields} for row in records[:limit]]
    if entry["rows"] == "one" and (len(rows) != 1 or not aggregate and row_count != 1):
        _fail("This chart requires exactly one matching record; refine the filters")
    result = {"spec": {"kind": panel["kind"], "title": panel["title"], "encodings": panel["encodings"]}, "frame": {"fields": [{"key": f, "label": item["label"], "type": api._type(item["fieldtype"])} for f, item in (output.items() if aggregate else ((f, output[f]) for f in fields))], "rows": rows}, "warnings": warnings, "plan": api._plan()[0], "row_count": row_count}
    if panel["presentation"]:
        result["spec"]["presentation"] = panel["presentation"]
    result["metadata"] = {"source_doctype": panel["source_doctype"], "filters": filters,
                          "context": context, "fetched_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                          "query_engine": "database" if aggregate else "records", "complete": not warnings}
    if "metric" in panel:
        from .metric_registry import definition
        result["metadata"]["metric"] = definition(panel["metric"]["id"])
    if _size(result) > api.MAX_BYTES:
        if aggregate or entry["rows"] == "one":
            _fail("Result exceeds the 64 KiB response limit; refine filters")
        warnings.append("Results truncated to fit the 64 KiB response limit.")
        result["metadata"]["complete"] = False
        low, high = 0, len(rows)
        while low < high:
            middle = (low + high + 1) // 2
            result["frame"]["rows"] = rows[:middle]
            if _size(result) <= api.MAX_BYTES:
                low = middle
            else:
                high = middle - 1
        result["frame"]["rows"] = rows[:low]
        if _size(result) > api.MAX_BYTES:
            _fail("Result exceeds the 64 KiB response limit")
    return result


def _access(doc, permission):
    from .dashboard_permissions import has_permission
    if has_permission(doc, permission) is False:
        frappe.throw("You do not have the required dashboard access", frappe.PermissionError)
    doc.check_permission(permission)


def _name(name):
    return _text(name, 140, True)


def _conflict(doc, modified):
    if not isinstance(modified, str) or str(doc.modified) != modified:
        _fail("Dashboard has changed; reload before saving or deleting")


def _payload(doc, config=None):
    return {"name": doc.name, "modified": str(doc.modified), "config": config if config is not None else api._parsed(doc.config_json, dict)}


@frappe.whitelist()
def list_dashboards():
    api._system_user()
    return frappe.get_list(DOCTYPE, fields=["name", "title", "modified"], order_by="modified desc", limit_page_length=1000)


@frappe.whitelist()
def get_dashboard(name):
    api._system_user()
    doc = frappe.get_doc(DOCTYPE, _name(name))
    _access(doc, "read")
    return _payload(doc)


@frappe.whitelist(methods=["POST"])
def save_dashboard(config, name=None, modified=None):
    api._system_user()
    if name is not None:
        doc = frappe.get_doc(DOCTYPE, _name(name), for_update=True)
        _access(doc, "write")
        _conflict(doc, modified)
    else:
        doc = frappe.new_doc(DOCTYPE)
        doc.check_permission("create")
    config = validate_config(config)
    doc.update({"title": config["title"], "config_json": json.dumps(config, ensure_ascii=False, allow_nan=False)})
    doc.save()
    return _payload(doc, config)


@frappe.whitelist(methods=["POST"])
def delete_dashboard(name, modified):
    api._system_user()
    doc = frappe.get_doc(DOCTYPE, _name(name), for_update=True)
    _access(doc, "delete")
    _conflict(doc, modified)
    doc.delete()
    return {"deleted": True}


@frappe.whitelist(methods=["POST"])
def preview_panel(panel, context=None):
    api._system_user()
    return _execute_panel(api._parsed(panel, dict), context)


def _panel_failure(name, panel_id, code, message, *, invalidated=False):
    return {"name": name, "id": panel_id, "status": "invalidated" if invalidated else "error",
            "error": {"code": code, "message": message, "retryable": False}}


@frappe.whitelist(methods=["POST"])
def run_panel(name, panel_id, modified, context=None):
    """One fresh, version-bound query for progressive client-side refresh.

    No completed result is stored. Cancelling the client stops later requests;
    a statement already executing is subject to the database deadline.
    """
    api._system_user()
    name, panel_id = _name(name), _text(panel_id, 80, True)
    try:
        doc = frappe.get_doc(DOCTYPE, name)
        _access(doc, "read")
        if not isinstance(modified, str) or str(doc.modified) != modified:
            return _panel_failure(name, panel_id, "dashboard_changed", "Dashboard changed; reload before refreshing.", invalidated=True)
        config = api._parsed(doc.config_json, dict)
        panel = next((p for p in config["panels"] if p["id"] == panel_id), None)
        if panel is None:
            return _panel_failure(name, panel_id, "panel_missing", "Panel is no longer available; reload the dashboard.", invalidated=True)
        context = validate_context(config.get("context") if context is None else context)
        result = _execute_panel(panel, context)
        # Re-read persisted access/version before releasing this result. Sharing
        # updates also advance modified, preventing mixed configurations/scopes.
        api._system_user()
        current = frappe.get_doc(DOCTYPE, name)
        _access(current, "read")
        if str(current.modified) != modified:
            return _panel_failure(name, panel_id, "dashboard_changed", "Dashboard changed during refresh; reload it.", invalidated=True)
        _validate_panel(panel)
        return {"name": name, "modified": modified, "id": panel_id, "status": "complete",
                "result": result, "fetched_at": result["metadata"]["fetched_at"]}
    except frappe.PermissionError:
        return _panel_failure(name, panel_id, "access_revoked", "Access is no longer available; check dashboard and source permissions.", invalidated=True)
    except frappe.DoesNotExistError:
        return _panel_failure(name, panel_id, "dashboard_missing", "Dashboard or source is no longer available.", invalidated=True)
    except frappe.QueryTimeoutError:
        return _panel_failure(name, panel_id, "query_timeout", "Query exceeded its execution deadline; narrow filters and retry.")
    except DashboardValidationError as error:
        return _panel_failure(name, panel_id, "panel_invalid", str(error))
    except frappe.ValidationError:
        return _panel_failure(name, panel_id, "panel_invalid", "Panel configuration or source result is invalid; preview the panel to refine it.")
    except Exception:
        # Never expose database messages, SQL, source rows or traceback locals.
        return _panel_failure(name, panel_id, "execution_failed", "Panel could not be loaded; check its source and try again.")


@frappe.whitelist()
def run_dashboard(name, context=None):
    api._system_user()
    doc = frappe.get_doc(DOCTYPE, _name(name))
    _access(doc, "read")
    payload = _payload(doc)
    context = validate_context(payload["config"].get("context") if context is None else context)
    results = []
    for panel in payload["config"]["panels"]:
        try:
            results.append({"id": panel["id"], "result": _execute_panel(panel, context)})
        except Exception as error:
            if isinstance(error, frappe.PermissionError):
                message = "Panel access is no longer available; check source permissions and chart entitlement."
            elif isinstance(error, getattr(frappe, "QueryTimeoutError", ())):
                message = "Summary query exceeded its execution deadline; narrow filters and retry."
            elif isinstance(error, DashboardValidationError):
                message = str(error)
            elif isinstance(error, frappe.ValidationError):
                message = "Panel configuration or source result is invalid; preview the panel to refine it."
            else:
                message = "Panel could not be loaded; check its source and try again."
            results.append({"id": panel["id"], "error": message})
    # A share may be revoked while queries run. Re-read access at delivery.
    _access(frappe.get_doc(DOCTYPE, _name(name)), "read")
    return {**payload, "results": results, "fetched_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}
