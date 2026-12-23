import frappe


def has_permission(doc, ptype=None, user=None, debug=False):
    user = user or frappe.session.user
    if user == "Guest" or frappe.db.get_value("User", user, "user_type") != "System User":
        return False
    if "System Manager" in frappe.get_roles(user):
        return True
    if ptype == "create" and doc.is_new():
        return True
    if doc.owner != user:
        return False
    return True


def permission_query(user=None):
    user = user or frappe.session.user
    if user == "Guest" or frappe.db.get_value("User", user, "user_type") != "System User":
        return "1=0"
    if "System Manager" in frappe.get_roles(user):
        return ""
    return "`tabAI Byters Chart`.`owner` = " + frappe.db.escape(user)
