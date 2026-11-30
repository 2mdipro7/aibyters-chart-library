"""Offline absence simulation: ordinary imports work without frappe.flow."""
import builtins
import importlib
import unittest
from unittest.mock import patch

from test_validation import frappe


class FlowAbsenceTests(unittest.TestCase):
    def test_imports_and_capabilities_without_flow_module(self):
        real_import = builtins.__import__

        def missing_flow(name, *args, **kwargs):
            if name == "frappe.flow" or name.startswith("frappe.flow."):
                raise ModuleNotFoundError("No module named frappe.flow")
            return real_import(name, *args, **kwargs)

        with patch("builtins.__import__", side_effect=missing_flow):
            hooks = importlib.import_module("aibyters_charts.hooks")
            agent_api = importlib.import_module("aibyters_charts.agent_api")
            self.assertTrue(hooks.flow_tools)
            self.assertFalse(agent_api._flow_available())
            with patch.object(agent_api.api, "_system_user"), \
                 patch.object(agent_api.api, "get_catalog", return_value={"kinds": [], "plan": "free"}), \
                 patch.object(agent_api.metric_api, "list_metrics", return_value={"metrics": []}), \
                 patch.object(agent_api.metric_api, "list_workflows", return_value={"workflows": []}), \
                 patch.object(agent_api.export_jobs, "enabled", return_value=False):
                self.assertFalse(agent_api.capabilities()["execution"]["flow_adapter"])
