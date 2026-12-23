"""Disposable-site integration tests for ACLs through custom and native APIs."""
import json
import copy
import types
from unittest.mock import patch

import frappe
from frappe import client
from frappe.tests.utils import FrappeTestCase

from aibyters_charts import dashboard_api as dash, sharing_api as sharing
from .test_ai_byters_dashboard import count_config


class TestDashboardTeamAccess(FrappeTestCase):
    def setUp(self):
        # Legacy FrappeTestCase isolates a class transaction, not each method.
        # Migration failure fixtures must not affect later migration tests.
        frappe.db.savepoint("dashboard_team_method")
        self.addCleanup(lambda: frappe.db.rollback(save_point="dashboard_team_method"))
        frappe.set_user("Administrator")
        self.addCleanup(lambda: frappe.set_user("Administrator"))
        self.owner, self.viewer, self.editor, self.other = [self.user() for _ in range(4)]
        frappe.set_user(self.owner)
        self.saved = dash.save_dashboard(count_config(["missing-team-test-" + frappe.generate_hash(length=8)]))

    def user(self, user_type="System User", manager=False):
        roles = [{"role": "Desk User"}] if user_type == "System User" else []
        if manager:
            roles.append({"role": "System Manager"})
        return frappe.get_doc({"doctype": "User", "email": "team-" + frappe.generate_hash(length=12) + "@example.test",
                               "first_name": "Team Test", "user_type": user_type,
                               "send_welcome_email": 0, "roles": roles}).insert().name

    def grant(self, user, access):
        frappe.set_user(self.owner)
        modified = frappe.db.get_value(dash.DOCTYPE, self.saved["name"], "modified")
        return sharing.set_access(self.saved["name"], user, access, str(modified))

    def desk_request(self, method, **arguments):
        from frappe.handler import execute_cmd
        with patch.object(frappe, "form_dict", frappe._dict(arguments)), \
                patch.object(frappe.local, "response", frappe._dict({"docs": []})), \
                patch.object(frappe.local, "request", types.SimpleNamespace(method="GET"), create=True):
            execute_cmd(method)
            return copy.deepcopy(frappe.response)

    def test_view_edit_and_revocation_apply_to_native_document_and_list_apis(self):
        name = self.saved["name"]
        self.grant(self.viewer, "view")
        self.grant(self.editor, "edit")
        for user in (self.viewer, self.editor):
            frappe.set_user(user)
            self.assertEqual(client.get(dash.DOCTYPE, name)["name"], name)
            self.assertIn(name, [row.name for row in client.get_list(dash.DOCTYPE)])
            self.assertIn("result", dash.run_dashboard(name)["results"][0])
            self.assertEqual(sharing.get_access(name)["shares"], [])
            self.assertRaises(frappe.PermissionError, sharing.set_access, name, self.other, "edit", str(frappe.db.get_value(dash.DOCTYPE, name, "modified")))
            doc = frappe.get_doc(dash.DOCTYPE, name)
            self.assertRaises(frappe.PermissionError, doc.check_permission, "delete")
            self.assertRaises(frappe.PermissionError, client.delete, dash.DOCTYPE, name)
        frappe.set_user(self.viewer)
        self.assertRaises(frappe.PermissionError, frappe.get_doc(dash.DOCTYPE, name).save)
        frappe.set_user(self.editor)
        doc = frappe.get_doc(dash.DOCTYPE, name)
        doc.owner = self.editor
        doc.shares_json = json.dumps({self.other: "edit"})
        config = json.loads(doc.config_json)
        config["title"] = "Team editor update"
        doc.config_json = json.dumps(config)
        client.save(doc.as_dict())
        stored = frappe.db.get_value(dash.DOCTYPE, name, ["owner", "shares_json"], as_dict=True)
        self.assertEqual(stored.owner, self.owner)
        self.assertEqual(json.loads(stored.shares_json), {self.viewer: "view", self.editor: "edit"})
        self.grant(self.viewer, "remove")
        frappe.set_user(self.viewer)
        self.assertRaises(frappe.PermissionError, client.get, dash.DOCTYPE, name)
        self.assertRaises(frappe.PermissionError, dash.run_dashboard, name)
        self.assertRaises(frappe.PermissionError, sharing.list_revisions, name)
        self.assertNotIn(name, [row.name for row in client.get_list(dash.DOCTYPE)])
        frappe.set_user(self.other)
        forged = frappe.get_doc(dash.DOCTYPE, name)
        forged.owner = self.other
        forged.shares_json = json.dumps({self.other: "edit"})
        self.assertRaises(frappe.PermissionError, forged.save)

    def test_acl_storage_is_hidden_from_direct_read_and_list(self):
        self.grant(self.viewer, "view")
        frappe.set_user(self.viewer)
        # Frappe serializes a restricted field as null in a full document.
        self.assertIsNone(client.get(dash.DOCTYPE, self.saved["name"]).get("shares_json"))
        rows = client.get_list(dash.DOCTYPE, fields=["*"])
        self.assertTrue(rows)
        self.assertTrue(all(row.get("shares_json") is None for row in rows))

    def test_native_public_guest_website_and_escalated_sharing_are_rejected(self):
        frappe.set_user("Administrator")
        website = self.user("Website User")
        name = self.saved["name"]
        for args in ({"user": self.viewer}, {"user": "Guest"}, {"user": website},
                     {"everyone": 1}, {"user": self.editor, "write": 1, "share": 1}):
            self.assertRaises(frappe.PermissionError, frappe.share.add, dash.DOCTYPE, name, **args)
        self.assertEqual(frappe.get_all("DocShare", filters={"share_doctype": dash.DOCTYPE, "share_name": name}), [])
        frappe.set_user(self.owner)
        for user in ("Guest", website, self.owner):
            self.assertRaises(frappe.ValidationError, sharing.set_access, name, user, "view", str(frappe.db.get_value(dash.DOCTYPE, name, "modified")))

    def test_account_disable_and_website_conversion_revoke_live_grants(self):
        name = self.saved["name"]
        self.grant(self.viewer, "view")
        frappe.set_user("Administrator")
        user = frappe.get_doc("User", self.viewer)
        user.enabled = 0
        user.save()
        frappe.set_user(self.viewer)
        self.assertRaises(frappe.PermissionError, client.get, dash.DOCTYPE, name)
        self.assertNotIn(name, [row.name for row in client.get_list(dash.DOCTYPE)])
        frappe.set_user("Administrator")
        user.enabled = 1
        user.user_type = "Website User"
        user.roles = []
        user.save()
        frappe.set_user(self.viewer)
        self.assertRaises(frappe.PermissionError, client.get, dash.DOCTYPE, name)
        # Website users have no Desk DocType role and may be denied at list entry.
        try:
            rows = client.get_list(dash.DOCTYPE)
        except frappe.PermissionError:
            rows = []
        self.assertNotIn(name, [row.name for row in rows])
        self.grant(self.viewer, "remove")

    def test_sharing_does_not_change_source_record_scope(self):
        name = self.saved["name"]
        frappe.set_user("Administrator")
        rows = [frappe.get_doc({"doctype": "ToDo", "description": "Team source scope", "allocated_to": user}).insert().name
                for user in (self.owner, self.viewer)]
        frappe.set_user(self.owner)
        current = dash.get_dashboard(name)
        dash.save_dashboard(count_config(rows), name, current["modified"])
        self.grant(self.viewer, "view")
        frappe.set_user(self.viewer)
        result = dash.run_dashboard(name)["results"][0]["result"]
        self.assertEqual(result["frame"]["rows"], [{"measure_0": 1}])
        self.assertEqual(len(frappe.get_list("ToDo", filters={"name": ["in", rows]})), 1)

    def test_native_versions_exist_and_readers_receive_only_metadata(self):
        name = self.saved["name"]
        self.grant(self.editor, "edit")
        frappe.set_user(self.editor)
        current = dash.get_dashboard(name)
        config = current["config"]
        config["title"] = "Versioned team edit"
        # Saves skip Version rows while tests run: v16 reads frappe.in_test, v15 reads
        # frappe.flags.in_test. Exercise the API with the deployed value so the native
        # Version path actually runs.
        deployed = (patch.object(frappe, "in_test", False) if hasattr(frappe, "in_test")
                    else patch.dict(frappe.flags, {"in_test": False}))
        with deployed:
            dash.save_dashboard(config, name, current["modified"])
        versions = sharing.list_revisions(name)
        self.assertTrue(versions)
        self.assertTrue(all(set(row) == {"name", "creation", "owner"} for row in versions))
        self.assertEqual(versions[0].owner, self.editor)
        self.assertLessEqual(len(versions), 50)
        frappe.set_user("Administrator")
        version = frappe.get_doc("Version", versions[0].name)
        self.assertIn("config_json", [entry[0] for entry in json.loads(version.data)["changed"]])

    def test_sharing_requires_current_timestamp_and_manager_can_manage(self):
        name = self.saved["name"]
        result = self.grant(self.viewer, "view")
        self.assertRaises(frappe.ValidationError, sharing.set_access, name, self.editor, "edit", self.saved["modified"])
        self.assertRaises(frappe.ValidationError, dash.save_dashboard, self.saved["config"], name, self.saved["modified"])
        frappe.set_user("Administrator")
        manager = self.user(manager=True)
        frappe.set_user(manager)
        rights = sharing.get_access(name)
        self.assertTrue(rights["can_delete"] and rights["can_share"])
        sharing.set_access(name, self.editor, "edit", result["modified"])

    def legacy_share(self, user=None, **kwargs):
        legacy = frappe.get_doc({"doctype": "DocShare", "share_doctype": dash.DOCTYPE,
                                  "share_name": self.saved["name"], "user": user, "read": 1, **kwargs})
        legacy.db_insert()
        return legacy

    def test_schema_update_preserves_valid_grants_and_other_doctype_shares(self):
        from .ai_byters_dashboard import on_doctype_update
        frappe.set_user("Administrator")
        task = frappe.get_doc({"doctype": "ToDo", "description": "Share migration scope"}).insert()
        source_share = frappe.share.add("ToDo", task.name, user=self.viewer)
        # Recreate an unsupported grant that predates validate_share. This is a
        # test fixture only; normal native share insertion is denied above.
        legacy = self.legacy_share(everyone=1)
        self.legacy_share(self.viewer)
        self.legacy_share(self.editor, write=1, share=1)
        self.legacy_share("Guest")
        frappe.db.set_value("User", self.other, "enabled", 0)
        self.legacy_share(self.other)
        self.legacy_share(self.user("Website User"))
        self.assertTrue(frappe.db.exists("DocShare", legacy.name))
        result = on_doctype_update()
        self.assertGreaterEqual(result["converted"], 2)
        self.assertGreaterEqual(result["removed"], 4)
        self.assertFalse(frappe.db.exists("DocShare", legacy.name))
        self.assertTrue(frappe.db.exists("DocShare", source_share.name))
        stored = frappe.db.get_value(dash.DOCTYPE, self.saved["name"], ["owner", "shares_json"], as_dict=True)
        self.assertEqual(stored.owner, self.owner)
        self.assertEqual(json.loads(stored.shares_json), {self.viewer: "view", self.editor: "edit"})

    def test_schema_update_explicit_grants_win_and_overflow_stops_without_removal(self):
        from .ai_byters_dashboard import on_doctype_update
        self.grant(self.viewer, "view")
        frappe.set_user("Administrator")
        legacy = self.legacy_share(self.viewer, write=1)
        on_doctype_update()
        self.assertEqual(json.loads(frappe.db.get_value(dash.DOCTYPE, self.saved["name"], "shares_json"))[self.viewer], "view")
        shares = {"existing-" + str(index): "view" for index in range(200)}
        frappe.db.set_value(dash.DOCTYPE, self.saved["name"], "shares_json", json.dumps(shares))
        legacy = self.legacy_share(self.editor, write=1)
        self.assertRaises(frappe.ValidationError, on_doctype_update)
        self.assertTrue(frappe.db.exists("DocShare", legacy.name))
        self.assertEqual(json.loads(frappe.db.get_value(dash.DOCTYPE, self.saved["name"], "shares_json")), shares)
        frappe.db.set_value(dash.DOCTYPE, self.saved["name"], "shares_json", "invalid")
        self.assertRaises(frappe.ValidationError, on_doctype_update)
        self.assertTrue(frappe.db.exists("DocShare", legacy.name))

    def test_actual_access_changes_have_bounded_actor_time_audits_and_noops_do_not(self):
        name = self.saved["name"]
        first = self.grant(self.viewer, "view")
        unchanged = self.grant(self.viewer, "view")
        self.assertEqual(first["modified"], unchanged["modified"])
        missing = self.grant(self.other, "remove")
        self.assertEqual(first["modified"], missing["modified"])
        self.grant(self.viewer, "edit")
        self.grant(self.viewer, "remove")
        records = frappe.get_all("Version", filters={"ref_doctype": dash.DOCTYPE, "docname": name},
                                 fields=["name", "owner", "creation", "data"], order_by="creation asc")
        self.assertEqual(len(records), 3)
        events = [json.loads(record.data)["dashboard_access"] for record in records]
        self.assertEqual([event["action"] for event in events], ["grant", "change", "remove"])
        self.assertEqual([(event["previous"], event["current"]) for event in events],
                         [(None, "view"), ("view", "edit"), ("edit", None)])
        self.assertTrue(all(event["user"] == self.viewer for event in events))
        self.assertTrue(all(record.owner == self.owner and record.creation for record in records))
        self.assertTrue(all(len(record.data.encode("utf-8")) < 1024 for record in records))
        frappe.set_user(self.viewer)
        self.assertRaises(frappe.PermissionError, dash.get_dashboard, name)

    def test_native_version_and_desk_handlers_never_expose_private_audit_payloads(self):
        name = self.saved["name"]
        self.grant(self.viewer, "view")
        self.grant(self.editor, "edit")
        self.grant(self.other, "view")
        revision = sharing.list_revisions(name)[0]["name"]
        methods = {"frappe.desk.form.load.getdoc": "aibyters_charts.desk_history.getdoc",
                   "frappe.desk.form.load.get_docinfo": "aibyters_charts.desk_history.get_docinfo"}
        for method, expected in methods.items():
            self.assertEqual(frappe.override_whitelisted_method(method), expected)
            self.assertEqual(frappe.get_hooks("override_whitelisted_methods")[method], [expected])
        for user in (self.viewer, self.editor):
            frappe.set_user(user)
            self.assertRaises(frappe.PermissionError, client.get, "Version", revision)
            self.assertRaises(frappe.PermissionError, client.get_list, "Version", fields=["name", "data"])
            self.assertRaises(frappe.PermissionError, client.get_value, "Version", "data", {"name": revision})
            for method in methods:
                response = self.desk_request(method, doctype=dash.DOCTYPE, name=name)
                versions = response["docinfo"]["versions"]
                self.assertTrue(versions)
                self.assertTrue(all(set(row) == {"name", "owner", "creation"} for row in versions))
                self.assertNotIn(self.other, json.dumps(response["docinfo"], default=str))
                if method.endswith("getdoc"):
                    self.assertEqual(response["docs"][0].name, name)
            forged = {"doctype": dash.DOCTYPE, "name": name, "owner": user,
                      "shares_json": json.dumps({user: "edit", self.other: "edit"})}
            response = self.desk_request("frappe.desk.form.load.get_docinfo", doc=json.dumps(forged))
            self.assertTrue(all("data" not in row for row in response["docinfo"]["versions"]))
            self.assertEqual(sharing.get_access(name)["shares"], [])
            self.assertRaises(frappe.PermissionError, sharing.set_access, name, self.other, "edit",
                              str(frappe.db.get_value(dash.DOCTYPE, name, "modified")))
        frappe.set_user("Administrator")
        self.assertIn("dashboard_access", json.loads(client.get("Version", revision)["data"]))

    def test_forged_docinfo_argument_cannot_authorize_an_unshared_dashboard(self):
        name = self.saved["name"]
        frappe.set_user(self.other)
        forged = {"doctype": dash.DOCTYPE, "name": name, "owner": self.other,
                  "shares_json": json.dumps({self.other: "edit"})}
        self.assertRaises(frappe.PermissionError, self.desk_request, "frappe.desk.form.load.get_docinfo", doc=json.dumps(forged))
        self.assertRaises(frappe.PermissionError, self.desk_request, "frappe.desk.form.load.getdoc", doctype=dash.DOCTYPE, name=name)

    def test_desk_overrides_leave_unrelated_documents_unchanged(self):
        frappe.set_user("Administrator")
        task = frappe.get_doc({"doctype": "ToDo", "description": "Unrelated Desk loading", "allocated_to": self.viewer}).insert()
        frappe.set_user(self.viewer)
        with patch.object(sharing, "_document", side_effect=AssertionError("Dashboard wrapper intercepted ToDo")):
            for method in ("frappe.desk.form.load.getdoc", "frappe.desk.form.load.get_docinfo"):
                response = self.desk_request(method, doctype="ToDo", name=task.name)
                self.assertEqual(response["docinfo"]["doctype"], "ToDo")
                self.assertEqual(response["docinfo"]["name"], task.name)

    def test_failed_audit_insert_rolls_back_access_and_modified(self):
        from frappe.core.doctype.version.version import Version
        name = self.saved["name"]
        before = frappe.db.get_value(dash.DOCTYPE, name, ["shares_json", "modified"], as_dict=True)
        with patch.object(Version, "insert", side_effect=RuntimeError("audit test failure")):
            self.assertRaisesRegex(RuntimeError, "audit test failure", sharing.set_access,
                                   name, self.viewer, "view", str(before.modified))
        after = frappe.db.get_value(dash.DOCTYPE, name, ["shares_json", "modified"], as_dict=True)
        self.assertEqual(after, before)
        self.assertEqual(sharing.list_revisions(name), [])
