"""Optional native Frappe Flow tools. All access runs as the session owner."""
import json

import frappe
from pydantic import StrictInt, StrictStr
from frappe.flow.lib.tool import ToolContext, tool
from . import agent_api, api, dashboard_api, export_api, metric_api


def _identity(ctx):
    if not isinstance(ctx, ToolContext) or not all(isinstance(x, str) and 0 < len(x) <= 255 for x in (ctx.session_id, ctx.agent, ctx.user)):
        raise frappe.PermissionError("Invalid Flow context")
    api._system_user()
    if ctx.user != frappe.session.user:
        raise frappe.PermissionError("Flow identity mismatch")
    session = frappe.db.get_value("Flow Session", ctx.session_id, ["owner", "agent"], as_dict=True)
    if not session or session.owner != ctx.user:
        raise frappe.PermissionError("Flow session unavailable")
    if ctx.agent != session.agent and not frappe.db.exists("Flow Agent Sub Agent", {"parent": session.agent, "agent": ctx.agent}):
        raise frappe.PermissionError("Flow agent mismatch")


def _call(ctx, function, *args, writable=False):
    try:
        _identity(ctx)
        if writable and ctx.read_only:
            raise frappe.PermissionError("This operation requires a writable Flow call")
        result = function(*args)
        size = len(json.dumps(result, default=str, ensure_ascii=False).encode("utf-8"))
    except frappe.PermissionError:
        raise frappe.PermissionError("Access denied; check source and dashboard permissions") from None
    except frappe.ValidationError:
        raise frappe.ValidationError("Invalid or unavailable request; check the inputs and permissions") from None
    except Exception:
        raise frappe.ValidationError("Chart request failed; check the inputs and retry") from None
    if size > api.MAX_BYTES:
        raise frappe.ValidationError("Result exceeds the Flow output limit; narrow the request")
    return result


_MAX_OFFSET = 100000
_MAX_PAGE = 100


def _page_args(search, offset, limit):
    if (not isinstance(search, str) or len(search) > 100 or
            type(offset) is not int or not 0 <= offset <= _MAX_OFFSET or
            type(limit) is not int or not 1 <= limit <= _MAX_PAGE):
        raise frappe.ValidationError("Invalid paging arguments")
    return search.strip()


def _page_result(rows, offset, limit):
    """Use at most limit rows and retain a continuation when byte-limited."""
    items = []
    for row in rows[:limit]:
        candidate = {"items": items + [row], "next_offset": offset + len(items) + 1}
        if len(json.dumps(candidate, default=str, ensure_ascii=False).encode("utf-8")) > api.MAX_BYTES:
            if not items:
                raise frappe.ValidationError("A metadata item exceeds the response size limit")
            break
        items.append(row)
    more = len(rows) > len(items)
    next_offset = offset + len(items) if more else None
    if next_offset is not None and next_offset > _MAX_OFFSET:
        raise frappe.ValidationError("Paging limit reached; refine the search")
    return {"items": items, "next_offset": next_offset}


def _page_metadata(rows, search, offset, limit, keys):
    search = _page_args(search, offset, limit).casefold()
    rows = sorted(rows, key=lambda row: (str(row[keys[0]]).casefold(), str(row[keys[0]])))
    if search:
        rows = [row for row in rows if any(search in str(row.get(key, "")).casefold() for key in keys)]
    return _page_result(rows[offset:offset + limit + 1], offset, limit)


def _sources(search, offset, limit):
    return _page_metadata(api.list_sources(), search, offset, limit, ("name", "label"))


def _fields(doctype, search, offset, limit):
    return _page_metadata(api.get_fields(doctype), search, offset, limit, ("fieldname", "label"))


def _dashboards(search, offset, limit):
    search = _page_args(search, offset, limit)
    filters = {"title": ["like", "%" + search + "%"]} if search else None
    rows = frappe.get_list(dashboard_api.DOCTYPE, fields=["name", "title", "modified"],
                           filters=filters, order_by="name asc", start=offset, page_length=limit + 1)
    return _page_result(rows, offset, limit)


@tool
def chart_capabilities(*, ctx: ToolContext) -> dict:
    """Discover chart capabilities and available workflows."""
    return _call(ctx, agent_api.capabilities)


@tool
def chart_sources(search: StrictStr = "", offset: StrictInt = 0, limit: StrictInt = 50, *, ctx: ToolContext) -> dict:
    """Page readable chart sources; search matches name or label."""
    return _call(ctx, _sources, search, offset, limit)


@tool
def chart_fields(doctype: str, search: StrictStr = "", offset: StrictInt = 0, limit: StrictInt = 50, *, ctx: ToolContext) -> dict:
    """Page readable fields for a source DocType; search matches field name or label."""
    return _call(ctx, _fields, doctype, search, offset, limit)


@tool
def chart_workflow_draft(workflow: str, *, ctx: ToolContext) -> dict:
    """Prepare a validated dashboard draft without saving it."""
    return _call(ctx, metric_api.prepare_workflow, workflow)


@tool
def chart_validate_draft(config: dict, *, ctx: ToolContext) -> dict:
    """Validate a dashboard draft without saving or fetching rows."""
    return _call(ctx, agent_api.validate_template, config)


@tool
def chart_preview_panel(panel: dict, context: dict = None, *, ctx: ToolContext) -> dict:
    """Preview one unsaved panel with current source permissions."""
    return _call(ctx, dashboard_api.preview_panel, panel, context)


@tool
def chart_list_dashboards(search: StrictStr = "", offset: StrictInt = 0, limit: StrictInt = 50, *, ctx: ToolContext) -> dict:
    """Page accessible dashboards and versions; search matches the title."""
    return _call(ctx, _dashboards, search, offset, limit)


@tool
def chart_get_dashboard(name: str, *, ctx: ToolContext) -> dict:
    """Read a dashboard configuration and panel IDs under current access checks."""
    return _call(ctx, dashboard_api.get_dashboard, name)


@tool
def chart_run_panel(name: str, panel_id: str, modified: str, context: dict = None, *, ctx: ToolContext) -> dict:
    """Read one saved dashboard panel with current access and version checks."""
    return _call(ctx, dashboard_api.run_panel, name, panel_id, modified, context)


@tool
def chart_export_status(*, ctx: ToolContext) -> dict:
    """Check whether private document export is configured and its limits."""
    return _call(ctx, export_api.get_status)


@tool(requires_confirmation=True)
def chart_request_export(name: str, modified: str, format: str, context: dict = None, *, ctx: ToolContext) -> dict:
    """Queue a private document export for the current requester and dashboard version."""
    return _call(ctx, export_api.request_export, name, modified, format, context, writable=True)


@tool
def chart_get_export(job: str, *, ctx: ToolContext) -> dict:
    """Check a private export owned by the current requester."""
    return _call(ctx, export_api.get_export, job, writable=True)
