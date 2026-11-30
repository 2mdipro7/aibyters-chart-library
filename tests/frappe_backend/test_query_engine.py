"""Compiler/context contracts; native permissions are exercised in Bench."""
import copy
from contextlib import nullcontext
import unittest
from unittest.mock import patch

from test_validation import frappe, ValidationError
from test_dashboards import FIELDS, panel
from aibyters_charts import api, dashboard_api as dash, query_engine as engine


class QueryEngineTests(unittest.TestCase):
    def setUp(self):
        for item in [patch.object(api, '_fields', return_value=FIELDS),
                     patch.object(api, '_plan', return_value=('premium', 'test'))]:
            item.start()
            self.addCleanup(item.stop)

    def aggregate(self, p, records, limit=100):
        p, _, output, _, filters = dash._validate_panel(p)
        with patch.object(frappe, '__version__', '15.109.0', create=True), \
             patch.object(engine, 'bounded_query', return_value=nullcontext()), \
             patch.object(frappe, 'get_list', return_value=records, create=True) as query:
            result = engine.aggregate(p, filters, limit, output)
        return result, query.call_args

    def test_server_owned_aggregates_keep_permission_filtered_list_query(self):
        (rows, count), call = self.aggregate(panel(), [{'group_0':'A', 'measure_0':4, 'measure_1':2, 'measure_2':2, 'source_count':2}])
        self.assertEqual(rows, [{'group_0':'A', 'measure_0':4, 'measure_1':2, 'measure_2':2}])
        self.assertEqual(count, 2)
        self.assertEqual(call.args, ('Source',))
        self.assertNotIn('ignore_permissions', call.kwargs)
        self.assertNotIn('ignore_user_permissions', call.kwargs)
        self.assertEqual(call.kwargs['fields'][-1], 'count(`name`) as source_count')
        self.assertEqual(call.kwargs['limit_page_length'], 101)

    def test_group_overflow_fails_instead_of_presenting_partial_result(self):
        with self.assertRaisesRegex(ValidationError, 'chart row limit'):
            self.aggregate(panel(), [{'source_count':1}] * 3, limit=2)

    def test_zero_sum_and_empty_average_preserve_meaning(self):
        (rows, count), _ = self.aggregate(panel(), [{'group_0':None, 'measure_0':None, 'measure_1':0, 'measure_2':None, 'source_count':0}])
        self.assertEqual(rows[0]['measure_0'], 0)
        self.assertIsNone(rows[0]['measure_2'])
        self.assertEqual(count, 0)

    def test_dates_compile_only_fixed_format_and_identifier(self):
        p = panel()
        p['query']['group_by'] = [{'field':'date', 'interval':'month'}]
        (_, _), call = self.aggregate(p, [])
        self.assertEqual(call.kwargs['fields'][0], "date_format(`date`, '%Y-%m-01') as group_0")
        with self.assertRaises(ValidationError):
            engine._field('amount`);DROP TABLE x', {'amount`);DROP TABLE x':{}})

    def test_context_validates_and_never_silently_ignores_active_scope(self):
        for ctx in ({'from_date':'2026-02-30'}, {'from_date':'2026-04-02','to_date':'2026-04-01'}, {'sql':'x'}, {'company':[]}):
            with self.subTest(ctx=ctx), self.assertRaises(ValidationError):
                dash.validate_context(ctx)
        p = panel()
        with self.assertRaisesRegex(ValidationError, 'Map the company'):
            dash._context_filters(p, {'company':'Company A'}, [])
        p['context_fields'] = {'company':'group', 'date':'date'}
        filters = dash._context_filters(p, {'company':'Company A', 'from_date':'2026-02-01', 'to_date':'2026-02-28'}, [])
        self.assertEqual(filters, [['group','=','Company A'],['date','>=','2026-02-01'],['date','<','2026-03-01']])
        invalid = copy.deepcopy(p)
        invalid['context_fields']['date'] = 'amount'
        with self.assertRaises(ValidationError):
            dash._validate_panel(invalid)


if __name__ == '__main__':
    unittest.main()
