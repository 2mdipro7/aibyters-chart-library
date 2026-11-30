"""Reconcile defined operational metrics with the native authorized record list."""
import frappe
from frappe.tests.utils import FrappeTestCase
from aibyters_charts import dashboard_api as dash, metric_api


class TestDefinedMetrics(FrappeTestCase):
    def test_workflow_counts_reconcile_and_exclude_other_users_records(self):
        frappe.set_user('Administrator')
        point = 'defined_metric_' + frappe.generate_hash(length=8)
        frappe.db.savepoint(point)
        try:
            actors = [frappe.get_doc({'doctype':'User','email':'metrics-' + frappe.generate_hash(length=12) + '@example.test',
                                      'first_name':'Metrics fixture','user_type':'System User','send_welcome_email':0,
                                      'roles':[{'role':'Desk User'}]}).insert().name for _ in range(2)]
            names = []
            for actor, status in ((actors[0],'Open'),(actors[0],'Closed'),(actors[1],'Open')):
                names.append(frappe.get_doc({'doctype':'ToDo','description':'Defined metric test',
                                             'allocated_to':actor,'status':status,'priority':'Medium','date':'2026-01-10'}).insert().name)
            frappe.set_user(actors[0])
            config = metric_api.prepare_workflow('tasks')['config']
            for panel in config['panels']:
                panel['query']['filters'].append({'field':'name','operator':'in','value':names})
            saved = dash.save_dashboard(config)
            result = dash.run_dashboard(saved['name'])
            self.assertTrue(all('result' in row for row in result['results']))
            for index, expected in enumerate((2,1,1)):
                output = result['results'][index]['result']
                native_filters = [[f['field'],f['operator'],f['value']] for f in config['panels'][index]['query']['filters']]
                native = frappe.get_list('ToDo', fields=['name'], filters=native_filters, limit_page_length=100)
                self.assertEqual(len(native), expected)
                self.assertEqual(output['frame']['rows'], [{'measure_0':expected}])
                self.assertEqual(output['metadata']['metric']['unit'], 'tasks')
                self.assertEqual(output['metadata']['metric']['date_basis'], 'date')
            modified = config['panels'][1]
            modified['query']['filters'] = []
            self.assertRaises(frappe.ValidationError, dash.preview_panel, modified)
        finally:
            frappe.set_user('Administrator')
            frappe.db.rollback(save_point=point)
