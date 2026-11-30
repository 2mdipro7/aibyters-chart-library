"""Scoped Desk adapters: dashboard history exposes metadata, never private data.

Frappe's native get_docinfo returns Version.data to document readers even when
they cannot read Version directly. These whitelisted overrides preserve native
Desk loading and sanitize only AI Byters Dashboard version entries.
"""
import json

import frappe
from frappe.desk.form import load

from . import dashboard_api, sharing_api
from .dashboard_permissions import DOCTYPE


def _identity(doc):
    if isinstance(doc, str):
        try:
            doc = json.loads(doc)
        except (TypeError, ValueError):
            return None, None
    if isinstance(doc, dict):
        return doc.get("doctype"), doc.get("name")
    return getattr(doc, "doctype", None), getattr(doc, "name", None)


def _safe_versions(doc):
    info = frappe.response.get("docinfo")
    if not isinstance(info, dict) or info.get("doctype") != DOCTYPE or str(info.get("name")) != str(doc.name):
        dashboard_api._fail("Dashboard document information could not be loaded safely")
    info["versions"] = [{key: row.get(key) for key in ("name", "creation", "owner")}
                        for row in (info.get("versions") or [])[:10]]


@frappe.whitelist()
def getdoc(doctype, name):
    if doctype != DOCTYPE:
        return load.getdoc(doctype, name)
    persisted = sharing_api._document(name)
    result = load.getdoc(DOCTYPE, persisted.name)
    _safe_versions(persisted)
    return result


@frappe.whitelist()
def get_docinfo(doc=None, doctype=None, name=None):
    supplied_type, supplied_name = _identity(doc)
    if doctype != DOCTYPE and supplied_type != DOCTYPE:
        return load.get_docinfo(doc=doc, doctype=doctype, name=name)
    # Caller content selects an identity only. Every dashboard path reloads the
    # persisted document and applies current authorization before framework code.
    if (doctype not in (None, DOCTYPE) or supplied_type not in (None, DOCTYPE)
            or name is not None and supplied_name is not None and str(name) != str(supplied_name)):
        dashboard_api._fail("Conflicting dashboard document identity")
    persisted = sharing_api._document(name if name is not None else supplied_name)
    result = load.get_docinfo(doc=persisted)
    _safe_versions(persisted)
    return result
