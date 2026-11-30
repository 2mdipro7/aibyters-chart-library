"""Owner isolation in API, Desk lists, reports and direct DocType access."""
import frappe


def has_permission(doc, ptype=None, user=None, debug=False):
    user = user or frappe.session.user
    if user == "Guest" or frappe.db.get_value("User", user, "user_type") != "System User":
        return False
    if user == "Administrator" or "System Manager" in frappe.get_roles(user):
        return True
    if ptype == "create" and doc.is_new():
        return True
    return doc.owner == user


def permission_query(user=None):
    user = user or frappe.session.user
    if user == "Guest" or frappe.db.get_value("User", user, "user_type") != "System User":
        return "1=0"
    if user == "Administrator" or "System Manager" in frappe.get_roles(user):
        return ""
    return "`tabAI Byters Dashboard`.`owner` = " + frappe.db.escape(user)
