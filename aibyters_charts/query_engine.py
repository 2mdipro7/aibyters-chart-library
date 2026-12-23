"""Bounded database summaries built from validated fields and native permissions.

No caller SQL is accepted. Frappe's get_list constructs every query, including
the site's permission hooks, before aggregation runs in the database.
"""
from contextlib import contextmanager
import re

import frappe

from . import api

QUERY_TIMEOUT_SECONDS = 10
DATE_FORMATS = {"day": "%Y-%m-%d", "month": "%Y-%m-01", "year": "%Y-01-01"}
OPERATIONS = {"count": "COUNT", "sum": "SUM", "avg": "AVG", "min": "MIN", "max": "MAX"}


def _field(name, allowed):
    if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name) or name not in allowed:
        api._fail("Aggregate fields must be readable, simple field names")
    return name


@contextmanager
def bounded_query():
    """Limit a statement without permanently changing the connection settings."""
    try:
        if callable(getattr(frappe.db, "execution_timeout", None)):
            with frappe.db.execution_timeout(QUERY_TIMEOUT_SECONDS):
                yield
            return
        if getattr(frappe.db, "db_type", None) == "mariadb":
            previous = frappe.db.sql("SELECT @@session.max_statement_time")[0][0]
            frappe.db.sql("SET SESSION max_statement_time = %s", (QUERY_TIMEOUT_SECONDS,))
            try:
                yield
            finally:
                frappe.db.sql("SET SESSION max_statement_time = %s", (previous,))
            return
        api._fail("This database version does not support bounded dashboard queries")
    except Exception as error:
        # MariaDB's statement timeout uses 1969; some supported Frappe/driver
        # combinations do not normalize it to the framework exception.
        if error.args and error.args[0] in (1969, 3024):
            raise frappe.QueryTimeoutError("Summary query exceeded its execution deadline; narrow filters and retry") from error
        raise


def aggregate(panel, filters, limit, output):
    """Return complete grouped rows and their authorized source count.

    Source cardinality does not increase Python memory. Group cardinality and
    response bytes remain capped by the caller; a partial summary is rejected.
    """
    allowed = api._fields(panel["source_doctype"])
    query = panel["query"]
    modern = int(str(frappe.__version__).split(".")[0]) >= 16
    fields, group_terms, group_sql, group_keys = [], [], [], []
    if modern:
        from frappe.query_builder.functions import DateFormat
        table = frappe.qb.DocType(panel["source_doctype"])
    for index, group in enumerate(query["group_by"]):
        name = _field(group["field"], allowed)
        key = "group_" + str(index)
        interval = group["interval"]
        if interval not in {"none", *DATE_FORMATS}:
            api._fail("Invalid date interval")
        if interval != "none" and allowed[name]["fieldtype"] not in api.DATE:
            api._fail("Date buckets require a Date or Datetime field")
        if modern:
            term = table[name] if interval == "none" else DateFormat(table[name], DATE_FORMATS[interval])
            fields.append(term.as_(key))
            group_terms.append(term)
        else:
            # Both identifiers and formats come exclusively from allowlists.
            expression = "`" + name + "`"
            if interval != "none":
                expression = "date_format(" + expression + ", '" + DATE_FORMATS[interval] + "')"
            fields.append(expression + " as " + key)
            group_sql.append(key)
        group_keys.append(key)
    for index, measure in enumerate(query["measures"]):
        operation = OPERATIONS.get(measure["operation"])
        if operation is None:
            api._fail("Invalid aggregate operation")
        name = "name" if operation == "COUNT" else _field(measure["field"], allowed)
        if operation != "COUNT" and allowed[name]["fieldtype"] not in api.NUMERIC:
            api._fail("Aggregates require readable numeric fields")
        alias = "measure_" + str(index)
        fields.append({operation: name, "as": alias} if modern else operation + "(`" + name + "`) as " + alias)
    fields.append({"COUNT": "name", "as": "source_count"} if modern else "count(`name`) as source_count")
    with bounded_query():
        if modern:
            # get_list applies native row predicates; grouping with trusted QB
            # terms supports date buckets without relying on function aliases.
            statement = frappe.get_list(panel["source_doctype"], fields=fields, filters=filters,
                                        order_by="", limit_page_length=limit + 1, run=False)
            if group_terms:
                statement = statement.groupby(*group_terms).orderby(*group_terms)
            records = statement.run(as_dict=True)
        else:
            records = frappe.get_list(panel["source_doctype"], fields=fields, filters=filters,
                                      group_by=", ".join(group_sql),
                                      order_by=", ".join(key + " asc" for key in group_sql),
                                      limit_page_length=limit + 1)
    if len(records) > limit:
        api._fail("Aggregate output exceeds the chart row limit; refine filters or groups")
    rows = []
    for record in records:
        row = {key: api._value(record.get(key), output[key]["fieldtype"]) for key in group_keys}
        for index, measure in enumerate(query["measures"]):
            key = "measure_" + str(index)
            value = record.get(key)
            if value is None and measure["operation"] in ("count", "sum"):
                value = 0
            row[key] = api._value(value, "Float")
        rows.append(row)
    return rows, sum(int(row.get("source_count") or 0) for row in records)
