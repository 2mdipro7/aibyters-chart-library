"""Run on a disposable Frappe test site with `bench run-tests --app aibyters_charts`."""
import json
import frappe
from frappe.tests.utils import FrappeTestCase
from aibyters_charts import api


class TestAIBytersChart(FrappeTestCase):
    def tearDown(self):
        frappe.set_user("Administrator")

    def test_new_free_charts_execute_and_save_without_premium(self):
        from unittest.mock import patch
        frappe.set_user("Administrator")
        # Use an existing numeric metadata field, avoiding schema-changing fixtures
        # whose DDL commits can escape the test transaction on MariaDB.
        source, measure = "DocType", "max_attachments"
        filters = [{"field": "name", "operator": "=", "value": "ToDo"}]
        expected = frappe.db.get_value(source, "ToDo", measure)
        with patch.object(api, "_plan", return_value=("free", "missing")):
            catalog = api.get_catalog()
            self.assertEqual(sum(row["available"] for row in catalog["kinds"]), 28)
            gauge = api.preview_chart("gauge", source, [measure], filters, {"value": measure})
            self.assertEqual(gauge["frame"]["rows"], [{measure: expected}])
            saved = api.save_chart("Attachment limits", "histogram", source, [measure], filters, {"value": measure})
            result = api.run_chart(saved["name"])
            self.assertEqual(result["spec"]["kind"], "histogram")
            self.assertEqual(result["frame"]["rows"], [{measure: expected}])
            for kind in ("violin", "box_plot"):
                distribution = api.preview_chart(kind, source, ["name", measure], filters, {"group": "name", "value": measure})
                self.assertEqual(distribution["frame"]["rows"], [{"name": "ToDo", measure: expected}])
            self.assertRaises(frappe.PermissionError, api.save_chart, "Premium blocked", "volcano", source, [measure], filters, {"x": measure, "y": measure})

    def test_signed_premium_entitlement_and_revocation(self):
        import base64
        import time
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
        encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode()
        frappe.set_user("Administrator")
        key = Ed25519PrivateKey.generate()
        payload = json.dumps({"site": frappe.local.site, "plan": "premium", "expires_at": time.time() + 300}).encode()
        previous = {k: frappe.conf.get(k) for k in ("aibyters_license_public_key", "aibyters_license_token")}
        try:
            frappe.conf.aibyters_license_public_key = encode(key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw))
            frappe.conf.aibyters_license_token = encode(payload) + "." + encode(key.sign(payload))
            self.assertEqual(api.get_catalog()["plan"], "premium")
            self.assertTrue(all(c["available"] for c in api.get_catalog()["kinds"]))
            self.assertEqual(api._entry("volcano")["kind"], "volcano")
            frappe.conf.aibyters_license_token = None
            self.assertEqual(api.get_catalog()["plan"], "free")
            self.assertRaises(frappe.PermissionError, api._entry, "volcano")
        finally:
            frappe.conf.update(previous)

    def test_guest_is_denied_and_free_catalog_is_server_selected(self):
        frappe.set_user("Guest")
        self.assertRaises(frappe.PermissionError, api.get_catalog)
        frappe.set_user("Administrator")
        with self.assertRaises(frappe.PermissionError):
            api.preview_chart("volcano", "User", ["name"], [], {"x": "name", "y": "name"})

    def test_document_validation_rejects_invalid_direct_rest_style_save(self):
        frappe.set_user("Administrator")
        doc = frappe.get_doc({"doctype": "AI Byters Chart", "title": "Invalid", "chart_kind": "metric", "source_doctype": "User", "fields_json": json.dumps(["name"]), "filters_json": "[]", "encodings_json": json.dumps({"value": "name"})})
        self.assertRaises(frappe.ValidationError, doc.insert)

    def test_preview_respects_field_and_filter_validation(self):
        frappe.set_user("Administrator")
        self.assertRaises(frappe.ValidationError, api.preview_chart, "table", "User", ["password"], [], {"columns": ["password"]})
        self.assertRaises(frappe.ValidationError, api.preview_chart, "table", "User", ["name"], [{"field": "name", "operator": "=", "value": "Guest", "extra": 1}], {"columns": ["name"]})

    def test_owner_isolation_and_website_user(self):
        frappe.set_user("Administrator")
        suffix = frappe.generate_hash(length=8)
        role = "Charts Test " + suffix
        frappe.get_doc({"doctype": "Role", "role_name": role}).insert()
        users = []
        for index, user_type in enumerate(("System User", "System User", "Website User")):
            email = "chart-" + suffix + "-" + str(index) + "@example.test"
            user = frappe.get_doc({"doctype": "User", "email": email, "first_name": "Chart Test", "user_type": user_type, "send_welcome_email": 0, "roles": ([{"role": role}] if user_type == "System User" else [])}).insert()
            users.append(user.name)
        self.addCleanup(lambda: frappe.set_user("Administrator"))
        frappe.set_user(users[0])
        saved = api.save_chart("Private", "table", "ToDo", ["name"], [], {"columns": ["name"]})
        self.assertIn(saved["name"], [row["name"] for row in api.list_charts()])
        frappe.set_user(users[1])
        self.assertNotIn(saved["name"], [row["name"] for row in api.list_charts()])
        self.assertRaises(frappe.PermissionError, api.run_chart, saved["name"])
        self.assertRaises(frappe.PermissionError, api.save_chart, "Private", "table", "ToDo", ["name"], [], {"columns": ["name"]}, saved["name"])
        frappe.set_user(users[2])
        self.assertRaises(frappe.PermissionError, api.get_catalog)
