"""Focused native Flow tests; no daemon, provider, or export worker calls."""
from unittest import skipUnless
from unittest.mock import patch

import frappe
from pydantic import ValidationError as PydanticValidationError
from frappe.tests.utils import FrappeTestCase

try:
    from frappe.flow.lib.agent import _ensure_tool
    from frappe.flow.lib.resolver import resolve_tool
    from frappe.flow.lib.tool import ToolContext
    from aibyters_charts import flow_tools as bridge
    FLOW_AVAILABLE = True
except ImportError:
    FLOW_AVAILABLE = False

from aibyters_charts import agent_api, api, dashboard_api as dash, export_api, export_jobs, metric_api
from aibyters_charts.ai_byters_charts.doctype.ai_byters_dashboard.test_ai_byters_dashboard import count_config

EXPECTED = {"chart_capabilities", "chart_sources", "chart_fields", "chart_workflow_draft",
            "chart_validate_draft", "chart_preview_panel", "chart_list_dashboards",
            "chart_get_dashboard", "chart_run_panel", "chart_export_status",
            "chart_request_export", "chart_get_export"}


@skipUnless(FLOW_AVAILABLE, "native Frappe Flow is unavailable")
class TestFlowAdapter(FrappeTestCase):
    def setUp(self):
        frappe.set_user("Administrator")
        self.addCleanup(lambda: frappe.set_user("Administrator"))
        self.user = self.make_user()
        self.other = self.make_user()
        self.session = self.make_session(self.user)
        self.foreign_session = self.make_session(self.other)
        self.ctx = ToolContext(session_id=self.session.name, agent="test-agent", user=self.user)

    def make_user(self):
        return frappe.get_doc({"doctype": "User", "email": "flow-" + frappe.generate_hash(length=12) + "@example.test", "first_name": "Flow Test", "user_type": "System User", "send_welcome_email": 0, "roles": [{"role": "Desk User"}]}).insert().name

    def make_session(self, owner):
        doc = frappe.get_doc({"doctype": "Flow Session", "agent": "test-agent", "owner": owner})
        doc.db_insert()
        frappe.db.set_value("Flow Session", doc.name, "owner", owner, update_modified=False)
        return doc

    def test_registration_resolution_and_schema(self):
        paths = {path for path in frappe.get_hooks("flow_tools") if path.startswith("aibyters_charts.flow_tools.")}
        self.assertEqual(paths, {"aibyters_charts.flow_tools." + name for name in EXPECTED})
        self.assertEqual(len(paths), 12)
        for path in paths:
            obj = frappe.get_attr(path)
            name = _ensure_tool(obj)
            doc = frappe.get_doc("Flow Tool", name)
            self.assertEqual(doc.import_path, path)
            self.assertTrue(doc.is_system_generated)
            resolved = resolve_tool(doc)
            self.assertNotIn("ctx", resolved.parameters["properties"])
            if obj is bridge.chart_request_export:
                self.assertTrue(resolved.requires_confirmation)
            if obj in (bridge.chart_sources, bridge.chart_fields, bridge.chart_list_dashboards):
                self.assertEqual(resolved.parameters["properties"]["search"]["type"], "string")
                self.assertEqual(resolved.parameters["properties"]["offset"]["type"], "integer")
                self.assertEqual(resolved.parameters["properties"]["limit"]["type"], "integer")

    def test_positive_reads_and_draft(self):
        todo = frappe.get_doc({"doctype": "ToDo", "description": "Flow fixture", "allocated_to": self.user}).insert()
        frappe.set_user(self.user)
        tracked = ("AI Byters Chart", "AI Byters Dashboard", "AI Byters Export Job")
        before = {doctype: frappe.db.count(doctype) for doctype in tracked}
        caps = bridge.chart_capabilities(ctx=self.ctx)
        self.assertEqual(caps, agent_api.capabilities())
        self.assertEqual(caps["contract_version"], 1)
        fields = bridge.chart_fields(doctype="ToDo", search="status", ctx=self.ctx)
        self.assertEqual(fields["items"], [field for field in api.get_fields("ToDo") if "status" in field["fieldname"].casefold() or "status" in field["label"].casefold()])
        self.assertTrue(any(field["fieldname"] == "status" for field in fields["items"]))
        self.assertEqual(bridge.chart_export_status(ctx=self.ctx), export_api.get_status())
        workflow = bridge.chart_workflow_draft(workflow="tasks", ctx=self.ctx)
        self.assertEqual(workflow, metric_api.prepare_workflow("tasks"))
        config = count_config([todo.name])
        self.assertEqual(bridge.chart_validate_draft(config=config, ctx=self.ctx), agent_api.validate_template(config))
        result = bridge.chart_preview_panel(panel=config["panels"][0], ctx=self.ctx)
        self.assertEqual(result["frame"]["rows"], [{"measure_0": 1}])
        self.assertEqual(before, {doctype: frappe.db.count(doctype) for doctype in tracked})
        saved = dash.save_dashboard(config)
        self.assertIn(saved["name"], [row.name for row in bridge.chart_list_dashboards(ctx=self.ctx)["items"]])
        self.assertEqual(bridge.chart_get_dashboard(name=saved["name"], ctx=self.ctx)["modified"], saved["modified"])
        self.assertRaises(frappe.PermissionError, bridge.chart_fields, doctype="DocType", ctx=self.ctx)


    def test_metadata_paging_search_bounds_and_dashboard_privacy(self):
        frappe.set_user(self.user)
        sources = sorted(api.list_sources(), key=lambda row: (row["name"].casefold(), row["name"]))
        first = bridge.chart_sources(limit=1, ctx=self.ctx)
        self.assertEqual(first["items"], sources[:1])
        if len(sources) > 1:
            self.assertEqual(first["next_offset"], 1)
            self.assertEqual(bridge.chart_sources(offset=1, limit=1, ctx=self.ctx)["items"], sources[1:2])
        self.assertTrue(any(item["name"] == "ToDo" for item in bridge.chart_sources(search="todo", ctx=self.ctx)["items"]))
        expected = sorted(api.get_fields("ToDo"), key=lambda row: (row["fieldname"].casefold(), row["fieldname"]))
        page = bridge.chart_fields(doctype="ToDo", limit=2, ctx=self.ctx)
        self.assertEqual(page["items"], expected[:2])
        self.assertEqual(page["next_offset"], 2)
        self.assertEqual(bridge.chart_fields(doctype="ToDo", offset=2, limit=2, ctx=self.ctx)["items"], expected[2:4])
        for kwargs in ({"offset": -1}, {"offset": 100001}, {"limit": 0}, {"limit": 101}, {"search": "x" * 101}):
            with self.subTest(kwargs=kwargs), self.assertRaises(frappe.ValidationError):
                bridge.chart_sources(ctx=self.ctx, **kwargs)
        with self.assertRaises(PydanticValidationError):
            bridge.chart_sources(offset="1", ctx=self.ctx)
        with self.assertRaises(PydanticValidationError):
            bridge.chart_sources(limit=True, ctx=self.ctx)
        big = [{"name": "a", "label": "a" * 40000}, {"name": "b", "label": "b" * 40000}]
        with patch.object(bridge.api, "list_sources", return_value=big):
            result = bridge.chart_sources(limit=2, ctx=self.ctx)
            self.assertEqual([item["name"] for item in result["items"]], ["a"])
            self.assertEqual(result["next_offset"], 1)
            self.assertEqual([item["name"] for item in bridge.chart_sources(offset=1, ctx=self.ctx)["items"]], ["b"])
        marker = "Flow paging " + frappe.generate_hash(length=10)
        config = count_config(["missing"])
        config["title"] = marker + " A"
        own_a = dash.save_dashboard(config)
        config["title"] = marker + " B"
        own_b = dash.save_dashboard(config)
        frappe.set_user(self.other)
        config["title"] = marker + " foreign"
        foreign = dash.save_dashboard(config)
        frappe.set_user(self.user)
        page = bridge.chart_list_dashboards(search=marker, limit=1, ctx=self.ctx)
        next_page = bridge.chart_list_dashboards(search=marker, offset=page["next_offset"], limit=1, ctx=self.ctx)
        names = [row.name for row in page["items"] + next_page["items"]]
        self.assertEqual(set(names), {own_a["name"], own_b["name"]})
        self.assertNotIn(foreign["name"], names)
        self.assertIsNone(next_page["next_offset"])
        self.assertRaises(frappe.PermissionError, bridge.chart_get_dashboard, name=foreign["name"], ctx=self.ctx)

    def test_identity_rejections_and_sanitization(self):
        frappe.set_user(self.user)
        for ctx in (ToolContext(session_id=self.session.name, agent="test-agent", user="Administrator"),
                    ToolContext(session_id="missing", agent="test-agent", user=self.user),
                    ToolContext(session_id=self.foreign_session.name, agent="test-agent", user=self.user),
                    ToolContext(session_id=self.session.name, agent="foreign", user=self.user),
                    ToolContext(session_id="", agent="test-agent", user=self.user)):
            with self.subTest(ctx=ctx), self.assertRaises(frappe.PermissionError):
                bridge.chart_capabilities(ctx=ctx)
        with patch.object(bridge.frappe.db, "get_value", side_effect=RuntimeError("secret identity error")):
            with self.assertRaises(frappe.ValidationError) as error:
                bridge.chart_capabilities(ctx=self.ctx)
            self.assertNotIn("secret", str(error.exception))
        with patch.object(bridge.api, "list_sources", return_value=[{"name": "huge", "label": "x" * (bridge.api.MAX_BYTES + 1)}]):
            with self.assertRaises(frappe.ValidationError) as error:
                bridge.chart_sources(ctx=self.ctx)
            self.assertNotIn("x" * 100, str(error.exception))
        frappe.set_user("Guest")
        with self.assertRaises(frappe.PermissionError):
            bridge.chart_capabilities(ctx=ToolContext(session_id=self.session.name, agent="test-agent", user="Guest"))
        frappe.set_user("Administrator")
        frappe.db.set_value("User", self.user, "enabled", 0)
        frappe.set_user(self.user)
        self.assertRaises(frappe.PermissionError, bridge.chart_capabilities, ctx=self.ctx)

    def test_export_ownership_and_version_without_queue(self):
        frappe.set_user(self.user)
        saved = dash.save_dashboard(count_config(["missing"]))
        readonly = ToolContext(session_id=self.session.name, agent="test-agent", user=self.user, read_only=True)
        self.assertRaises(frappe.PermissionError, bridge.chart_request_export, name=saved["name"], modified=saved["modified"], format="pdf", ctx=readonly)
        self.assertRaises(frappe.PermissionError, bridge.chart_get_export, job="foreign", ctx=readonly)
        with patch.object(export_jobs, "enabled", return_value=True), patch.object(export_jobs, "_lock") as lock:
            self.assertRaises(frappe.ValidationError, bridge.chart_request_export, name=saved["name"], modified="stale", format="pdf", ctx=self.ctx)
            lock.assert_not_called()
        with patch.object(export_jobs, "_load", return_value=frappe._dict(requester=self.other)):
            self.assertRaises(frappe.PermissionError, bridge.chart_get_export, job="foreign", ctx=self.ctx)
        frappe.set_user(self.other)
        foreign_ctx = ToolContext(session_id=self.foreign_session.name, agent="test-agent", user=self.other)
        with patch.object(export_jobs, "enabled", return_value=True), patch.object(export_jobs, "_lock") as lock:
            self.assertRaises(frappe.PermissionError, bridge.chart_request_export, name=saved["name"], modified=saved["modified"], format="pdf", ctx=foreign_ctx)
            lock.assert_not_called()
