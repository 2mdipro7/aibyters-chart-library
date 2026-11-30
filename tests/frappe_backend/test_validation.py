"""Fast contract tests; real database behavior is tested on the Frappe test site."""
import sys
import types
import unittest
from unittest.mock import patch

frappe = types.ModuleType("frappe")
class ValidationError(Exception): pass
class PermissionError(Exception): pass
frappe.ValidationError = ValidationError
frappe.PermissionError = PermissionError
frappe._ = lambda s: s
frappe.whitelist = lambda *args, **kwargs: (lambda fn: fn)
def throw(message, cls): raise cls(message)
frappe.throw = throw
frappe.session = types.SimpleNamespace(user="alice")
frappe.db = types.SimpleNamespace(get_value=lambda *args: "System User", escape=lambda s: "'" + s + "'")
frappe.get_roles = lambda user: []
sys.modules.setdefault("frappe", frappe)
from aibyters_charts import api, permissions

ENTRY = {"kind": "metric", "rows": "one", "encodings": {"value": {"type": "measure"}}}
FIELDS = {"name": {"fieldname": "name", "fieldtype": "Data", "label": "ID"}, "amount": {"fieldname": "amount", "fieldtype": "Currency", "label": "Amount"}}

class PermissionTests(unittest.TestCase):
    def test_non_owner_denied_manager_allowed_and_query_restricted(self):
        doc = types.SimpleNamespace(owner="alice", is_new=lambda: False)
        self.assertIs(permissions.has_permission(doc, ptype="read", user="bob"), False)
        self.assertIs(permissions.has_permission(doc, ptype="write", user="alice"), True)
        self.assertIn("'bob'", permissions.permission_query("bob"))
        with patch.object(frappe, "get_roles", return_value=["System Manager"]):
            self.assertIs(permissions.has_permission(doc, ptype="write", user="bob"), True)
            self.assertEqual(permissions.permission_query("bob"), "")

    def test_website_user_and_guest_denied(self):
        doc = types.SimpleNamespace(owner="bob", is_new=lambda: False)
        self.assertIs(permissions.has_permission(doc, ptype="read", user="Guest"), False)
        with patch.object(frappe.db, "get_value", return_value="Website User"):
            self.assertIs(permissions.has_permission(doc, ptype="read", user="bob"), False)
            self.assertEqual(permissions.permission_query("bob"), "1=0")

class ValidationTests(unittest.TestCase):
    def test_expanded_free_catalog_and_retained_premium_gate(self):
        with patch.object(api, "_plan", return_value=("free", "missing")):
            catalog = api.get_catalog()
            self.assertEqual(len(catalog["free_kinds"]), 28)
            self.assertEqual(sum(item["available"] for item in catalog["kinds"]), 28)
            self.assertEqual(sum(item["tier"] == "premium" for item in catalog["kinds"]), 41)
            for kind in ("gauge", "heatmap", "histogram", "risk_matrix", "waterfall", "box_plot", "violin", "control"):
                self.assertEqual(api._entry(kind)["kind"], kind)
            for kind in ("volcano", "choropleth"):
                with self.assertRaises(PermissionError):
                    api._entry(kind)

    def validate(self, fields, filters, encodings):
        with patch.object(api, "_entry", return_value=ENTRY), patch.object(api, "_fields", return_value=FIELDS):
            return api._validate("metric", "Test", fields, filters, encodings)

    def test_selected_numeric_encoding_and_checked_filter(self):
        result = self.validate(["amount"], [{"field": "amount", "operator": ">", "value": 10}], {"value": "amount"})
        self.assertEqual(result[-1], [["amount", ">", 10]])

    def test_reject_unknown_field_and_operator_and_measure_type(self):
        with self.assertRaises(ValidationError): self.validate(["name"], [], {"value": "name"})
        with self.assertRaises(ValidationError): self.validate(["amount"], [], {"value": "missing"})
        with self.assertRaises(ValidationError): self.validate(["amount"], [{"field": "amount", "operator": "= 1 OR", "value": 1}], {"value": "amount"})
        with self.assertRaises(ValidationError): self.validate(["amount"], [{"field": "amount", "operator": "=", "value": "1"}], {"value": "amount"})
        with self.assertRaises(ValidationError): self.validate(["amount"], [], {"value": "amount", "extra": "amount"})

class ExecutionTests(unittest.TestCase):
    def test_results_are_bounded_warned_and_ordered(self):
        entry = {"kind": "table", "rows": "many", "encodings": {"columns": {"type": "any", "many": True}}}
        validated = (entry, FIELDS, ["name"], [], {"columns": ["name"]}, [])
        rows = [{"name": "x" * 1000} for _ in range(100)]
        with patch.object(api, "_validate", return_value=validated), patch.object(api, "_plan", return_value=("free", "missing")), patch.object(frappe, "get_list", return_value=rows, create=True) as query:
            result = api._execute("table", "Test", ["name"], [], {"columns": ["name"]}, "Test")
        import json
        self.assertLessEqual(len(json.dumps(result, ensure_ascii=False).encode()), api.MAX_BYTES)
        self.assertLess(len(result["frame"]["rows"]), len(rows))
        self.assertIn("64 KiB", result["warnings"][0])
        self.assertEqual(query.call_args.kwargs["order_by"], "name asc")

    def test_metric_rejects_multiple_records(self):
        validated = (ENTRY, FIELDS, ["amount"], [], {"value": "amount"}, [])
        with patch.object(api, "_validate", return_value=validated), patch.object(frappe, "get_list", return_value=[{"amount": 1}, {"amount": 2}], create=True):
            with self.assertRaises(ValidationError):
                api._execute("metric", "Test", ["amount"], [], {"value": "amount"}, "Test")

if __name__ == "__main__": unittest.main()
