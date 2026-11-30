# Isolated Accounts Receivable qualification

`qualify_receivables.py` creates a small, deterministic fixture set through ERPNext
document controllers, invokes Frappe's native `frappe.desk.query_report.run` as
Administrator, and rolls the transaction back. It does not invoke the broad
ERPNext test bootstrap. It does not insert GL or Payment Ledger rows directly,
commit fixtures, clear existing entries, or delete the site/database.

On a fresh site, it creates only missing `Customer` Party Type (Receivable),
`Transit` Warehouse Type and the three customer-group/territory/item-group tree
roots required by the controllers. These
minimal baseline documents and all uniquely named fixture masters are included
in the rollback checks. It does not run Setup Wizard or install all its fixtures.

This harness is intentionally locked to the owned site
`ab-chart-financial-b8e9d240.localhost`, database `abcf_b8e9d240`. It refuses to
connect unless its private provisioning manifest has `status=ready` and the exact
site/database/owned path. Before writes it checks `allow_tests` and site config
`aibyters_financial_fixture_token=b8e9d240`, confirms the connected database,
and refuses existing fixture companies. It never uses or emits the private
manifest's Administrator credential. `dev.localhost` is outside its allowed scope.

After the site owner has completed provisioning and marked it ready, copy the
script into the container and execute it using the existing bench Python:

```powershell
docker cp tests/frappe_reports/qualify_receivables.py docker-backend-1:/tmp/aibyters-qualify-receivables.py
docker exec -w /workspace/frappe-bench/sites docker-backend-1 /workspace/frappe-bench/env/bin/python /tmp/aibyters-qualify-receivables.py --site ab-chart-financial-b8e9d240.localhost --result /tmp/aibyters-financial-b8e9d240/receivables-result.json
```

The internal alarm bounds execution to 180 seconds and submission is capped at
30 financial documents (planned set: 13). Run as Docker's existing default
`frappe` user; do not alter permissions, install dependencies, change credentials,
or use a different site to recover an error. A nonzero exit means qualification
failed; inspect the JSON's criterion evidence. A timeout or controller failure
must be investigated before retrying. Do not assume a successful process exit
means independent lead acceptance.

Expected standard company-currency result at **2026-10-31**, using Posting Date
ageing calculated at the report date, with grouping and payment-term splitting
disabled:

| Fixture | Invoiced USD | Paid USD | Credit USD | Outstanding USD |
| --- | ---: | ---: | ---: | ---: |
| Partial payment | 100 | 40 | 0 | 60 |
| Invoice with credit note | 200 | 0 | 30 | 170 |
| Backdated invoice (60 days old) | 50 | 0 | 0 | 50 |
| Invoice paid 35 after as-of date | 90 | 0 | 0 | 90 |
| Invoice with three payment terms | 120 | 0 | 0 | 120 |
| Journal receivable | 45 | 0 | 0 | 45 |
| EUR 25 invoice, synthetic explicit rate 2 USD/EUR | 50 | 0 | 0 | 50 |
| **Detail total** | **655** | **40** | **30** | **585** |

The cancelled invoice (70), after-as-of invoice (80), and second-company invoice
(33) must not appear in the first company's report. The second company's report
must contain only its 33 invoice. A separate payment-term report verifies that
the 120 invoice becomes three rows totalling 120, avoiding a repeated invoice
grand total. Native total rows are classified separately from voucher detail;
the single final positional row must match the native column count, label and
blank voucher/party identity signature. Its sums are checked and never added to
detail sums a second time. Every detail row must be USD; the foreign invoice's
controller-calculated base total must be 50. The backdated invoice must be age
60 with 50 in the 31–60 day bucket and zero in the other buckets.

The JSON evidence records versions, report source SHA-256 values, exact filters,
columns, output keys, row grain, detail/native-total rows, currency precision and
tolerance, fixture document IDs, each assertion, elapsed time and rollback status.
The rollback check verifies the owned companies, exact submitted financial
documents and explicitly created fixture masters no longer exist. Controller
cache effects or external side effects are not independently qualified. The
harness creates no background jobs intentionally and uses no market-rate API.

This qualifies a bounded fixture set on one ERPNext/Frappe version as one actor.
It does **not** establish restricted-user permission parity, adapter correctness,
production correctness, grouping behavior, party-currency display, revaluations,
multi-party totals, pagination, concurrent writes or other versions. Those remain
separate required work for an eventual permission-safe adapter.

The 2026-12-01 qualification run on Frappe **15.109.0** / ERPNext **15.109.1**
passed **36/36 assertions** in **77.808 seconds**, submitting 13 financial
documents. Standard report: 7 detail rows plus one native total. Payment-term
report: 9 detail rows plus one native total; the 120 invoice split into 36/60/24.
Second company: one detail row plus one native total. Currency precision was 2,
with a 0.01 monetary tolerance. Both owned companies, all 13 submitted documents,
and all 21 explicitly created masters were absent after rollback.

The payment-term report's native total for `invoice_grand_total` was **895**,
because that display field repeats the invoice grand total across terms. It must
not be used as the aggregate invoiced amount; the `invoiced` total was **655**.

Private evidence in the workspace is
`visual/enterprise-plan/financial-receivables-result-03.private.json`. It includes
the exact report schema and source hashes. Earlier results `01` and `02` retain
the initial fresh-site dependency failures (missing Transit Warehouse Type,
then missing Customer Party Type mapping). Those were inspected before bounded
retries; the second run also verified rollback of its 10 submitted documents.
The final harness source passed native Python's in-memory syntax compilation.
No broader suite was run for this harness.
