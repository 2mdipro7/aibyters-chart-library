# Report and Insights adapter qualification

Status: implementation prerequisites under test. Accounts Receivable and Insights are **not available dashboard sources yet**. Existing DocType queries and operational metrics remain available. This records the inspected integration boundaries and the work required to enable trustworthy report sources.

## Accounts Receivable: first financial adapter

Use the official ERPNext Accounts Receivable report for one explicit company and reporting date, in company currency. Preserve its payment-ledger, credit, journal and ageing calculations. An invoice sum is not an equivalent calculation. Start with ungrouped voucher detail; payment-term splits and party-currency views require separate contracts.

The adapter contract must carry an ID and revision, report/source versions, the authenticated actor, company, as-of date, currency, date basis, precision, row grain, calculation definitions, execution timestamp and source references. Reject unknown inputs, unsupported versions, unrecognized row types and incomplete output. Detail, subtotal and total rows must be distinguished before summing. A reporting date is not a historical database snapshot: newly entered backdated postings can change a fresh result.

The official `frappe.desk.query_report.run` boundary checks report access, reference-DocType report permission and filter permissions. It also filters results using linked output fields. A wrapper must force the current actor, bypass prepared output, and prohibit caller-selected report names, modules, SQL, custom columns and identity overrides.

These native checks do not by themselves prove access to every contributing ledger entry, adjustment or sensitive field. In the inspected ERPNext build, Accounts Receivable calls `build_qb_match_conditions` for Payment Ledger Entry. That helper uses `build_match_conditions(..., as_condition=False)`, which returns native match filters; the inspected Frappe implementation appends custom permission-query conditions only in its `as_condition=True` branch. This is a constraint on our adapter's permission claim, not a finding about every report or upstream version.

Before enabling financial output, prove a reviewed permission profile for all contributing records and required fields, or implement verified contributor-level authorization. Unsupported relevant hooks, unknown dependencies and unreadable required fields must reject the whole request. Filtering an already-calculated total cannot repair unauthorized contributions. Administrator status does not override this app's field-privacy policy.

Execution needs a dedicated bounded job boundary: admission quotas, wall-clock and memory limits, cancellation and confirmed worker termination. A SQL statement timeout alone does not bound a Python report. Recheck access at admission, execution and release. Private exports must repeat the same authorized calculation and preserve the dashboard's result contract.

Required qualification covers partial payments, credits, cancellation, backdated transactions, later payments, journal receivables, payment terms, multiple companies and foreign-currency transactions. It also covers a denied contributing row, field restrictions, queued/delivery revocation, oversized output and worker failure. The [financial fixture harness](../tests/frappe_reports/README.md) records calculation checks separately from these still-required access and execution gates.

The first calculation run passed 36 assertions on ERPNext 15.109.1 as Administrator, including all listed transaction cases. Detail totals reconciled to 655 invoiced / 40 paid / 30 credit / 585 outstanding USD. With payment terms, the native `invoice_grand_total` display field repeated across rows and totaled 895; the correct additive `invoiced` field remained 655. This demonstrates why each adapter needs an explicit grain and approved additive fields. Restricted-user, bounded-job and delivery checks remain required before enabling the adapter.

## Insights: constrained optional integration

The inspected installation reports Insights **3.3.1**. It may contain local changes; it is not evidence of current upstream behavior. Git revision inspection was refused by the container's ownership protection, which was left unchanged. Relevant source hashes are recorded below.

The v3 `Insights Query` document offers a whitelisted `execute` method and a dependency graph. Execution returns SQL as well as columns and rows; an app adapter should expose approved business results and sanitized diagnostics only. Direct Python invocation needs explicit document and dependency access checks; it must not assume Desk dispatch has already checked access.

Insights implements team, workbook, query and table permissions. Its table path also applies table restrictions and optional Frappe user-permission queries. For local data, those queries are built using native `get_list(run=False)`; warehouse execution can semi-join permitted names. It would be incorrect to say Insights has no row permissions. Required field privacy, transitive dependencies and behavior under setting changes still need qualification for our contract.

The candidate first adapter accepts a reviewed, revision-pinned saved builder query with typed parameters and local live data. Initially allow only verified source/filter/select/rename/summarize/order/limit operations. Every dependency and field used in output, filtering, grouping, ordering or calculation belongs in a validated manifest. Reject unknown operations, dependency cycles and revision drift. SQL, code, custom operations, remote data, warehouse mode and joins/unions remain outside that initial scope.

The inspected query cache is keyed by compiled SQL and backend identity. Permission predicates may be part of that SQL; the absence of a literal user key does not establish a leak. `force` bypasses cache reads but still writes results. Fresh export, permission revocation and cache-write behavior need direct tests. Page-size limits and an optional native concurrency limiter do not establish whole-job resource bounds.

Keep `execution.insights_adapter=false` until these four tests pass:

1. Two users with disjoint record access, restricted fields and transitive queries receive only authorized results; unknown dependencies, settings changes and restricted calculations reject.
2. Independently known amounts reconcile, with defined null/empty behavior, correct rollups and separate currencies. Incomplete pagination cannot become a complete total.
3. Warm-cache retrieval and fresh exports enforce query, source and dashboard revocation and produce matching authorized values.
4. Expensive supported queries remain within measured wall-clock, memory, concurrency and output limits; cancellation terminates work, including on Frappe versions without the native limiter.

## Inspected source identities

The local code review used Frappe 15.109.0 and ERPNext 15.109.1. Paths below are relative to their respective upstream Python packages. These hashes identify inspected files, not an approved release or the entire installation.

| Source | SHA-256 |
| --- | --- |
| Frappe `desk/query_report.py` | `97e8995e5ca0dd58aaed77b2a6da2d92ff039ab35c0c7e175728816deb1bedcc` |
| Frappe `model/db_query.py` | `48fe1aecc0dc771f81a5dfabc61f96904d16d390af4302ded3db5a8606cc150b` |
| ERPNext `accounts/report/accounts_receivable/accounts_receivable.py` | `e0b11d7712fe1c5a6fe38a4d27e9469af671ca03d593dde1da409345c32b7cf0` |
| ERPNext `accounts/utils.py` | `3177ef1f74ced774ab4f9b80fab918cf84a2a164584aa4541f26bea7e2a3fec7` |
| Insights `insights/doctype/insights_query_v3/insights_query_v3.py` | `de9aa3ba8a512af5df6ad0964f533e38fe30a3d6bef77516fde1ffc82528d4d3` |
| Insights `insights/doctype/insights_data_source_v3/ibis_utils.py` | `836b8f41278712c36c7adb179fda2043d4afd165eac3ccfe6b721c7ff1545d5e` |
| Insights `insights/doctype/insights_table_v3/insights_table_v3.py` | `52a0a69410c51d9bd4e28355a22c4222d9abcd359567ff2aee18d428530c1d06` |
| Insights `permissions.py` | `de7d8b0f0c1380f1ef3e7a405f3d1cb05c635a2fb6ff2403ca3bf7ce4e6c593f` |
