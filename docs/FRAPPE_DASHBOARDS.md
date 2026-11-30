# Build a dashboard with your Frappe data

Open **AI Byters Charts → Dashboard Builder**, or `/app/aibyters-dashboard-builder`. You can select sources, map fields, summarize records and arrange panels without writing code. The builder is included in both plans; chart availability follows the 25 Free / 44 Premium catalog.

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
| Violin or box plot · Premium | Individual measurements mapped to Group and Value; preserve observations rather than pre-averaging them |
| Volcano · Premium | Signed log₂ effect and nonnegative −log₁₀ adjusted-p values. Thresholds use those same transformed units; the builder does not run statistical tests or transform raw p-values |
| Control chart · Premium | Ordered observation field and numeric Value, plus established mean, lower and upper control limits. Supply limits appropriate to your process |

## Customize and save

Set the dashboard title, description and light/dark theme. Each panel has width, height, color, legend and number-format controls. Supported chart-specific controls include histogram bins, control limits, volcano thresholds, violin bandwidth, gauge bounds and line curves. Use the arrow buttons to reorder panels, or duplicate and remove them.

Click **Save dashboard**, then **View dashboard** for the full-width view. The saved URL can be bookmarked. Reopening it queries current source records automatically; **Refresh data** queries them again. Save pending edits before refreshing. Data does not refresh on a timer.

The saved document stores configuration only. Ordinary Desk users can access their own dashboards; System Managers can manage all dashboards. Every preview, save and refresh checks current source permissions and chart entitlement. A dashboard never grants access to its underlying DocTypes. If another session changes the saved configuration, reload it before saving or deleting to avoid overwriting that change.

## Bounds and troubleshooting

| Limit | Behavior |
| --- | --- |
| 12 panels per dashboard | Remove a panel before adding another |
| 2 groups, 4 measures, 20 filters per panel | Simplify the query or split it across panels |
| 5,000 matching source records for a summary | Queries above the limit fail with a request to narrow filters; partial totals are never presented as complete |
| 1,000 individual records, sometimes fewer for a chart | Extra records trigger a truncation warning; refine filters for complete coverage |
| 64 KiB saved configuration / per-panel result | Large raw results are trimmed with a warning; oversized summaries fail |
| One source DocType per panel | Joins, child-table traversal, Script Reports, custom SQL and formulas are not supported |

Source records are selected in name order. Date groups are sorted chronologically. Null measurements are excluded from numeric summaries: empty count and sum are zero, while empty average/minimum/maximum are null. A chart requiring one row needs exactly one matching raw record or one summary row.

If a chart becomes unavailable, check the user's source permissions and the site's plan. A removed field requires remapping the panel. An error on one saved panel does not prevent other panels from refreshing. This release does not provide shared dashboard editing, cross-panel filters or automatic joins.

## Developer API

Use Frappe's authenticated session/CSRF or an authorized API user. Methods use `/api/method/aibyters_charts.dashboard_api.`:

| Method | Arguments / result |
| --- | --- |
| `list_dashboards` | Accessible dashboard names, titles and modification timestamps |
| `get_dashboard` | `name` → configuration and `modified` |
| `save_dashboard` · POST | `config`; for updates also `name` and latest `modified`. Omit optional arguments on create |
| `delete_dashboard` · POST | `name`, latest `modified` |
| `preview_panel` · POST | `panel` → validated spec, frame, warnings and source row count |
| `run_dashboard` | `name` → current configuration, timestamp and independent panel results/errors |

Use the existing `aibyters_charts.api.get_catalog`, `list_sources` and `get_fields` methods for discovery. The configuration types live in `aibyters_charts/frontend/dashboard-types.ts`; server validation in `dashboard_api.py` is authoritative. Requests accept structured bindings and the documented appearance controls, never executable code or caller-supplied permission flags.

Each panel performs a bounded permission-filtered `frappe.get_list` query. Aggregation over N records and M measures takes O(N × M + G log G), where G is the number of groups; M is capped at four and N at 5,000. Panels execute sequentially with independent errors. Database permission predicates and chart rendering have their own costs; these limits are not a latency guarantee or a load-test result.
