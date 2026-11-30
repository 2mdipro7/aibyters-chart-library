"""Offline ACL and sharing contract checks; real permission APIs run in Bench."""
import json
import types
import unittest
from unittest.mock import patch

from test_validation import frappe, PermissionError, ValidationError
from aibyters_charts import dashboard_permissions as acl, sharing_api as sharing


class SharingTests(unittest.TestCase):
    def setUp(self):
        self.users = {"alice": ("System User", 1), "bob": ("System User", 1),
                      "manager": ("System User", 1), "website": ("Website User", 1),
                      "disabled": ("System User", 0)}
        self.doc = types.SimpleNamespace(owner="alice", name="dashboard", modified="now",
                                         shares_json='{"bob":"view"}', is_new=lambda: False,
                                         check_permission=lambda permission: None,
                                         has_permission=lambda permission: True)
        self.addCleanup(patch.stopall)
        self.audits = []
        patch.object(frappe, "session", types.SimpleNamespace(user="alice")).start()
        patch.object(frappe.db, "get_value", side_effect=self.value).start()
        patch.object(frappe, "get_roles", side_effect=lambda user: ["System Manager"] if user == "manager" else []).start()
        patch.object(frappe, "get_doc", side_effect=self.document, create=True).start()
        for method in ("savepoint", "rollback", "release_savepoint"):
            patch.object(frappe.db, method, create=True).start()

    def document(self, doctype, *args, **kwargs):
        if isinstance(doctype, dict):
            return types.SimpleNamespace(insert=lambda **options: self.audits.append(doctype))
        return self.doc

    def value(self, doctype, name, field, **kwargs):
        if doctype == "User":
            return self.users.get(name, (None, 0))[0 if field == "user_type" else 1]
        if doctype == acl.DOCTYPE:
            return types.SimpleNamespace(owner="alice", shares_json=self.doc.shares_json)

    def test_owner_manager_viewer_editor_and_denial_matrix(self):
        for user in ("alice", "manager"):
            for permission in ("read", "write", "delete", "share"):
                self.assertTrue(acl.has_permission(self.doc, permission, user))
        for grant in ("view", "edit"):
            self.doc.shares_json = json.dumps({"bob": grant})
            for permission in (None, "read", "select"):
                self.assertTrue(acl.has_permission(self.doc, permission, "bob"))
            self.assertEqual(acl.has_permission(self.doc, "write", "bob"), grant == "edit")
            for permission in ("delete", "share", "export"):
                self.assertFalse(acl.has_permission(self.doc, permission, "bob"))
        self.doc.shares_json = "{}"
        self.assertFalse(acl.has_permission(self.doc, "read", "bob"))
        for user in ("Guest", "website", "disabled", "unknown"):
            self.doc.shares_json = json.dumps({user: "edit"})
            for permission in ("read", "write", "delete", "share"):
                self.assertFalse(acl.has_permission(self.doc, permission, user))
            self.assertEqual(acl.permission_query(user), "1=0")

    def test_permission_checks_use_persisted_owner_and_acl(self):
        self.doc.doctype = acl.DOCTYPE
        self.doc.owner = "bob"
        self.doc.shares_json = '{}'
        self.assertFalse(acl.has_permission(self.doc, "write", "bob"))
        self.assertFalse(acl.has_permission(self.doc, "delete", "bob"))

    def test_list_condition_includes_precise_escaped_json_membership(self):
        with patch.object(frappe.db, "escape", side_effect=lambda value: repr(value)):
            query = acl.permission_query("bob")
        self.assertIn("JSON_EXTRACT", query)
        self.assertIn('$."bob"', query)
        self.assertIn("IN ('view', 'edit')", query)
        self.assertIn("`owner`", query)
        self.assertEqual(acl.permission_query("manager"), "")

    def test_acl_parser_fails_closed(self):
        for value in ("[1]", "invalid", "null", '{"bob":"share"}', '{"bob":true}'):
            self.doc.shares_json = value
            self.assertEqual(acl.shares_for(self.doc), {})

    def test_metadata_is_only_visible_to_managers(self):
        self.assertEqual(sharing.get_access("dashboard")["shares"], [{"user": "bob", "access": "view"}])
        frappe.session.user = "bob"
        access = sharing.get_access("dashboard")
        self.assertEqual(access, {"can_edit": False, "can_delete": False, "can_share": False,
                                  "owner": "alice", "shares": []})
        with self.assertRaises(PermissionError):
            sharing.set_access("dashboard", "disabled", "edit", "now")

    def test_access_capabilities_respect_native_role_permission_restrictions(self):
        self.doc.has_permission = lambda permission: False
        access = sharing.get_access("dashboard")
        self.assertFalse(access["can_edit"])
        self.assertFalse(access["can_delete"])
        self.assertTrue(access["can_share"])

    def test_mutation_requires_concurrency_target_and_strict_access(self):
        for user, access, modified in (("bob", "edit", "old"), ("Guest", "view", "now"),
                                       ("alice", "edit", "now"), ("website", "view", "now"),
                                       ("disabled", "edit", "now"), ("bob", [], "now"),
                                       ("bob", "admin", "now"), (None, "edit", "now")):
            with self.subTest(user=user, access=access), self.assertRaises(ValidationError):
                sharing.set_access("dashboard", user, access, modified)

    def test_set_downgrade_remove_bumps_timestamp_without_document_save(self):
        def update(doctype, name, values):
            self.doc.shares_json = values["shares_json"]
            self.doc.modified += "1"
        self.doc.reload = lambda: None
        self.doc.notify_update = lambda: None
        with patch.object(frappe.db, "set_value", side_effect=update, create=True):
            result = sharing.set_access("dashboard", "bob", "edit", "now")
            self.assertEqual(result["shares"], [{"user": "bob", "access": "edit"}])
            self.assertEqual(result["modified"], "now1")
            sharing.set_access("dashboard", "bob", "view", "now1")
            self.users["bob"] = ("System User", 0)
            sharing.set_access("dashboard", "bob", "remove", "now11")
            self.assertEqual(acl.shares_for(self.doc), {})
        events = [json.loads(record["data"])["dashboard_access"] for record in self.audits]
        self.assertEqual([event["action"] for event in events], ["change", "change", "remove"])
        self.assertEqual(events[0], {"action": "change", "user": "bob", "previous": "view", "current": "edit"})
        self.assertTrue(all(record["doctype"] == "Version" and record["docname"] == "dashboard" for record in self.audits))

    def test_revision_query_omits_historical_configuration_and_is_bounded(self):
        frappe.session.user = "bob"
        with patch.object(frappe, "get_all", return_value=[], create=True) as query:
            self.assertEqual(sharing.list_revisions("dashboard"), [])
        self.assertEqual(query.call_args.kwargs["fields"], ["name", "creation", "owner"])
        self.assertEqual(query.call_args.kwargs["limit_page_length"], 50)
        self.assertEqual(query.call_args.kwargs["filters"], {"ref_doctype": acl.DOCTYPE, "docname": "dashboard"})
        self.doc.shares_json = "{}"
        with patch.object(frappe, "get_all", create=True) as query:
            self.assertRaises(PermissionError, sharing.list_revisions, "dashboard")
            query.assert_not_called()

    def test_identical_grant_and_missing_removal_are_noops(self):
        with patch.object(frappe.db, "set_value", create=True) as update:
            result = sharing.set_access("dashboard", "bob", "view", "now")
            self.assertEqual(result["modified"], "now")
            result = sharing.set_access("dashboard", "website", "remove", "now")
            self.assertEqual(result["modified"], "now")
            update.assert_not_called()
        self.assertEqual(self.audits, [])

    def test_audit_failure_rolls_back_before_propagating(self):
        def failure(doctype, *args, **kwargs):
            if isinstance(doctype, dict):
                raise RuntimeError("audit unavailable")
            return self.doc
        with patch.object(frappe, "get_doc", side_effect=failure), patch.object(frappe.db, "set_value", create=True), \
                patch.object(frappe.db, "rollback") as rollback, patch.object(frappe.db, "release_savepoint") as release:
            self.assertRaisesRegex(RuntimeError, "audit unavailable", sharing.set_access, "dashboard", "bob", "edit", "now")
        rollback.assert_called_once()
        self.assertEqual(rollback.call_args.kwargs["save_point"], release.call_args.args[0])


if __name__ == "__main__":
    unittest.main()
