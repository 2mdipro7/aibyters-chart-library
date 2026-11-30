"""Dashboard ACLs for custom endpoints, direct documents and filtered lists.

Frappe native DocShare fallbacks can override controller denials. Dashboard
shares therefore use an explicit ACL and the controller rejects native grants.
"""
import json

import frappe

DOCTYPE = "AI Byters Dashboard"
MAX_SHARES = 200


def is_system_user(user):
    return bool(user and user != "Guest"
                and frappe.db.get_value("User", user, "user_type") == "System User"
                and frappe.db.get_value("User", user, "enabled"))


def shares_for(doc):
    """Read only the explicit bounded ACL; malformed storage fails closed."""
    value = getattr(doc, "shares_json", None) or "{}"
    try:
        shares = json.loads(value)
    except (TypeError, ValueError):
        return {}
    if not isinstance(shares, dict) or len(shares) > MAX_SHARES:
        return {}
    return {user: access for user, access in shares.items()
            if isinstance(user, str) and access in ("view", "edit")}


def _persisted(doc):
    # REST bodies can forge owner/ACL before permission checks run.
    if getattr(doc, "doctype", None) == DOCTYPE and getattr(doc, "name", None) and not doc.is_new():
        return frappe.db.get_value(DOCTYPE, doc.name, ["owner", "shares_json"], as_dict=True)
    return doc


def has_permission(doc, ptype=None, user=None, debug=False):
    user = user or frappe.session.user
    if not is_system_user(user):
        return False
    if user == "Administrator" or "System Manager" in frappe.get_roles(user):
        return True
    if ptype == "create" and doc.is_new():
        return True
    stored = _persisted(doc)
    if stored is None:
        return False
    if stored.owner == user:
        return True
    access = shares_for(stored).get(user)
    if ptype in (None, "read", "select"):
        return access in ("view", "edit")
    return ptype == "write" and access == "edit"


def permission_query(user=None):
    user = user or frappe.session.user
    if not is_system_user(user):
        return "1=0"
    if user == "Administrator" or "System Manager" in frappe.get_roles(user):
        return ""
    table = "`tabAI Byters Dashboard`"
    owner = table + ".`owner` = " + frappe.db.escape(user)
    field = "COALESCE(NULLIF(" + table + ".`shares_json`, ''), '{}')"
    if getattr(frappe.db, "db_type", None) == "postgres":
        grant = "(" + field + ")::jsonb ->> " + frappe.db.escape(user)
    else:
        path = "$." + json.dumps(user, ensure_ascii=False)
        grant = "JSON_UNQUOTE(JSON_EXTRACT(" + field + ", " + frappe.db.escape(path) + "))"
    return "(" + owner + " OR " + grant + " IN ('view', 'edit'))"
