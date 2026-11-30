"""Authenticated discovery and draft workflows for operators and AI agents."""
import frappe

from . import api, metric_registry

WORKFLOWS = {
    "tasks": {"title": "Task operations", "source": "ToDo", "metrics": ["tasks.all", "tasks.open", "tasks.closed"],
              "groups": [("status", "Task status", "donut"), ("priority", "Priority mix", "bar")], "date": "date"},
    "credit_union_members": {"title": "Membership and KYC", "source": "CU Member", "metrics": ["cu.members", "cu.active_members", "cu.kyc_pending"],
                             "groups": [("branch", "Membership by branch", "bar"), ("kyc_status", "KYC review status", "donut")], "date": "joining_date"},
}


def _requirements(recipe):
    required = {"name", recipe["date"], *(row[0] for row in recipe["groups"])}
    for key in recipe["metrics"]:
        required.update(item["field"] for item in metric_registry.definition(key)["filters"])
    allowed = api._fields(recipe["source"])
    if not required.issubset(allowed) or allowed[recipe["date"]]["fieldtype"] not in api.DATE:
        api._fail("This workflow requires readable source fields with the expected date type")


@frappe.whitelist()
def list_metrics():
    api._system_user()
    result = []
    for key in metric_registry.DEFINITIONS:
        item = metric_registry.definition(key)
        try:
            allowed = api._fields(item["source_doctype"])
            if any(f["field"] not in allowed for f in item["filters"]) or item["date_basis"] not in allowed:
                continue
        except (frappe.PermissionError, frappe.ValidationError):
            continue
        result.append(item)
    return {"version": 1, "metrics": result}


@frappe.whitelist()
def list_workflows():
    api._system_user()
    workflows = []
    for key, recipe in WORKFLOWS.items():
        try:
            _requirements(recipe)
        except (frappe.PermissionError, frappe.ValidationError):
            continue
        workflows.append({"id": key, "title": recipe["title"], "source_doctype": recipe["source"], "panel_count": 6})
    return {"version": 1, "workflows": workflows}


@frappe.whitelist()
def prepare_workflow(workflow):
    """Return a validated draft; no document is saved or shared by this method."""
    from . import dashboard_api as dash
    api._system_user()
    if not isinstance(workflow, str) or workflow not in WORKFLOWS:
        api._fail("Unknown workflow")
    recipe = WORKFLOWS[workflow]
    _requirements(recipe)
    panels = []

    def add(key, title, kind, group=None, interval="none"):
        item = metric_registry.definition(key)
        encodings = ({"value": "measure_0"} if kind == "metric" else
                     {"name": "group_0", "value": "measure_0"} if kind == "donut" else
                     {"y": "group_0", "x": ["measure_0"]} if kind == "bar" else
                     {"x": "group_0", "y": ["measure_0"]})
        bindings = {"date": recipe["date"]}
        if recipe["source"] == "CU Member":
            bindings["branch"] = "branch"
        summary = (item["filters"][0]["field"].replace("_", " ").capitalize() + ": " + str(item["filters"][0]["value"])) if item["filters"] else "All readable " + item["unit"]
        if group:
            summary = item["unit"].capitalize() + " by " + group.replace("_", " ") + (" · monthly" if interval == "month" else "")
        panels.append({"id": "workflow_" + str(len(panels)), "title": title, "description": summary,
                       "kind": kind, "source_doctype": recipe["source"], "metric": {"id": key, "version": item["version"]},
                       "width": 4 if kind == "metric" else 6 if kind != "line" else 12,
                       "height": 180 if kind == "metric" else 320, "context_fields": bindings, "encodings": encodings,
                       "options": {"decimals": 0},
                       "query": {"mode": "aggregate", "filters": item["filters"],
                                 "group_by": [{"field": group, "interval": interval}] if group else [],
                                 "measures": [{**item["calculation"], "label": item["unit"].capitalize()}]}})

    for key in recipe["metrics"]:
        add(key, metric_registry.definition(key)["title"], "metric")
    for field, title, kind in recipe["groups"]:
        add(recipe["metrics"][0], title, kind, field)
    add(recipe["metrics"][0], "By month · " + recipe["date"].replace("_", " "), "line", recipe["date"], "month")
    return {"workflow": workflow, "config": dash.validate_config({"version": 1, "title": recipe["title"],
            "description": "Operational counts from your readable records. Inspect each panel for its definition and applied scope.",
            "theme": "dark", "panels": panels})}


@frappe.whitelist(methods=["POST"])
def preview_workflow(workflow):
    """Read current authorized values for a predefined draft, without saving it."""
    from . import dashboard_api as dash
    prepared = prepare_workflow(workflow)
    results = [{"id": panel["id"], "result": dash._execute_panel(panel)} for panel in prepared["config"]["panels"]]
    api._system_user()
    return {**prepared, "results": results}
