"""Real database scope and complete summaries above the old input cap."""
import copy

import frappe
from frappe.tests.utils import FrappeTestCase
from aibyters_charts import api, dashboard_api as dash
from .test_ai_byters_dashboard import count_config


class TestDatabaseExecution(FrappeTestCase):
    def setUp(self):
        frappe.set_user('Administrator')
        self.point = 'chart_query_' + frappe.generate_hash(length=10)
        frappe.db.savepoint(self.point)
        self.addCleanup(self.cleanup)

    def cleanup(self):
        frappe.set_user('Administrator')
        frappe.db.rollback(save_point=self.point)

    def user(self):
        email = 'aggregate-' + frappe.generate_hash(length=12) + '@example.test'
        return frappe.get_doc({'doctype':'User', 'email':email, 'first_name':'Aggregate Test',
                               'user_type':'System User', 'send_welcome_email':0,
                               'roles':[{'role':'Desk User'}]}).insert().name

    def test_database_counts_more_than_5000_without_counting_denied_rows(self):
        alice, bob = self.user(), self.user()
        marker = 'complete-' + frappe.generate_hash(length=12)
        now = frappe.utils.now_datetime()
        fields = ['name','description','allocated_to','status','priority','owner','creation','modified','modified_by','docstatus']
        # Bulk fixture insertion is confined to this rolled-back test transaction.
        values = [(marker + str(i), marker, alice if i < 5005 else bob,
                   'Open' if i < 5005 else 'Closed', 'Medium', 'Administrator', now, now, 'Administrator', 0)
                  for i in range(5006)]
        frappe.db.bulk_insert('ToDo', fields, values)
        panel = count_config(['unused'])['panels'][0]
        panel['query']['filters'] = [{'field':'name','operator':'like','value':marker + '%'}]
        frappe.set_user(alice)
        result = dash.preview_panel(panel)
        self.assertEqual(result['frame']['rows'], [{'measure_0':5005}])
        self.assertEqual(result['row_count'], 5005)
        self.assertTrue(result['metadata']['complete'])
        panel['kind'] = 'table'
        panel['query']['group_by'] = [{'field':'status','interval':'none'}]
        panel['encodings'] = {'columns':['group_0','measure_0']}
        self.assertEqual(dash.preview_panel(panel)['frame']['rows'], [{'group_0':'Open','measure_0':5005}])
        frappe.set_user(bob)
        self.assertEqual(dash.preview_panel(panel)['frame']['rows'], [{'group_0':'Closed','measure_0':1}])

    def test_context_date_bounds_and_unbound_scope_fail_closed(self):
        marker = 'date-' + frappe.generate_hash(length=12)
        names = [frappe.get_doc({'doctype':'ToDo','description':marker,'date':day}).insert().name
                 for day in ('2026-01-31','2026-02-01','2026-02-28','2026-03-01')]
        panel = count_config(names)['panels'][0]
        with self.assertRaisesRegex(frappe.ValidationError, 'Map the date'):
            dash.preview_panel(panel, {'from_date':'2026-02-01'})
        panel['context_fields'] = {'date':'date'}
        result = dash.preview_panel(panel, {'from_date':'2026-02-01','to_date':'2026-02-28'})
        self.assertEqual(result['frame']['rows'], [{'measure_0':2}])
        panel['kind'] = 'table'
        panel['query']['group_by'] = [{'field':'date','interval':'month'}]
        panel['encodings'] = {'columns':['group_0','measure_0']}
        self.assertEqual(dash.preview_panel(panel)['frame']['rows'], [
            {'group_0':'2026-01-01','measure_0':1}, {'group_0':'2026-02-01','measure_0':2}, {'group_0':'2026-03-01','measure_0':1}])

    def test_revocation_before_result_delivery_denies_dashboard(self):
        from unittest.mock import patch
        user = self.user()
        frappe.set_user(user)
        saved = dash.save_dashboard(count_config(['missing']))
        original = dash._execute_panel
        def execute(*args, **kwargs):
            result = original(*args, **kwargs)
            frappe.db.set_value('User', user, 'enabled', 0)
            return result
        with patch.object(dash, '_execute_panel', side_effect=execute):
            self.assertRaises(frappe.PermissionError, dash.run_dashboard, saved['name'])

    def test_statement_deadline_interrupts_work_and_restores_connection(self):
        from unittest.mock import patch
        from aibyters_charts import query_engine
        if frappe.db.db_type != 'mariadb':
            self.skipTest('This execution fixture is MariaDB-specific')
        before = frappe.db.sql('SELECT @@session.max_statement_time')[0][0]
        with patch.object(query_engine, 'QUERY_TIMEOUT_SECONDS', 0.05):
            with self.assertRaises(frappe.QueryTimeoutError):
                with query_engine.bounded_query():
                    frappe.db.sql('SELECT SLEEP(1)')
        self.assertEqual(frappe.db.sql('SELECT @@session.max_statement_time')[0][0], before)
        self.assertEqual(frappe.db.sql('SELECT 1')[0][0], 1)
