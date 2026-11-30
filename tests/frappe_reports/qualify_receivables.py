#!/usr/bin/env python3
"""Bounded, rollback-only Accounts Receivable fixtures on one owned test site.

Run with the bench virtualenv's Python; this is deliberately not a Frappe test
runner (which could invoke broad before_tests fixtures). See README.md.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import signal
import sys
import time
from pathlib import Path

SITE = "ab-chart-financial-b8e9d240.localhost"
DATABASE = "abcf_b8e9d240"
TOKEN = "b8e9d240"
MARKER_KEY = "aibyters_financial_fixture_token"
AS_OF = "2026-10-31"
FIELDS = ("invoiced", "paid", "credit_note", "outstanding")
MAX_FINANCIAL_DOCUMENTS = 30
TIME_LIMIT_SECONDS = 180


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", required=True, choices=[SITE])
    parser.add_argument("--sites-path", default="/workspace/frappe-bench/sites")
    parser.add_argument("--result", required=True,
                        help="JSON evidence path inside the owned /tmp fixture directory")
    args = parser.parse_args()
    require(Path(args.sites_path).resolve() == Path("/workspace/frappe-bench/sites"),
            "Only the owned bench sites path is supported")
    output = Path(args.result).resolve()
    owned_dir = Path(f"/tmp/aibyters-financial-{TOKEN}").resolve()
    require(output.is_relative_to(owned_dir), "Result must be inside the exact owned fixture directory")
    require(output.suffix == ".json", "Result must be JSON")
    evidence = {
        "scope": "Owned test-site fixture qualification; no adapter or production correctness claim",
        "site": SITE, "database": DATABASE, "actor": "Administrator", "as_of": AS_OF,
        "limits": {"seconds": TIME_LIMIT_SECONDS, "financial_documents": MAX_FINANCIAL_DOCUMENTS},
        "criteria": [], "documents": [], "masters": [], "reports": [],
        "not_tested": ["restricted-user permission parity", "adapter endpoint", "production/customer data",
                       "group_by_party", "party-currency display", "exchange revaluation", "multi-party totals",
                       "pagination/large datasets", "concurrent writes", "other ERPNext versions"],
        "cleanup": "not connected", "status": "failed",
    }
    started = time.monotonic()
    connected = False
    guarded = False
    import frappe

    def timeout(_signum, _frame):
        raise TimeoutError(f"Fixture run exceeded {TIME_LIMIT_SECONDS}s")

    def criterion(name, condition, detail):
        evidence["criteria"].append({"criterion": name, "verdict": "pass" if condition else "fail", "evidence": detail})
        require(condition, name + ": " + str(detail))

    def submit(doc, label):
        require(len(evidence["documents"]) < MAX_FINANCIAL_DOCUMENTS, "Financial-document bound exceeded")
        doc.insert()
        doc.submit()
        evidence["documents"].append({"case": label, "doctype": doc.doctype, "name": doc.name})
        return doc

    try:
        signal.signal(signal.SIGALRM, timeout)
        signal.alarm(TIME_LIMIT_SECONDS)
        manifest = json.loads(Path(f"/tmp/aibyters-financial-{TOKEN}.json").read_text())
        require(manifest.get("status") == "ready", "Private provision manifest is not ready")
        require(manifest.get("site") == SITE and manifest.get("database") == DATABASE,
                "Private manifest site/database guard failed")
        require(manifest.get("owned_path") == f"/workspace/frappe-bench/sites/{SITE}",
                "Private manifest ownership path guard failed")
        del manifest  # Other manifest fields (including credentials) are never used or emitted.
        frappe.init(site=args.site, sites_path=args.sites_path)
        # Validate configuration before connecting or setting an actor. Never emit conf.
        require(frappe.local.site == SITE and frappe.conf.db_name == DATABASE, "Site/database guard failed")
        require(frappe.conf.allow_tests is True or frappe.conf.allow_tests == 1, "allow_tests must be enabled")
        require(frappe.conf.get(MARKER_KEY) == TOKEN, "Ownership marker guard failed")
        require(not frappe.conf.read_from_replica, "Read replica unsupported for uncommitted fixture qualification")
        frappe.connect()
        connected = True
        require(frappe.db.sql("select database()")[0][0] == DATABASE, "Connected database guard failed")
        frappe.set_user("Administrator")
        guarded = True
        criterion("ownership guards", True, "Exact site, configured/connected DB, allow_tests, ownership marker checked")
        evidence["versions"] = {"frappe": frappe.__version__}
        import erpnext
        evidence["versions"]["erpnext"] = erpnext.__version__
        evidence["source_sha256"] = {}
        for app, rel in (("erpnext", "accounts/report/accounts_receivable/accounts_receivable.py"),
                         ("frappe", "desk/query_report.py")):
            p = Path(frappe.get_app_path(app, *rel.split("/")))
            evidence["source_sha256"][f"{app}/{rel}"] = hashlib.sha256(p.read_bytes()).hexdigest()
        # All writes below are through document controllers and are rolled back.
        # No test helpers, broad before_tests, ledger inserts, commit, or deletion.
        prefix = f"AB Financial {TOKEN}"
        require(not frappe.db.exists("Company", prefix + " A"), "Owned company already exists; refuse reuse")
        require(not frappe.db.exists("Company", prefix + " B"), "Owned second company exists; refuse reuse")
        evidence["companies"] = [prefix + " A", prefix + " B"]

        def master(doctype, **values):
            doc = frappe.get_doc({"doctype": doctype, **values}).insert()
            evidence["masters"].append({"doctype": doctype, "name": doc.name})
            return doc

        # A freshly installed site may lack Setup Wizard baseline masters. Create
        # only the exact controller dependencies from ERPNext install_fixtures.py;
        # these are rolled back too. Existing roots are never edited.
        baseline = [
            ("Party Type", "Customer", {"party_type": "Customer", "account_type": "Receivable"}),
            ("Warehouse Type", "Transit", {"name": "Transit", "description": prefix}),
            ("Customer Group", "All Customer Groups", {"customer_group_name": "All Customer Groups", "is_group": 1}),
            ("Territory", "All Territories", {"territory_name": "All Territories", "is_group": 1}),
            ("Item Group", "All Item Groups", {"item_group_name": "All Item Groups", "is_group": 1}),
        ]
        for doctype, name, values in baseline:
            if not frappe.db.exists(doctype, name):
                master(doctype, **values)

        def company(suffix):
            doc = master("Company", company_name=prefix + " " + suffix,
                         abbr="F" + TOKEN[:5] + suffix, country="Bangladesh", default_currency="USD",
                         create_chart_of_accounts_based_on="Standard Template", chart_of_accounts="Standard",
                         enable_perpetual_inventory=0)
            require(doc.default_receivable_account and doc.default_income_account and doc.cost_center,
                    "Standard chart did not provide required accounts")
            return doc

        first, second = company("A"), company("B")
        evidence["companies"] = [first.name, second.name]
        fy = master("Fiscal Year", year=prefix + " FY2026", year_start_date="2026-01-01",
                    year_end_date="2026-12-31", companies=[{"company": first.name}, {"company": second.name}])
        evidence["fiscal_year"] = fy.name
        cg = master("Customer Group", customer_group_name=prefix + " Customers",
                    parent_customer_group="All Customer Groups", is_group=0)
        territory = master("Territory", territory_name=prefix + " Territory", parent_territory="All Territories", is_group=0)
        ig = master("Item Group", item_group_name=prefix + " Items", parent_item_group="All Item Groups", is_group=0)
        uom = master("UOM", uom_name=prefix + " Unit", must_be_whole_number=1)
        item = master("Item", item_code=prefix + " Service", item_name=prefix + " Service",
                      item_group=ig.name, stock_uom=uom.name, is_stock_item=0, is_sales_item=1)
        price_lists = {currency: master("Price List", price_list_name=prefix + " " + currency,
                                       currency=currency, selling=1, buying=0, enabled=1).name
                       for currency in ("USD", "EUR")}

        def customer(suffix, currency="USD", account=None):
            values = dict(customer_name=prefix + " " + suffix, customer_type="Individual",
                          customer_group=cg.name, territory=territory.name, default_currency=currency)
            if account:
                values["accounts"] = [{"company": first.name, "account": account}]
            return master("Customer", **values)

        party = customer("Customer")
        receivable = frappe.get_doc("Account", first.default_receivable_account)
        foreign_account = master("Account", account_name=prefix + " EUR Receivable",
                                 parent_account=receivable.parent_account, company=first.name,
                                 account_type="Receivable", account_currency="EUR", is_group=0)
        foreign_party = customer("EUR Customer", "EUR", foreign_account.name)
        pt = []
        for portion in (30, 50, 20):
            pt.append(master("Payment Term", payment_term_name=f"{prefix} {portion} Percent", invoice_portion=portion,
                             due_date_based_on="Day(s) after invoice date", credit_days=30))

        def invoice(label, amount, posting="2026-10-01", co=None, cust=None,
                    terms=False, currency="USD", rate=1, credit_against=None):
            co = co or first
            cust = cust or party
            credit = credit_against is not None
            doc = frappe.get_doc({
                "doctype": "Sales Invoice", "company": co.name, "customer": cust.name,
                "posting_date": posting, "set_posting_time": 1, "due_date": "2026-11-30",
                "currency": currency, "conversion_rate": rate, "selling_price_list": price_lists[currency],
                "price_list_currency": currency, "plc_conversion_rate": rate, "ignore_pricing_rule": 1,
                "debit_to": foreign_account.name if currency == "EUR" else co.default_receivable_account,
                "is_return": int(credit), "return_against": credit_against,
                "update_outstanding_for_self": 0, "update_stock": 0, "disable_rounded_total": 1,
                "cost_center": co.cost_center, "remarks": prefix + " " + label,
                "items": [{"item_code": item.name, "qty": -1 if credit else 1,
                           "rate": amount, "price_list_rate": amount, "uom": uom.name,
                           "conversion_factor": 1, "income_account": co.default_income_account,
                           "cost_center": co.cost_center}],
            })
            if terms:
                for term, portion, due in zip(pt, (30, 50, 20), ("2026-10-31", "2026-11-30", "2026-12-31")):
                    doc.append("payment_schedule", {"payment_term": term.name, "invoice_portion": portion,
                                                    "payment_amount": amount * portion / 100, "due_date": due})
            return submit(doc, label)

        def payment(inv, amount, posting, label):
            from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry
            doc = get_payment_entry("Sales Invoice", inv.name, bank_account=first.default_cash_account,
                                    party_amount=amount)
            doc.posting_date = posting
            doc.paid_amount = amount
            doc.received_amount = amount
            doc.references[0].allocated_amount = amount
            return submit(doc, label)

        partial = invoice("partial", 100)
        payment(partial, 40, "2026-10-15", "partial payment")
        credited = invoice("credit base", 200)
        credit = invoice("credit note", 30, "2026-10-20", credit_against=credited.name)
        cancelled = invoice("cancelled", 70)
        cancelled.cancel()
        backdated = invoice("backdated", 50, "2026-09-01")
        future_paid = invoice("after-as-of payment base", 90)
        payment(future_paid, 35, "2026-11-05", "after-as-of payment")
        future_invoice = invoice("after-as-of invoice", 80, "2026-11-05")
        terms_invoice = invoice("three payment terms", 120, terms=True)
        journal = submit(frappe.get_doc({"doctype": "Journal Entry", "voucher_type": "Journal Entry",
            "company": first.name, "posting_date": "2026-10-10", "user_remark": prefix,
            "accounts": [
                {"account": first.default_receivable_account, "party_type": "Customer", "party": party.name,
                 "debit_in_account_currency": 45, "credit_in_account_currency": 0},
                {"account": first.default_income_account, "credit_in_account_currency": 45,
                 "debit_in_account_currency": 0, "cost_center": first.cost_center},
            ]}), "journal receivable")
        foreign = invoice("EUR invoice fixture rate 2 USD per EUR", 25, cust=foreign_party, currency="EUR", rate=2)
        second_invoice = invoice("second company", 33, co=second)
        criterion("bounded controller submissions", len(evidence["documents"]) == 13,
                  {"submitted_financial_documents": len(evidence["documents"]), "limit": MAX_FINANCIAL_DOCUMENTS})
        evidence["fixture_exchange_rate"] = {"EUR_to_USD": 2, "meaning": "Synthetic explicit test rate; not market data"}

        from frappe.desk.query_report import run
        from erpnext.accounts.utils import get_currency_precision
        precision = get_currency_precision() or 2
        tolerance = 10 ** -precision
        evidence["currency_precision"] = precision
        evidence["monetary_tolerance"] = tolerance

        def near(actual, expected):
            return abs(float(actual or 0) - float(expected)) <= tolerance

        criterion("foreign invoice explicit base conversion", near(foreign.grand_total, 25)
                  and near(foreign.conversion_rate, 2) and near(foreign.base_grand_total, 50)
                  and foreign.currency == "EUR",
                  {"transaction_currency": foreign.currency, "grand_total": foreign.grand_total,
                   "conversion_rate": foreign.conversion_rate, "base_grand_total": foreign.base_grand_total})

        def report(co, payment_terms=False):
            filters = {"company": co.name, "report_date": AS_OF, "ageing_based_on": "Posting Date",
                       "calculate_ageing_with": "Report Date", "range": "30, 60, 90, 120",
                       "based_on_payment_terms": int(payment_terms), "group_by_party": 0,
                       "in_party_currency": 0, "show_remarks": 0, "show_future_payments": 0}
            result = run("Accounts Receivable", filters=filters, user=frappe.session.user,
                         ignore_prepared_report=True, are_default_filters=False)
            columns = result["columns"]
            fields = [column["fieldname"] for column in columns]
            detail, totals = [], []
            total_signatures_valid = True
            for index, row in enumerate(result["result"]):
                normalized = dict(zip(fields, row)) if isinstance(row, (list, tuple)) else dict(row)
                if normalized.get("voucher_no"):
                    detail.append(normalized)
                else:
                    totals.append(normalized)
                    # Native add_total_row appends a positional list after dict
                    # details. Reject unknown blank/subtotal rows, wrong shape,
                    # extra totals, or changed native identity/label signatures.
                    first_type = columns[0].get("fieldtype")
                    unlabeled = first_type in {"Currency", "Int", "Float", "Percent", "Date", "Datetime", "Time"}
                    expected_label = "" if unlabeled else frappe._("Total")
                    total_signatures_valid = total_signatures_valid and (
                        isinstance(row, list) and len(row) == len(fields)
                        and index == len(result["result"]) - 1
                        and result.get("add_total_row") == 1 and not result.get("skip_total_row")
                        and normalized.get(fields[0]) == expected_label
                        and all(not normalized.get(key) for key in ("voucher_type", "voucher_no", "party", "party_account"))
                        and normalized.get("currency") == "USD"
                    )
            signature = {
                "filters": filters, "columns": columns, "result_keys": sorted(result),
                "detail_count": len(detail), "native_total_count": len(totals),
                "add_total_row": result.get("add_total_row"), "skip_total_row": result.get("skip_total_row"),
                "row_keys": sorted(set().union(*(row.keys() for row in detail))) if detail else [],
                "detail_rows": detail, "native_total_rows": totals,
                "detail_totals": {field: sum(float(row.get(field) or 0) for row in detail) for field in FIELDS},
            }
            evidence["reports"].append(signature)
            criterion(f"{co.name} terms={payment_terms} monetary columns", all(field in fields for field in FIELDS), fields)
            criterion(f"{co.name} terms={payment_terms} detail company currency", all(row.get("currency") == "USD" for row in detail),
                      sorted({str(row.get("currency")) for row in detail}))
            criterion(f"{co.name} terms={payment_terms} native total identification", len(totals) == 1,
                      {"detail": len(detail), "native_total_rows": len(totals)})
            criterion(f"{co.name} terms={payment_terms} native total signature", total_signatures_valid,
                      "Single final positional native total; exact column count; expected label, blank voucher/party identity, USD")
            if totals:
                criterion(f"{co.name} terms={payment_terms} rollup parity",
                          all(near(totals[0].get(field), signature["detail_totals"][field]) for field in FIELDS),
                          {"detail_totals": signature["detail_totals"], "native_total": totals[0]})
            return detail

        rows = report(first)
        expected = {
            partial.name: (100, 40, 0, 60), credited.name: (200, 0, 30, 170),
            backdated.name: (50, 0, 0, 50), future_paid.name: (90, 0, 0, 90),
            terms_invoice.name: (120, 0, 0, 120), journal.name: (45, 0, 0, 45),
            foreign.name: (50, 0, 0, 50),
        }
        criterion("ungrouped row grain", len(rows) == len(expected) and len({r["voucher_no"] for r in rows}) == len(rows),
                  {"expected": len(expected), "actual": len(rows)})
        actual = {row["voucher_no"]: row for row in rows}
        criterion("exact included vouchers and exclusions", set(actual) == set(expected),
                  {"expected": sorted(expected), "actual": sorted(actual),
                   "excluded": [cancelled.name, credit.name, future_invoice.name, second_invoice.name]})
        for name, amounts in expected.items():
            criterion("amounts " + name, all(near(actual[name].get(k), v) for k, v in zip(FIELDS, amounts)),
                      {"expected": dict(zip(FIELDS, amounts)), "actual": {k: actual[name].get(k) for k in FIELDS}})
        criterion("known fixture detail totals", all(near(sum(float(r.get(k) or 0) for r in rows), v)
                  for k, v in zip(FIELDS, (655, 40, 30, 585))), "Expected invoiced=655 paid=40 credit=30 outstanding=585 USD")
        criterion("backdated ageing", near(actual[backdated.name].get("age"), 60), actual[backdated.name].get("age"))
        criterion("backdated ageing bucket", near(actual[backdated.name].get("range2"), 50)
                  and all(near(actual[backdated.name].get(f"range{i}"), 0) for i in (1, 3, 4, 5)),
                  {f"range{i}": actual[backdated.name].get(f"range{i}") for i in range(1, 6)})
        term_rows = report(first, payment_terms=True)
        split = [r for r in term_rows if r.get("voucher_no") == terms_invoice.name]
        criterion("payment term split and no double-count", len(split) == 3 and
                  all(near(sum(float(r.get(k) or 0) for r in split), v) for k, v in zip(FIELDS, (120, 0, 0, 120))),
                  {"row_count": len(split), "outstanding": [r.get("outstanding") for r in split]})
        criterion("payment-term report known totals", all(near(sum(float(r.get(k) or 0) for r in term_rows), v)
                  for k, v in zip(FIELDS, (655, 40, 30, 585))),
                  "Split report retains invoiced=655 paid=40 credit=30 outstanding=585 USD")
        second_rows = report(second)
        criterion("second-company isolation", len(second_rows) == 1 and second_rows[0].get("voucher_no") == second_invoice.name
                  and near(second_rows[0].get("outstanding"), 33), second_rows)
        evidence["status"] = "passed"
    except BaseException as exc:
        # Never serialize config, connection arguments, traceback locals or credentials.
        evidence["error"] = {"type": type(exc).__name__, "message": str(exc)[:2000]}
        evidence["criteria"].append({"criterion": "complete fixture qualification", "verdict": "fail",
                                     "evidence": type(exc).__name__ + ": " + str(exc)[:2000]})
    finally:
        signal.alarm(0)
        if connected:
            try:
                frappe.db.rollback()
                evidence["cleanup"] = "transaction rolled back; no fixture commit/deletion requested"
                if guarded and evidence.get("companies"):
                    survivors = [name for name in evidence["companies"] if frappe.db.exists("Company", name)]
                    evidence["rollback_company_survivors"] = survivors
                    if survivors:
                        evidence["status"] = "failed"
                        evidence["criteria"].append({"criterion": "rollback of owned companies", "verdict": "fail", "evidence": survivors})
                    else:
                        evidence["criteria"].append({"criterion": "rollback of owned companies", "verdict": "pass", "evidence": "Neither owned company remains"})
                    document_survivors = [row for row in evidence["documents"]
                                          if frappe.db.exists(row["doctype"], row["name"])]
                    evidence["rollback_financial_document_survivors"] = document_survivors
                    evidence["criteria"].append({"criterion": "rollback of exact financial documents",
                                                 "verdict": "fail" if document_survivors else "pass",
                                                 "evidence": document_survivors or "No submitted fixture financial document remains"})
                    if document_survivors:
                        evidence["status"] = "failed"
                    master_survivors = [row for row in evidence["masters"]
                                        if frappe.db.exists(row["doctype"], row["name"])]
                    evidence["rollback_created_master_survivors"] = master_survivors
                    evidence["criteria"].append({"criterion": "rollback of created fixture masters",
                                                 "verdict": "fail" if master_survivors else "pass",
                                                 "evidence": master_survivors or "No controller-created master remains"})
                    if master_survivors:
                        evidence["status"] = "failed"
            except Exception as exc:
                evidence["cleanup"] = "rollback check failed: " + type(exc).__name__
                evidence["status"] = "failed"
            frappe.destroy()
        evidence["elapsed_seconds"] = round(time.monotonic() - started, 3)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(evidence, indent=2, default=str) + "\n", encoding="utf-8")
        print(json.dumps({"status": evidence["status"], "result": str(output), "elapsed_seconds": evidence["elapsed_seconds"],
                          "financial_document_count": len(evidence["documents"]), "cleanup": evidence["cleanup"]}))
    return 0 if evidence["status"] == "passed" else 1


if __name__ == "__main__":
    sys.exit(main())
