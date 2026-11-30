"""Shared field allowlist privacy, including metadata without v16 mask support."""
import types
import unittest
from unittest.mock import patch

from test_validation import frappe, ValidationError
from aibyters_charts import api, dashboard_api as dash


def field(name, **properties):
    return types.SimpleNamespace(fieldname=name, label=name, fieldtype="Currency", permlevel=0, **properties)


class FieldPrivacyTests(unittest.TestCase):
    def setUp(self):
        self.meta = types.SimpleNamespace(issingle=0, istable=0, is_virtual=0,
                                         fields=[field("public"), field("secret", mask=1)])
        for item in (patch.object(frappe, "get_meta", return_value=self.meta, create=True),
                     patch.object(frappe, "has_permission", return_value=True, create=True),
                     patch.object(api, "_plan", return_value=("free", "test"))):
            item.start()
            self.addCleanup(item.stop)

    def test_discovery_excludes_mask_hidden_virtual_and_higher_permlevel(self):
        restricted = field("higher")
        restricted.permlevel = 1
        self.meta.fields += [field("hidden", hidden=1), field("virtual", is_virtual=1), restricted]
        self.assertEqual(set(api._fields("Source")), {"name", "public"})
        self.assertEqual({item["fieldname"] for item in api.get_fields("Source")}, {"name", "public"})

    def test_v15_metadata_without_mask_flag_remains_usable(self):
        self.meta.fields = [field("ordinary")]
        self.assertIn("ordinary", api._fields("Source"))

    def test_mask_exclusion_does_not_depend_on_native_unmask_permission(self):
        with patch.object(frappe, "session", types.SimpleNamespace(user="Administrator")):
            self.assertNotIn("secret", api._fields("Source"))

    def test_preview_binding_and_filter_are_rejected_before_source_query(self):
        with patch.object(frappe, "get_list", create=True) as query:
            self.assertRaises(ValidationError, api.preview_chart, "metric", "Source", ["secret"], [], {"value": "secret"})
            self.assertRaises(ValidationError, api.preview_chart, "metric", "Source", ["public"],
                              [{"field": "secret", "operator": ">", "value": 0}], {"value": "public"})
            query.assert_not_called()

    def test_masked_group_measure_and_filter_cannot_reach_dashboard_execution(self):
        base = {"id": "total", "title": "Total", "kind": "metric", "source_doctype": "Source",
                "encodings": {"value": "measure_0"}, "width": 4, "height": 180,
                "query": {"mode": "aggregate", "group_by": [], "filters": [],
                          "measures": [{"field": "public", "operation": "sum", "label": "Total"}]}}
        import copy
        cases = []
        measure = copy.deepcopy(base)
        measure["query"]["measures"][0]["field"] = "secret"
        cases.append(measure)
        group = copy.deepcopy(base)
        group["kind"], group["encodings"] = "table", {"columns": ["group_0", "measure_0"]}
        group["query"]["group_by"] = [{"field": "secret", "interval": "none"}]
        cases.append(group)
        filtered = copy.deepcopy(base)
        filtered["query"]["filters"] = [{"field": "secret", "operator": ">", "value": 0}]
        cases.append(filtered)
        with patch.object(frappe, "get_list", create=True) as query:
            for panel in cases:
                with self.subTest(query=panel["query"]), self.assertRaises(ValidationError):
                    dash.preview_panel(panel)
            query.assert_not_called()


if __name__ == "__main__":
    unittest.main()
