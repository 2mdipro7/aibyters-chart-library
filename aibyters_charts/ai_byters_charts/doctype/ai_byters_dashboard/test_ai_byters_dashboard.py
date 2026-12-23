"""Bench integration tests on a disposable site; no DDL or global permission edits."""
import copy
import json
from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase
from aibyters_charts import api, dashboard_api as dash


def count_config(names):
    return {"version": 1, "title": "Private task count", "panels": [{
        "id": "count", "title": "Tasks", "kind": "metric", "source_doctype": "ToDo", "encodings": {"value": "measure_0"}, "width": 4, "height": 180,
        "query": {"mode": "aggregate", "filters": [{"field": "name", "operator": "in", "value": names}], "group_by": [], "measures": [{"field": "", "operation": "count", "label": "Tasks"}]}}]}


def metadata_config():
    result = count_config(["unused"])
    panel = result["panels"][0]
    panel["source_doctype"] = "DocType"
    panel["query"]["filters"] = [{"field": "name", "operator": "=", "value": "ToDo"}]
    panel["query"]["measures"] = [{"field": "max_attachments", "operation": "sum", "label": "Attachment limit"}]
    return result


class TestAIBytersDashboard(FrappeTestCase):
    def setUp(self):
        frappe.set_user("Administrator")
        self.addCleanup(lambda: frappe.set_user("Administrator"))

    def user(self, manager=False):
        email = "dashboard-" + frappe.generate_hash(length=12) + "@example.test"
        roles = [{"role": "Desk User"}]
        if manager:
            roles.append({"role": "System Manager"})
        return frappe.get_doc({"doctype": "User", "email": email, "first_name": "Dashboard Test", "user_type": "System User", "send_welcome_email": 0, "roles": roles}).insert().name

    def test_save_load_run_update_conflict_delete_and_strict_rest_validation(self):
        config = metadata_config()
        saved = dash.save_dashboard(json.dumps(config))
        self.assertEqual(dash.get_dashboard(saved["name"]), saved)
        self.assertIn(saved["name"], [row.name for row in dash.list_dashboards()])
        result = dash.run_dashboard(saved["name"])
        self.assertEqual(result["results"][0]["result"]["frame"]["rows"], [{"measure_0": frappe.db.get_value("DocType", "ToDo", "max_attachments") or 0}])
        self.assertNotIn("presentation", result["results"][0]["result"]["spec"])
        config["title"] = "Updated title"
        updated = dash.save_dashboard(config, saved["name"], saved["modified"])
        self.assertEqual(updated["config"]["title"], "Updated title")
        self.assertRaises(frappe.ValidationError, dash.save_dashboard, config, saved["name"], saved["modified"])
        self.assertRaises(frappe.ValidationError, dash.save_dashboard, config, saved["name"])
        self.assertRaises(frappe.ValidationError, dash.delete_dashboard, saved["name"], saved["modified"])
        invalid = copy.deepcopy(config)
        invalid["panels"][0]["query"]["sql"] = "select *"
        direct = frappe.get_doc({"doctype": dash.DOCTYPE, "title": "Untrusted", "config_json": json.dumps(invalid)})
        self.assertRaises(frappe.ValidationError, direct.insert)
        self.assertEqual(dash.delete_dashboard(saved["name"], updated["modified"]), {"deleted": True})

    def test_source_rows_are_permission_filtered_and_revoked_allocation_is_live(self):
        alice, bob = self.user(), self.user()
        marker = "Dashboard row scope " + frappe.generate_hash(length=12)
        first = frappe.get_doc({"doctype": "ToDo", "description": marker + " alice", "allocated_to": alice}).insert()
        second = frappe.get_doc({"doctype": "ToDo", "description": marker + " bob", "allocated_to": bob}).insert()
        names = [first.name, second.name]
        config = count_config(names)
        for user in (alice, bob):
            frappe.set_user(user)
            self.assertEqual(len(frappe.get_list("ToDo", filters={"name": ["in", names]}, fields=["name"])), 1)
            result = dash.preview_panel(config["panels"][0])
            self.assertEqual(result["row_count"], 1)
            self.assertEqual(result["frame"]["rows"], [{"measure_0": 1}])
        frappe.set_user(alice)
        saved = dash.save_dashboard(config)
        frappe.set_user("Administrator")
        first.allocated_to = bob
        first.save()
        frappe.set_user(alice)
        result = dash.run_dashboard(saved["name"])["results"][0]["result"]
        self.assertEqual(result["row_count"], 0)
        self.assertEqual(result["frame"]["rows"], [{"measure_0": 0}])

    def test_owner_isolation_in_api_document_list_and_owner_preservation(self):
        alice, bob = self.user(), self.user()
        frappe.set_user(alice)
        saved = dash.save_dashboard(count_config(["nonexistent-private-" + frappe.generate_hash(length=12)]))
        frappe.set_user(bob)
        self.assertNotIn(saved["name"], [row.name for row in dash.list_dashboards()])
        self.assertRaises(frappe.PermissionError, dash.get_dashboard, saved["name"])
        self.assertRaises(frappe.PermissionError, dash.run_dashboard, saved["name"])
        self.assertRaises(frappe.PermissionError, dash.save_dashboard, saved["config"], saved["name"], saved["modified"])
        self.assertRaises(frappe.PermissionError, dash.delete_dashboard, saved["name"], saved["modified"])
        foreign = frappe.get_doc(dash.DOCTYPE, saved["name"])
        self.assertRaises(frappe.PermissionError, foreign.check_permission, "read")
        # A REST body that forges owner must still fail against the persisted owner.
        foreign.owner = bob
        self.assertRaises(frappe.PermissionError, foreign.save)
        frappe.set_user("Administrator")
        doc = frappe.get_doc(dash.DOCTYPE, saved["name"])
        doc.owner = "Administrator"
        doc.save()
        self.assertEqual(doc.owner, alice)
        frappe.set_user("Guest")
        self.assertRaises(frappe.PermissionError, dash.list_dashboards)

    def test_source_permission_and_tier_are_rechecked_without_old_results(self):
        user = self.user(manager=True)
        frappe.set_user(user)
        config = metadata_config()
        saved = dash.save_dashboard(config)
        self.assertIn("result", dash.run_dashboard(saved["name"])["results"][0])
        frappe.set_user("Administrator")
        frappe.get_doc("User", user).remove_roles("System Manager")
        frappe.clear_cache(user=user)
        frappe.set_user(user)
        self.assertFalse(frappe.has_permission("DocType", "read"))
        failed = dash.run_dashboard(saved["name"])["results"][0]
        self.assertIn("error", failed)
        self.assertNotIn("result", failed)
        self.assertRaises(frappe.PermissionError, dash.save_dashboard, config, saved["name"], saved["modified"])

        frappe.set_user("Administrator")
        config = metadata_config()
        panel = config["panels"][0]
        panel["kind"] = "volcano"
        panel["query"]["group_by"] = [{"field": "name", "interval": "none"}]
        panel["encodings"] = {"id": "group_0", "effect": "measure_0", "significance": "measure_0"}
        with patch.object(api, "_plan", return_value=("premium", "test")):
            premium = dash.save_dashboard(config)
            self.assertIn("result", dash.run_dashboard(premium["name"])["results"][0])
        with patch.object(api, "_plan", return_value=("free", "missing")):
            failed = dash.run_dashboard(premium["name"])["results"][0]
            self.assertIn("error", failed)
            self.assertNotIn("result", failed)
            self.assertRaises(frappe.PermissionError, dash.save_dashboard, config, premium["name"], premium["modified"])

    def test_direct_document_stale_save_uses_standard_frappe_concurrency(self):
        saved = dash.save_dashboard(metadata_config())
        first = frappe.get_doc(dash.DOCTYPE, saved["name"])
        stale = frappe.get_doc(dash.DOCTYPE, saved["name"])
        config = json.loads(first.config_json)
        config["title"] = "Winner"
        first.config_json = json.dumps(config)
        first.save()
        self.assertRaises(frappe.TimestampMismatchError, stale.save)

    def test_preview_requires_system_user_before_source_access(self):
        website_user = frappe.get_doc({
            'doctype': 'User', 'email': 'dashboard-web-' + frappe.generate_hash(length=12) + '@example.test',
            'first_name': 'Website', 'user_type': 'Website User', 'send_welcome_email': 0,
        }).insert().name
        for user in ('Guest', website_user):
            frappe.set_user(user)
            with patch.object(dash, '_execute_panel') as execute:
                self.assertRaises(frappe.PermissionError, dash.preview_panel, {})
                execute.assert_not_called()
