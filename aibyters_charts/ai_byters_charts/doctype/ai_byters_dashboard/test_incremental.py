"""Real permission and definition boundaries for progressive refresh."""
from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase
from aibyters_charts import dashboard_api as dash
from .test_ai_byters_dashboard import count_config


class TestIncremental(FrappeTestCase):
    def setUp(self):
        frappe.set_user('Administrator')
        self.point = 'incremental_' + frappe.generate_hash(length=10)
        frappe.db.savepoint(self.point)
        self.addCleanup(self.cleanup)

    def cleanup(self):
        frappe.set_user('Administrator')
        frappe.db.rollback(save_point=self.point)

    def fixture(self):
        user = frappe.get_doc({'doctype':'User', 'email':'progress-' + frappe.generate_hash(length=10) + '@example.test',
                              'first_name':'Progress', 'user_type':'System User', 'send_welcome_email':0,
                              'roles':[{'role':'Desk User'}]}).insert().name
        names = [frappe.get_doc({'doctype':'ToDo','description':'Incremental test', 'allocated_to':owner}).insert().name
                 for owner in (user, 'Administrator')]
        frappe.set_user(user)
        saved = dash.save_dashboard(count_config(names))
        return user, saved, saved['config']['panels'][0]['id']

    def test_permission_filtered_query_and_stale_version(self):
        _, saved, panel_id = self.fixture()
        result = dash.run_panel(saved['name'], panel_id, saved['modified'])
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(result['result']['frame']['rows'], [{'measure_0':1}])
        self.assertEqual(result['result']['metadata']['source_doctype'], 'ToDo')
        with patch.object(dash, '_execute_panel') as query:
            result = dash.run_panel(saved['name'], panel_id, 'stale')
            self.assertEqual(result['error']['code'], 'dashboard_changed')
            query.assert_not_called()
        self.assertNotIn('result', result)

    def test_revocation_during_query_discards_result(self):
        user, saved, panel_id = self.fixture()
        original = dash._execute_panel
        def execute(*args, **kwargs):
            value = original(*args, **kwargs)
            frappe.db.set_value('User', user, 'enabled', 0)
            return value
        with patch.object(dash, '_execute_panel', side_effect=execute):
            result = dash.run_panel(saved['name'], panel_id, saved['modified'])
        self.assertEqual(result['error']['code'], 'access_revoked')
        self.assertEqual(result['status'], 'invalidated')
        self.assertNotIn('result', result)

    def test_definition_change_during_query_discards_result(self):
        _, saved, panel_id = self.fixture()
        original = dash._execute_panel
        def execute(*args, **kwargs):
            value = original(*args, **kwargs)
            frappe.db.set_value(dash.DOCTYPE, saved['name'], 'title', 'Changed during refresh')
            return value
        with patch.object(dash, '_execute_panel', side_effect=execute):
            result = dash.run_panel(saved['name'], panel_id, saved['modified'])
        self.assertEqual(result['error']['code'], 'dashboard_changed')
        self.assertNotIn('result', result)

    def test_report_snapshot_matches_authorized_current_panel(self):
        from aibyters_charts import agent_api, snapshot_api
        _, saved, panel_id = self.fixture()
        draft = agent_api.validate_template(saved['config'])
        self.assertTrue(draft['valid'])
        self.assertFalse(draft['saved'])
        snapshot = snapshot_api.create_snapshot(saved['name'], saved['modified'])
        self.assertFalse(snapshot['stored'])
        self.assertEqual(snapshot['results'][0]['id'], panel_id)
        self.assertEqual(snapshot['results'][0]['result']['frame']['rows'], [{'measure_0':1}])
        self.assertTrue(snapshot['snapshot_id'].startswith('sha256:'))
        self.assertEqual(len(snapshot['snapshot_id']), 71)

    def test_snapshot_revocation_cannot_release_earlier_values(self):
        from aibyters_charts import snapshot_api
        user, saved, _ = self.fixture()
        original = dash.run_panel
        def execute(*args, **kwargs):
            result = original(*args, **kwargs)
            frappe.db.set_value('User', user, 'enabled', 0)
            return result
        with patch.object(dash, 'run_panel', side_effect=execute):
            self.assertRaises(frappe.PermissionError, snapshot_api.create_snapshot, saved['name'], saved['modified'])
