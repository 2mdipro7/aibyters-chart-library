import copy
import hashlib
import json
import unittest
from unittest.mock import patch

from test_validation import frappe, ValidationError
from test_dashboards import FIELDS, config
from aibyters_charts import api, agent_api, dashboard_api as dash, snapshot_api


class AgentContracts(unittest.TestCase):
    def setUp(self):
        for p in [patch.object(api, '_system_user'), patch.object(api, '_fields', return_value=FIELDS),
                  patch.object(api, '_plan', return_value=('free', 'missing')),
                  patch.object(frappe, 'conf', {}, create=True)]:
            p.start()
            self.addCleanup(p.stop)
        self.saved = {'name':'demo', 'modified':'v1', 'config':dash.validate_config(config())}

    def test_capabilities_are_truthful_and_validate_without_fetching_rows(self):
        with patch.object(agent_api.metric_api, 'list_metrics', return_value={'metrics':[]}), \
             patch.object(agent_api.metric_api, 'list_workflows', return_value={'workflows':[]}):
            caps = agent_api.capabilities()
        self.assertEqual(sum(row['available'] for row in caps['charts']), 28)
        self.assertFalse(caps['execution']['background_jobs'])
        self.assertFalse(caps['execution']['frappe_document_export_worker'])
        self.assertTrue(caps['document_exports']['implemented'])
        self.assertFalse(caps['document_exports']['configured'])
        self.assertIn('successful export', caps['document_exports']['readiness'])
        with patch.object(frappe, 'get_list', create=True) as rows:
            result = agent_api.validate_template(self.saved['config'])
            rows.assert_not_called()
        self.assertTrue(result['valid'])
        self.assertFalse(result['saved'])
        self.assertFalse(result['data_fetched'])
        invalid = copy.deepcopy(self.saved['config'])
        invalid['context'] = {'company':'Example'}
        with self.assertRaises(ValidationError):
            agent_api.validate_template(invalid)

    def snapshot(self, result):
        with patch.object(dash, 'get_dashboard', return_value=self.saved), \
             patch.object(dash, 'run_panel', return_value=result):
            return snapshot_api.create_snapshot('demo', 'v1')

    def test_snapshot_contains_complete_results_and_verifiable_content_identity(self):
        data = {'metadata':{'complete':True}, 'warnings':[], 'frame':{'rows':[{'measure_0':5}]}}
        snapshot = self.snapshot({'status':'complete', 'result':data})
        identifier = snapshot.pop('snapshot_id')
        encoded = json.dumps(snapshot, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(',', ':')).encode()
        self.assertEqual(identifier, 'sha256:' + hashlib.sha256(encoded).hexdigest())
        self.assertEqual(snapshot['results'][0]['result'], data)
        self.assertFalse(snapshot['stored'])
        self.assertEqual(snapshot['consistency'], 'bounded_observation_interval')

    def test_partial_and_failed_results_cannot_be_report_snapshots(self):
        for response in [{'status':'complete', 'result':{'metadata':{'complete':False}, 'warnings':['truncated']}},
                         {'status':'error', 'error':{'code':'query_timeout'}}]:
            with self.subTest(response=response), self.assertRaises(ValidationError):
                self.snapshot(response)

    def test_snapshot_does_not_execute_stale_configuration(self):
        with patch.object(dash, 'get_dashboard', return_value=self.saved), patch.object(dash, 'run_panel') as run:
            with self.assertRaises(ValidationError):
                snapshot_api.create_snapshot('demo', 'old')
            run.assert_not_called()

    def test_late_config_change_discards_completed_snapshot(self):
        changed = {**self.saved, 'modified':'v2'}
        with patch.object(dash, 'get_dashboard', side_effect=[self.saved, changed]), \
             patch.object(dash, 'run_panel', return_value={'status':'complete', 'result':{'metadata':{'complete':True}}}):
            with self.assertRaises(ValidationError):
                snapshot_api.create_snapshot('demo', 'v1')
