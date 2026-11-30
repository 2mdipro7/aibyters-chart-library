# Build a dashboard with your Frappe data

Open **AI Byters Charts → Dashboard Builder**, or `/app/aibyters-dashboard-builder`. You can select sources, map fields, summarize records and arrange panels without writing code. The builder is included in both plans; chart availability follows the 28 Free / 41 Premium catalog.

## Start from an operational workflow

Choose **Start a workflow** to prepare a six-panel draft with current data. Task operations uses readable ToDo records. Membership and KYC appears when the required Credit Union Member fields are readable. Selecting a workflow does not save a document or share data; review the panels, then choose **Save dashboard**.

Each defined metric carries its version, unit, document grain, date basis, required filters and reconciliation reference. Expand **Inspect data** to see them. The task and membership definitions count operational records; they are not accounting-report metrics. Native source permissions still apply, and extra panel/dashboard filters narrow the result.

Changing the source, calculation or required predicates while keeping the metric identity is rejected. Choose **Use custom calculation** in the panel settings to detach the definition and make an arbitrary calculation. Appearance, grouping and additional filters remain customizable. Financial-report metrics require separate domain reconciliation and are not supplied by these workflows.

## Start with a layout

Choose **New** for a blank canvas, or select Executive, Operations, Research, Risk or Quality under **Start from a template**. Each Dashboard Examples page also has **Build with my data**.

Templates supply panel names, chart types and widths. They start unbound: choose your own DocTypes and fields for every panel. Example values never become your business data. A template containing Premium charts needs Premium for those panels, or you can replace them with Free chart types.

## Connect a panel

1. Click **Add panel**, give it a title and choose its chart type.
2. Select a **Source DocType**. The list contains sources your current account can read. Password, hidden and higher-permission-level fields are excluded.
3. Choose **Individual records** or **Summarize records**.
4. Map the displayed chart roles to source fields. Numeric roles offer numeric fields. Hold Ctrl or Command to select several fields in a multi-select role.
5. Add filters and click **Preview panel**. Filter values follow the source field type; `in` and `not in` accept comma-separated values.

In **Summarize records**, add up to two groups and four measures. Count counts records; sum, average, minimum and maximum use a numeric field. Date and Datetime groups can be bucketed by day, month or year. Map the resulting groups and measures to chart roles.

For example, a regional revenue bar chart uses a readable sales DocType, a region group and a sum of its revenue field. Map **Category** to the region group and **Value** to the sum. Apply a status filter if the chart should include only approved records. The builder sums the selected field exactly as stored; it does not calculate ERPNext accounting rules, convert currencies or infer which records belong in a business metric.

## Choose the right fields

| Chart | Source and setup |
| --- | --- |
| Revenue metric | Summarize records, sum a numeric revenue field, map Value to the measure |
| Monthly revenue line | Group a date field by month, sum revenue, map date group and value measure |
| Risk matrix · Free | Individual records with Name, Likelihood and Impact; map a short unique ID when available. Use the chart's 1–5 risk scale |
| Histogram · Free | Individual numeric measurements mapped to Value; set the number of bins |
| Violin or box plot · Free | Individual measurements mapped to Group and Value; preserve observations rather than pre-averaging them |
| Volcano · Premium | Signed log₂ effect and nonnegative −log₁₀ adjusted-p values. Thresholds use those same transformed units; the builder does not run statistical tests or transform raw p-values |
| Control chart · Free | Ordered observation field and numeric Value, plus established mean, lower and upper control limits. Supply limits appropriate to your process |

## Customize and save

Set the dashboard title, description and light/dark theme. Each panel has width, height, color, legend and number-format controls. Supported chart-specific controls include histogram bins, control limits, volcano thresholds, violin bandwidth, gauge bounds and line curves. Use the arrow buttons to reorder panels, or duplicate and remove them.

Click **Save dashboard**, then **View dashboard** for the full-width view. The saved URL can be bookmarked. Reopening it queries current source records automatically; **Refresh data** queries them again. Save pending edits before refreshing. Data does not refresh on a timer.

The saved document stores configuration only. Owners and System Managers manage dashboard access; enabled System Users can receive View or Edit access. Editors may change configuration, but cannot change ownership, grant access or delete someone else's dashboard. Native dashboard DocShare is blocked. Every preview, save and refresh checks current source permissions and chart entitlement. A dashboard never grants access to its underlying DocTypes. If another session changes configuration or sharing, reload before saving or deleting. The access dialog lists recent configuration revision metadata without exposing old configuration values.

## Dashboard filters and data inspection

Map each panel's Company, Branch and Date fields before using the corresponding dashboard filter. Active filters require a mapping on every panel; an unmapped panel fails visibly. Date endpoints are inclusive: a Datetime end date includes that whole calendar day in the source's stored date convention. Document the chosen date basis in each panel description. Company/branch matching uses the mapped field value exactly; it does not infer linked fields or expand permission scope.

Editors save filter defaults with the dashboard. Viewers apply temporary runtime values. Filter changes clear earlier results until refresh. Changing only filters can refresh a saved dashboard without saving the new defaults; other configuration edits must be saved first. Refresh loads panels sequentially with visible progress. Cancel clears partial results and stops later requests; an in-flight query may finish within its database deadline. The last fully successful refresh time remains visible.

Expand **Inspect data** for a keyboard-accessible table and CSV download of the returned frame. CSV text that could be interpreted as a spreadsheet formula is escaped. The download retains response truncation limits and does not fetch additional rows. Mixed currencies or unrelated units must be separated; arbitrary field sums are not reviewed accounting metrics.

## Bounds and troubleshooting

| Limit | Behavior |
| --- | --- |
| 12 panels per dashboard | Remove a panel before adding another |
| 2 groups, 4 measures, 20 filters per panel | Simplify the query or split it across panels |
| Ten-second database statement deadline for dashboard queries | Summary source cardinality is not capped at 5,000; refine filters/indexes when a query times out |
| Complete summary output bounded by the chart row limit (at most 1,000) | Extra groups cause an error; partial totals are never presented as complete |
| 1,000 individual records, sometimes fewer for a chart | Extra records trigger a truncation warning; refine filters for complete coverage |
| 64 KiB saved configuration / per-panel result | Large raw results are trimmed with a warning; oversized summaries fail |
| One source DocType per panel | Joins, child-table traversal, Script Reports, custom SQL and formulas are not supported |

Source records are selected in name order. Date groups are sorted chronologically. Null measurements are excluded from numeric summaries: empty count and sum are zero, while empty average/minimum/maximum are null. A chart requiring one row needs exactly one matching raw record or one summary row.

If a chart becomes unavailable, check the user's source permissions and the site's plan. A removed, masked or restricted field requires remapping the panel. Ordinary validation/query errors affect individual panels; access or definition invalidation stops progressive refresh and clears all partial values. Automatic joins, persistent background jobs and report adapters remain outside the current implementation.

## Developer API

Use Frappe's authenticated session/CSRF or an authorized API user. Methods use `/api/method/aibyters_charts.dashboard_api.`:

| Method | Arguments / result |
| --- | --- |
| `list_dashboards` | Accessible dashboard names, titles and modification timestamps |
| `get_dashboard` | `name` → configuration and `modified` |
| `save_dashboard` · POST | `config`; for updates also `name` and latest `modified`. Omit optional arguments on create |
| `delete_dashboard` · POST | `name`, latest `modified` |
| `preview_panel` · POST | `panel`, optional `context` → validated spec, frame, warnings, metadata and source row count |
| `run_dashboard` | `name`, optional `context` overriding saved defaults → configuration, timestamp and independent panel results/errors |
| `run_panel` · POST | `name`, `panel_id`, `modified`, optional `context` → one fresh result or typed error/invalidation; used for progressive refresh |

Use the existing `aibyters_charts.api.get_catalog`, `list_sources` and `get_fields` methods for discovery. The configuration types live in `aibyters_charts/frontend/dashboard-types.ts`; server validation in `dashboard_api.py` is authoritative. Requests accept structured bindings and the documented appearance controls, never executable code or caller-supplied permission flags.

Context is `{company?, branch?, from_date?, to_date?}` and each panel binds source fields using `context_fields: {company?, branch?, date?}`. Dates use `YYYY-MM-DD`. Unknown properties, reversed dates and unsupported field types are rejected. Result metadata includes the source DocType, applied filters/context, query engine, timestamp and completeness.

Sharing methods use `/api/method/aibyters_charts.sharing_api.`: `get_access(name)`, `list_revisions(name)` and POST `set_access(name, user, access, modified)`. Access is `view`, `edit` or `remove`; pass the latest dashboard timestamp. No caller-supplied owner or permissions flag is accepted.

Metric methods use `/api/method/aibyters_charts.metric_api.`: `list_metrics()`, `list_workflows()`, `prepare_workflow(workflow)` and POST `preview_workflow(workflow)`. Workflow IDs are `tasks` and `credit_union_members`; discovery returns only currently readable prerequisites. Preparation returns a validated configuration; preview adds current panel results. Neither saves or publishes. Defined panels store `metric: {id, version}`; result definitions are supplied by the server at `metadata.metric`. Definitions are server-owned and accept no caller SQL or import paths.

Each panel uses native permission-filtered `frappe.get_list`. Summary aggregation runs in the database; Python memory scales with bounded groups, not the number of matching source records. Database work depends on indexes, permission predicates and the query plan, so it is not constant time. Panels execute sequentially. Statement and response limits are safeguards, not measured latency guarantees.

See the [agent contract](FRAPPE_AGENT_CONTRACT.md) for capability discovery, template validation, progressive response codes and complete stateless report snapshots. Saved dashboards also offer an optional [queued document export workflow](FRAPPE_EXPORTS.md), with private storage and fresh authorization checks before download.
