"""Authenticated, owner-managed dashboard ACLs and bounded revision metadata."""
import json
from uuid import uuid4

import frappe

from . import api, dashboard_api
from .dashboard_permissions import DOCTYPE, MAX_SHARES, has_permission, is_system_user, shares_for


def _document(name, *, lock=False):
    api._system_user()
    doc = frappe.get_doc(DOCTYPE, dashboard_api._name(name), for_update=lock)
    dashboard_api._access(doc, "read")
    return doc


def _access_info(doc):
    manager = has_permission(doc, "share")
    return {
        "can_edit": bool(has_permission(doc, "write") and doc.has_permission("write")),
        "can_delete": bool(has_permission(doc, "delete") and doc.has_permission("delete")),
        "can_share": bool(manager),
        "owner": doc.owner,
        "shares": [{"user": user, "access": access}
                   for user, access in sorted(shares_for(doc).items())] if manager else [],
    }


@frappe.whitelist()
def get_access(name):
    return _access_info(_document(name))


@frappe.whitelist(methods=["POST"])
def set_access(name, user, access, modified):
    doc = _document(name, lock=True)
    if not has_permission(doc, "share"):
        frappe.throw("Only the dashboard owner or a System Manager can manage access", frappe.PermissionError)
    dashboard_api._conflict(doc, modified)
    user = dashboard_api._text(user, 140, True)
    if user == doc.owner or user == "Guest":
        dashboard_api._fail("Choose a team member other than the dashboard owner or Guest")
    if not isinstance(access, str) or access not in ("view", "edit", "remove"):
        dashboard_api._fail("Access must be view, edit or remove")
    # Removal also works after a recipient is disabled or becomes a Website User.
    if access != "remove" and not is_system_user(user):
        dashboard_api._fail("Sharing requires an enabled System User")
    shares = shares_for(doc)
    previous = shares.get(user)
    current = None if access == "remove" else access
    if previous == current:
        return {**_access_info(doc), "modified": str(doc.modified)}
    if access == "remove":
        shares.pop(user, None)
    else:
        shares[user] = access
    if len(shares) > MAX_SHARES:
        dashboard_api._fail("A dashboard can be shared with at most 200 team members")
    # The audit payload describes one bounded change, never an entire recipient
    # list or source configuration. Native Version supplies actor and timestamp.
    audit = {"dashboard_access": {"action": "remove" if current is None else "grant" if previous is None else "change",
                                  "user": user, "previous": previous, "current": current}}
    # Only this path writes ACLs. A savepoint keeps ACL and audit atomic even for
    # Python callers that catch an insertion error and continue their transaction.
    savepoint = "dashboard_acl_" + uuid4().hex
    frappe.db.savepoint(savepoint)
    try:
        frappe.db.set_value(DOCTYPE, doc.name, {
            "shares_json": json.dumps(shares, ensure_ascii=False, sort_keys=True),
        })
        frappe.get_doc({"doctype": "Version", "ref_doctype": DOCTYPE, "docname": doc.name,
                        "data": json.dumps(audit, ensure_ascii=False, sort_keys=True)}).insert(ignore_permissions=True)
    except Exception:
        frappe.db.rollback(save_point=savepoint)
        raise
    finally:
        frappe.db.release_savepoint(savepoint)
    doc.reload()
    doc.notify_update()
    return {**_access_info(doc), "modified": str(doc.modified)}


@frappe.whitelist()
def list_revisions(name):
    doc = _document(name)
    # Omit Version.data: old bindings/filters must not leak through this endpoint.
    return frappe.get_all("Version", filters={"ref_doctype": DOCTYPE, "docname": doc.name},
                          fields=["name", "creation", "owner"],
                          order_by="creation desc, name desc", limit_page_length=50)
