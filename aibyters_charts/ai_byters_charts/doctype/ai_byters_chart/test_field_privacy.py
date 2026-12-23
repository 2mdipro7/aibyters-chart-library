"""Transactional field-privacy tests on the isolated site; no schema changes."""
import copy
import json

import frappe
from frappe.tests.utils import FrappeTestCase

from aibyters_charts import api, dashboard_api as dash


class TestChartFieldPrivacy(FrappeTestCase):
    def setUp(self):
        frappe.set_user("Administrator")
        if not frappe.get_meta("DocField").has_field("mask"):
            self.skipTest("This framework has no native DocField masking flag")
        frappe.db.savepoint("chart_field_privacy_method")
        self.addCleanup(self.restore)
        self.actor = frappe.get_doc({"doctype": "User",
                                    "email": "field-privacy-" + frappe.generate_hash(length=12) + "@example.test",
                                    "first_name": "Field privacy fixture", "simultaneous_sessions": 3,
                                    "user_type": "System User", "send_welcome_email": 0,
                                    "roles": [{"role": "System Manager"}]}).insert().name
        self.filters = [{"field": "name", "operator": "=", "value": self.actor}]
        frappe.set_user(self.actor)

    def restore(self):
        frappe.set_user("Administrator")
        frappe.db.rollback(save_point="chart_field_privacy_method")
        self.clear_metadata()

    def clear_metadata(self):
        frappe.clear_cache(doctype="User")
        frappe.cache.delete_keys("masked_fields::User::*")

    def property(self, fieldname, name, value):
        row = frappe.db.get_value("DocField", {"parent": "User", "fieldname": fieldname}, "name")
        self.assertTrue(row)
        # Existing metadata-row DML is transactional; no Property Setter saves,
        # schema synchronization, global role changes or MariaDB DDL commits.
        frappe.db.set_value("DocField", row, name, value)
        self.clear_metadata()

    def panel(self):
        return {"id": "private", "title": "User test total", "kind": "metric", "source_doctype": "User",
                "encodings": {"value": "measure_0"}, "width": 4, "height": 180,
                "query": {"mode": "aggregate", "group_by": [], "filters": copy.deepcopy(self.filters),
                          "measures": [{"field": "simultaneous_sessions", "operation": "sum", "label": "Total"}]}}

    def test_masked_fields_are_absent_and_preview_denied_even_to_native_unmask_users(self):
        self.assertIn("simultaneous_sessions", api._fields("User"))
        self.property("simultaneous_sessions", "mask", 1)
        self.property("first_name", "mask", 1)
        for user in (self.actor, "Administrator"):
            frappe.set_user(user)
            names = {item["fieldname"] for item in api.get_fields("User")}
            self.assertNotIn("simultaneous_sessions", names)
            self.assertNotIn("first_name", names)
            self.assertRaises(frappe.ValidationError, api.preview_chart, "metric", "User",
                              ["simultaneous_sessions"], self.filters, {"value": "simultaneous_sessions"})
            self.assertRaises(frappe.ValidationError, api.preview_chart, "table", "User",
                              ["first_name"], self.filters, {"columns": ["first_name"]})
        # Administrator is exempt from native masking; the chart policy remains
        # intentionally conservative because aliases and predicates can infer it.
        self.assertEqual(frappe.get_meta("User").get_masked_fields(), [])

    def test_masked_filter_group_and_measure_cannot_infer_private_values(self):
        self.property("simultaneous_sessions", "mask", 1)
        self.property("first_name", "mask", 1)
        masked_filter = {"field": "simultaneous_sessions", "operator": ">", "value": 2}
        self.assertRaises(frappe.ValidationError, api.preview_chart, "table", "User", ["name"],
                          self.filters + [masked_filter], {"columns": ["name"]})
        measure = self.panel()
        self.assertRaises(frappe.ValidationError, dash.preview_panel, measure)
        group = self.panel()
        group["kind"], group["encodings"] = "table", {"columns": ["group_0", "measure_0"]}
        group["query"]["group_by"] = [{"field": "first_name", "interval": "none"}]
        group["query"]["measures"] = [{"field": "", "operation": "count", "label": "Count"}]
        self.assertRaises(frappe.ValidationError, dash.preview_panel, group)
        filtered = self.panel()
        filtered["query"]["filters"].append(masked_filter)
        filtered["query"]["measures"] = [{"field": "", "operation": "count", "label": "Count"}]
        self.assertRaises(frappe.ValidationError, dash.preview_panel, filtered)

    def test_live_privilege_changes_block_existing_saved_charts_and_dashboards(self):
        chart = api.save_chart("Field privacy chart", "metric", "User", ["simultaneous_sessions"],
                               self.filters, {"value": "simultaneous_sessions"})
        dashboard = dash.save_dashboard({"version": 1, "title": "Field privacy dashboard", "panels": [self.panel()]})
        self.assertEqual(api.run_chart(chart["name"])["frame"]["rows"], [{"simultaneous_sessions": 3}])
        self.assertIn("result", dash.run_dashboard(dashboard["name"])["results"][0])
        for restriction in ("mask", "hidden", "permlevel", "is_virtual"):
            with self.subTest(restriction=restriction):
                self.property("simultaneous_sessions", restriction, 1)
                self.assertNotIn("simultaneous_sessions", api._fields("User"))
                self.assertRaises(frappe.ValidationError, api.run_chart, chart["name"])
                output = dash.run_dashboard(dashboard["name"])["results"][0]
                self.assertIn("error", output)
                self.assertNotIn("result", output)
                self.property("simultaneous_sessions", restriction, 0)
                self.assertIn("simultaneous_sessions", api._fields("User"))
