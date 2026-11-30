"""Offline dashboard contract checks. Database permissions are tested in Bench."""
import copy
import datetime
import json
import unittest
from contextlib import nullcontext
from unittest.mock import patch

from test_validation import frappe, ValidationError
from aibyters_charts import api, dashboard_api as dash, dashboard_permissions

FIELDS = {
    "name": {"label": "ID", "fieldtype": "Data"},
    "amount": {"label": "Amount", "fieldtype": "Currency"},
    "group": {"label": "Group", "fieldtype": "Data"},
    "date": {"label": "Date", "fieldtype": "Datetime"},
}


def panel():
    return {"id": "p1", "title": "Totals", "kind": "line", "source_doctype": "Source", "encodings": {"x": "group_0", "y": ["measure_0", "measure_1", "measure_2"]}, "width": 6, "height": 240,
            "query": {"mode": "aggregate", "filters": [], "group_by": [{"field": "group", "interval": "none"}], "measures": [{"field": "amount", "operation": "sum", "label": "Sum"}, {"field": "", "operation": "count", "label": "Count"}, {"field": "amount", "operation": "avg", "label": "Average"}]}}


def config():
    return {"version": 1, "title": "Dashboard", "panels": [panel()]}


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.patches = [patch.object(api, "_fields", return_value=FIELDS), patch.object(api, "_plan", return_value=("premium", "test"))]
        for item in self.patches:
            item.start()
            self.addCleanup(item.stop)

    def execute(self, p, rows):
        if p["query"]["mode"] == "aggregate":
            # This suite checks the panel contract with a reference reducer.
            # Native permission/grouping behavior is covered by Bench tests.
            def reference(panel, filters, limit, output):
                result = dash._aggregate(rows, panel["query"], FIELDS)
                if len(result) > limit:
                    dash._fail("Aggregate output exceeds the chart row limit; refine filters or groups")
                return result, len(rows)
            with patch.object(dash.query_engine, "aggregate", side_effect=reference) as query:
                result = dash.preview_panel(json.dumps(p))
            self.assertEqual(query.call_count, 1)
            return result, {"engine": "database"}
        with patch.object(frappe, "get_list", return_value=rows, create=True) as query, \
             patch.object(dash.query_engine, "bounded_query", return_value=nullcontext()):
            result = dash.preview_panel(json.dumps(p))
        self.assertEqual(query.call_args.kwargs["order_by"], "name asc")
        self.assertNotIn("ignore_permissions", query.call_args.kwargs)
        return result, query.call_args.kwargs

    def test_defaults_json_strings_and_normalized_size(self):
        result = dash.validate_config(json.dumps(config()))
        self.assertEqual(result["theme"], "dark")
        self.assertEqual(result["panels"][0]["options"], dash.DEFAULT_OPTIONS)
        self.assertEqual(result["panels"][0]["presentation"], {})
        with self.assertRaises(ValidationError):
            dash.validate_config(json.dumps(config()) + " " * 65536)
        value = config()
        value["panels"][0]["query"]["filters"] = [{"field": "name", "operator": "=", "value": ""}]
        size = len(json.dumps(value).encode())
        value["panels"][0]["query"]["filters"][0]["value"] = "x" * (65500 - size)
        self.assertLess(len(json.dumps(value).encode()), 65536)
        # Defaults are also counted; accepted input cannot persist oversized output.
        with self.assertRaises(ValidationError):
            dash.validate_config(value)

    def test_strict_unknown_keys_at_every_level(self):
        paths = [(), ("panels", 0), ("panels", 0, "query"), ("panels", 0, "query", "group_by", 0), ("panels", 0, "query", "measures", 0)]
        for path in paths:
            value = config()
            target = value
            for key in path:
                target = target[key]
            target["unexpected"] = "no"
            with self.subTest(path=path), self.assertRaises(ValidationError):
                dash.validate_config(value)
        for key in ("options", "presentation", "encodings"):
            value = config()
            value["panels"][0].setdefault(key, {})["html"] = "bad"
            with self.subTest(key=key), self.assertRaises(ValidationError):
                dash.validate_config(value)

    def test_bounds_boolean_and_wrong_types(self):
        for key, value in (("version", True), ("title", ""), ("title", "t" * 141), ("theme", []), ("panels", []), ("panels", [panel()] * 13)):
            item = config()
            item[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(ValidationError):
                dash.validate_config(item)
        for key, value in (("id", "unsafe!"), ("width", True), ("width", 5), ("height", 179), ("height", 601), ("title", "t" * 141)):
            item = panel()
            item[key] = value
            with self.subTest(key=key), self.assertRaises(ValidationError):
                dash.preview_panel(item)
        for key, value in (("decimals", True), ("decimals", 7), ("legend", 1), ("color", "red"), ("prefix", "x" * 13)):
            item = panel()
            item["options"] = {key: value}
            with self.subTest(key=key), self.assertRaises(ValidationError):
                dash.preview_panel(item)

    def test_grouped_sum_count_avg_and_nulls_exact(self):
        result, query = self.execute(panel(), [{"group": "b", "amount": 4}, {"group": "a", "amount": 0.1}, {"group": "a", "amount": 0.2}, {"group": "a", "amount": None}, {"group": None, "amount": None}])
        self.assertEqual(query["engine"], "database")
        self.assertEqual(result["row_count"], 5)
        self.assertNotIn("presentation", result["spec"])
        self.assertEqual(result["frame"]["rows"], [
            {"group_0": None, "measure_0": 0.0, "measure_1": 1, "measure_2": None},
            {"group_0": "a", "measure_0": 0.3, "measure_1": 3, "measure_2": 0.15},
            {"group_0": "b", "measure_0": 4.0, "measure_1": 1, "measure_2": 4.0}])
        self.assertEqual(result["frame"]["fields"][1], {"key": "measure_0", "label": "Sum", "type": "number"})

    def test_global_empty_aggregates_and_min_max(self):
        p = panel()
        p["kind"] = "table"
        p["encodings"] = {"columns": ["measure_0", "measure_1", "measure_2", "measure_3"]}
        p["query"]["group_by"] = []
        p["query"]["measures"] = [{"field": "" if op == "count" else "amount", "operation": op, "label": op} for op in ("count", "sum", "min", "max")]
        result, _ = self.execute(p, [])
        self.assertEqual(result["frame"]["rows"], [{"measure_0": 0, "measure_1": 0.0, "measure_2": None, "measure_3": None}])
        result, _ = self.execute(p, [{"amount": None}, {"amount": -2}, {"amount": 4}])
        self.assertEqual(result["frame"]["rows"][0], {"measure_0": 3, "measure_1": 2.0, "measure_2": -2.0, "measure_3": 4.0})

    def test_date_buckets_chronological_and_null_distinct(self):
        for interval, expected in (("day", ["2024-12-30", "2025-01-01", "2025-01-02"]), ("month", ["2024-12-01", "2025-01-01"]), ("year", ["2024-01-01", "2025-01-01"])):
            p = panel()
            p["query"]["group_by"] = [{"field": "date", "interval": interval}]
            result, _ = self.execute(p, [{"date": datetime.datetime(2025, 1, 2, 12), "amount": 1}, {"date": None, "amount": 1}, {"date": "2024-12-30 04:00:00", "amount": 2}, {"date": "2025-01-01", "amount": 3}])
            self.assertEqual([r["group_0"] for r in result["frame"]["rows"]], [None] + expected)
            self.assertEqual(sum(r["measure_0"] for r in result["frame"]["rows"]), 7)

    def test_complete_database_summary_can_cover_more_than_5000(self):
        result, _ = self.execute(panel(), [{"group": "a", "amount": 1}] * 5001)
        self.assertEqual(result["frame"]["rows"][0]["measure_0"], 5001)
        self.assertTrue(result["metadata"]["complete"])
        self.assertEqual(result["metadata"]["query_engine"], "database")

    def test_aggregate_rows_and_response_fail_instead_of_truncating(self):
        p = panel()
        p["kind"] = "column"
        with self.assertRaisesRegex(ValidationError, "chart row limit"):
            self.execute(p, [{"group": str(i), "amount": 1} for i in range(25)])
        with self.assertRaisesRegex(ValidationError, "64 KiB"):
            self.execute(panel(), [{"group": str(i) + "x" * 5000, "amount": 1} for i in range(20)])

    def test_records_truncation_and_one_row_rules(self):
        p = panel()
        p["query"] = {"mode": "records", "filters": [], "group_by": [], "measures": []}
        p["kind"] = "table"
        p["encodings"] = {"columns": ["name"]}
        result, query = self.execute(p, [{"name": "x" * 1000}] * 1001)
        self.assertEqual(result["row_count"], 1001)
        self.assertLess(len(result["frame"]["rows"]), 1000)
        self.assertEqual(len(result["warnings"]), 2)
        self.assertLessEqual(dash._size(result), 65536)
        self.assertEqual(query["limit_page_length"], 1001)
        p["kind"], p["encodings"] = "metric", {"value": "amount"}
        for rows in ([], [{"amount": 1}, {"amount": 2}]):
            with self.assertRaisesRegex(ValidationError, "exactly one"):
                self.execute(p, rows)

    def test_readable_fields_numeric_encodings_filters_and_query_constraints(self):
        mutations = [lambda p: p["query"]["measures"][0].update(field="name"), lambda p: p["query"]["measures"][1].update(field="amount"), lambda p: p["query"]["group_by"][0].update(interval="month"), lambda p: p["encodings"].update(y="group_0"), lambda p: p["query"].update(filters=[{"field": "amount", "operator": "=", "value": True}]), lambda p: p["query"].update(filters=[{"field": "hidden", "operator": "=", "value": 1}]), lambda p: p["query"].update(filters=[{"field": "name", "operator": "=", "value": "a"}] * 21), lambda p: p["query"].update(mode="records")]
        for mutate in mutations:
            p = panel()
            mutate(p)
            with self.assertRaises(ValidationError):
                dash.preview_panel(p)

    def test_presentation_no_code_and_finite_values(self):
        p = panel()
        p["kind"], p["encodings"] = "control", {"time": "group_0", "value": "measure_0"}
        for presentation in ({}, {"mean": 2, "lcl": 3, "ucl": 4}, {"mean": float("nan"), "lcl": 0, "ucl": 2}, {"mean": 10**400, "lcl": 0, "ucl": 2}, {"mean": True, "lcl": 0, "ucl": 2}):
            p["presentation"] = presentation
            with self.assertRaises(ValidationError):
                dash.preview_panel(p)
        p["presentation"] = {"mean": 2, "lcl": 0, "ucl": 4}
        result, _ = self.execute(p, [{"group": "a", "amount": 2}])
        self.assertEqual(result["spec"]["presentation"], p["presentation"])

    def test_owner_query_and_role_hook(self):
        import types
        doc = types.SimpleNamespace(owner="alice", is_new=lambda: False)
        self.assertIs(dashboard_permissions.has_permission(doc, "read", "bob"), False)
        self.assertIs(dashboard_permissions.has_permission(doc, "read", "alice"), True)
        self.assertIn("`tabAI Byters Dashboard`.`owner`", dashboard_permissions.permission_query("bob"))
        with patch.object(frappe, "get_roles", return_value=["System Manager"]):
            self.assertIs(dashboard_permissions.has_permission(doc, "read", "bob"), True)

    def test_source_discovery_skips_unreadable_sources_without_error_dialogs(self):
        import types
        rows = [types.SimpleNamespace(name=name) for name in ('Readable', 'Denied', 'Virtual')]
        meta = lambda name: types.SimpleNamespace(issingle=0, istable=0, is_virtual=name == 'Virtual')
        with patch.object(frappe, 'get_all', return_value=rows, create=True), patch.object(frappe, 'get_meta', side_effect=meta, create=True), patch.object(frappe, 'has_permission', side_effect=lambda name, permission: name != 'Denied', create=True), patch.object(frappe, 'throw') as error:
            self.assertEqual(api.list_sources(), [{'name': 'Readable', 'label': 'Readable'}])
            error.assert_not_called()

    def test_conflicts_require_exact_current_timestamp(self):
        import types
        doc = types.SimpleNamespace(modified="2026-01-01 00:00:00")
        for modified in (None, "old", 5):
            with self.assertRaisesRegex(ValidationError, "reload"):
                dash._conflict(doc, modified)
        dash._conflict(doc, str(doc.modified))

    def test_run_isolates_failures_and_hides_database_details(self):
        import types
        cfg = config()
        cfg["panels"].append({**copy.deepcopy(panel()), "id": "p2"})
        doc = types.SimpleNamespace(name="saved", modified="now", config_json=json.dumps(cfg), owner="alice", check_permission=lambda p: None)
        for error, phrase in ((RuntimeError("SELECT password FROM private"), "could not be loaded"), (dash.DashboardValidationError("More than 5000 source rows match; refine filters before aggregating"), "5000")):
            with patch.object(frappe, "get_doc", return_value=doc, create=True), patch.object(dash, "_execute_panel", side_effect=[error, {"frame": {"rows": []}}]):
                result = dash.run_dashboard("saved")
            self.assertIn(phrase, result["results"][0]["error"])
            self.assertNotIn("result", result["results"][0])
            self.assertNotIn("SELECT", json.dumps(result))
            self.assertIn("result", result["results"][1])


if __name__ == "__main__":
    unittest.main()
