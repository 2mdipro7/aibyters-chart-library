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
