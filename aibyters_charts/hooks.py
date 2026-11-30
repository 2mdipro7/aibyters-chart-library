app_name = "aibyters_charts"
app_title = "AI Byters Charts"
app_publisher = "AI Byters"
app_description = "Permission-aware charts for Frappe"
app_email = "contact@aibyters.com"
app_license = "MIT"
app_home = "/app/aibyters-charts"
app_logo_url = "/assets/aibyters_charts/images/logo.svg"

has_permission = {"AI Byters Chart": "aibyters_charts.permissions.has_permission", "AI Byters Dashboard": "aibyters_charts.dashboard_permissions.has_permission"}
permission_query_conditions = {"AI Byters Chart": "aibyters_charts.permissions.permission_query", "AI Byters Dashboard": "aibyters_charts.dashboard_permissions.permission_query"}

override_whitelisted_methods = {
    "frappe.desk.form.load.getdoc": "aibyters_charts.desk_history.getdoc",
    "frappe.desk.form.load.get_docinfo": "aibyters_charts.desk_history.get_docinfo",
}

# Export records are metadata only; native REST mutation and sharing are denied.
has_permission["AI Byters Export Job"] = "aibyters_charts.export_jobs.has_permission"
permission_query_conditions["AI Byters Export Job"] = "aibyters_charts.export_jobs.permission_query"
scheduler_events = {"hourly": ["aibyters_charts.export_jobs.cleanup_expired"]}

# Optional native Flow discovers these paths only on sites with Flow installed.
flow_tools = [
    "aibyters_charts.flow_tools.chart_capabilities",
    "aibyters_charts.flow_tools.chart_sources",
    "aibyters_charts.flow_tools.chart_fields",
    "aibyters_charts.flow_tools.chart_workflow_draft",
    "aibyters_charts.flow_tools.chart_validate_draft",
    "aibyters_charts.flow_tools.chart_preview_panel",
    "aibyters_charts.flow_tools.chart_list_dashboards",
    "aibyters_charts.flow_tools.chart_get_dashboard",
    "aibyters_charts.flow_tools.chart_run_panel",
    "aibyters_charts.flow_tools.chart_export_status",
    "aibyters_charts.flow_tools.chart_request_export",
    "aibyters_charts.flow_tools.chart_get_export",
]
