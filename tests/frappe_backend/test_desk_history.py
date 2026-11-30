"""Scoped Desk override tests without a running Frappe installation."""
import json
import sys
import types
import unittest
from unittest.mock import Mock, patch

from test_validation import frappe, PermissionError, ValidationError

form = types.ModuleType("frappe.desk.form")
form.load = types.SimpleNamespace(getdoc=Mock(), get_docinfo=Mock())
with patch.dict(sys.modules, {"frappe.desk": types.ModuleType("frappe.desk"), "frappe.desk.form": form}):
    from aibyters_charts import desk_history as desk


class DeskHistoryTests(unittest.TestCase):
    def setUp(self):
        self.doc = types.SimpleNamespace(doctype=desk.DOCTYPE, name="stored")
        patcher = patch.object(desk.sharing_api, "_document", return_value=self.doc)
        self.document = patcher.start()
        self.addCleanup(patcher.stop)
        response = patch.object(frappe, "response", {}, create=True)
        response.start()
        self.addCleanup(response.stop)
        self.getdoc = Mock(side_effect=self.native)
        self.getinfo = Mock(side_effect=self.native)
        loader = patch.object(desk, "load", types.SimpleNamespace(getdoc=self.getdoc, get_docinfo=self.getinfo))
        loader.start()
        self.addCleanup(loader.stop)

    def native(self, *args, **kwargs):
        frappe.response["docinfo"] = {"doctype": desk.DOCTYPE, "name": "stored", "comments": ["preserved"],
                                       "versions": [{"name": "audit", "creation": "now", "owner": "actor", "data": "private"}]}
        return "native result"

    def test_native_document_fields_and_info_are_preserved_but_versions_sanitized(self):
        self.assertEqual(desk.getdoc(desk.DOCTYPE, "stored"), "native result")
        self.assertEqual(frappe.response["docinfo"]["comments"], ["preserved"])
        self.assertEqual(frappe.response["docinfo"]["versions"], [{"name": "audit", "creation": "now", "owner": "actor"}])
        self.getdoc.assert_called_once_with(desk.DOCTYPE, "stored")

    def test_caller_document_is_only_an_identity_and_never_used_for_authorization(self):
        forged = {"doctype": desk.DOCTYPE, "name": "stored", "owner": "forged", "shares_json": "forged"}
        for argument in (forged, json.dumps(forged), types.SimpleNamespace(**forged)):
            desk.get_docinfo(doc=argument)
            self.getinfo.assert_called_with(doc=self.doc)
        self.assertNotIn("data", frappe.response["docinfo"]["versions"][0])

    def test_unauthorized_forged_document_cannot_reach_native_loader(self):
        self.document.side_effect = PermissionError("denied")
        self.assertRaises(PermissionError, desk.get_docinfo, doc={"doctype": desk.DOCTYPE, "name": "stored", "owner": "forged"})
        self.getinfo.assert_not_called()

    def test_conflicting_identities_fail_closed(self):
        for arguments in ({"doctype": desk.DOCTYPE, "name": "other", "doc": {"doctype": desk.DOCTYPE, "name": "stored"}},
                          {"doctype": "ToDo", "name": "stored", "doc": {"doctype": desk.DOCTYPE, "name": "stored"}},
                          {"doctype": desk.DOCTYPE, "name": "stored", "doc": {"doctype": "ToDo", "name": "stored"}}):
            self.assertRaises(ValidationError, desk.get_docinfo, **arguments)
        self.document.assert_not_called()
        self.getinfo.assert_not_called()

    def test_unrelated_doctypes_delegate_without_interception(self):
        self.assertEqual(desk.getdoc("ToDo", "task"), "native result")
        supplied = {"doctype": "ToDo", "name": "task"}
        self.assertEqual(desk.get_docinfo(doc=supplied, doctype="ToDo", name="task"), "native result")
        self.getdoc.assert_called_once_with("ToDo", "task")
        self.getinfo.assert_called_once_with(doc=supplied, doctype="ToDo", name="task")
        self.document.assert_not_called()
