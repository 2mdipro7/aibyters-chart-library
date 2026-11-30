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
