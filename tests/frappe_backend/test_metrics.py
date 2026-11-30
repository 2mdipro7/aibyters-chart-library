import copy
import unittest
from unittest.mock import patch

from test_validation import frappe, ValidationError
from aibyters_charts import api, dashboard_api as dash, metric_api, metric_registry

FIELDS = {key: {"label": key, "fieldtype": "Date" if key == "date" else "Data"}
          for key in ("name", "date", "status", "priority")}


class MetricContracts(unittest.TestCase):
    def setUp(self):
        for item in (patch.object(api, '_system_user'), patch.object(api, '_plan', return_value=('free', 'missing')),
                     patch.object(api, '_fields', side_effect=lambda source: FIELDS if source == 'ToDo' else api._fail('Unavailable'))):
            item.start()
            self.addCleanup(item.stop)

    def test_discovery_only_lists_available_workflow_and_independent_definitions(self):
        self.assertEqual([w['id'] for w in metric_api.list_workflows()['workflows']], ['tasks'])
        items = metric_api.list_metrics()['metrics']
        self.assertEqual({m['id'] for m in items}, {'tasks.all', 'tasks.open', 'tasks.closed'})
        items[0]['calculation']['operation'] = 'sum'
        self.assertEqual(metric_registry.definition('tasks.all')['calculation']['operation'], 'count')

    def test_draft_has_six_valid_free_panels_and_declared_date_basis(self):
        draft = metric_api.prepare_workflow('tasks')['config']
        self.assertEqual(len(draft['panels']), 6)
        self.assertEqual(dash.validate_config(draft), draft)
        for panel in draft['panels']:
            self.assertEqual(panel['context_fields']['date'], 'date')
            self.assertEqual(panel['metric']['version'], 1)
            self.assertEqual(panel['query']['measures'][0]['operation'], 'count')

    def test_modified_query_cannot_claim_an_unrelated_definition(self):
        original = metric_api.prepare_workflow('tasks')['config']['panels'][1]
        for edit in (lambda p: p['query'].update(filters=[]),
                     lambda p: p['query']['measures'][0].update(operation='sum', field='amount'),
                     lambda p: p.update(source_doctype='Other'),
                     lambda p: p['metric'].update(version=2),
                     lambda p: p['metric'].update(version=True),
                     lambda p: p['metric'].update(sql='anything'),
                     lambda p: p['context_fields'].update(date='creation')):
            panel = copy.deepcopy(original)
            edit(panel)
            with self.assertRaises(ValidationError):
                metric_registry.validate_panel(panel)

    def test_narrowing_filters_keep_definition_but_unknown_metric_is_rejected(self):
        panel = metric_api.prepare_workflow('tasks')['config']['panels'][1]
        panel['query']['filters'].append({'field':'priority','operator':'=','value':'High'})
        self.assertEqual(metric_registry.validate_panel(panel)['id'], 'tasks.open')
        for value in ('not_registered', {}, None):
            with self.assertRaises(ValidationError):
                metric_api.prepare_workflow(value)

    def test_missing_required_fields_prevents_partial_workflow(self):
        with patch.object(api, '_fields', return_value={'name':FIELDS['name']}):
            self.assertEqual(metric_api.list_workflows()['workflows'], [])
            with self.assertRaises(ValidationError):
                metric_api.prepare_workflow('tasks')
