# AI Byters Charts: enterprise and community roadmap

Research date: 30 November 2026. Audience: business teams first; Frappe developers and implementation partners second. Status: proposed plan, not a delivery commitment or a claim that these features already exist.

**Recommendation: build the easiest way for a business team to turn trusted Frappe data into a useful operational dashboard and a polished management report.** Success means someone understands a problem, opens the relevant records, takes an action and shares a credible result. The chart library supplies the visual quality; Frappe supplies the business context.

## What the research changes

Frappe's 18 November release introduced Insights dashboards directly into ERPNext and HR, including standard dashboards, richer visualizations and document drill-downs. Native placement and chart variety are therefore established expectations. [Frappe release announcement](https://frappe.io/blog/product-updates/announcing-framework-erpnext-and-frappe-hr-v1660).

Insights already documents joins, calculated columns, shared filters and embedding. Our integration should reuse those capabilities where practical. A supported Insights adapter is a research task, not an established capability of this app. [Query operations](https://docs.frappe.io/insights/querying/operations), [dashboard documentation](https://docs.frappe.io/insights/workbooks/dashboards).

Frappe's published updates also describe ready-made cash/receivables, sales, purchasing and inventory templates; dashboard role controls; and Flow tools and agents supplied by apps. Generic business packs and an AI chat interface alone would offer limited differentiation. [Frappe product updates](https://frappe.io/product-updates).

Community evidence suggests specific problems worth testing:

| Evidence | What it supports | Limitation |
| --- | --- | --- |
| [Report-to-chart question](https://discuss.frappe.io/t/dashboard-charts-using-frappe-report/124163), May 2024 with October 2025 follow-up | Reusing an existing report can confuse users | Historical, version-specific experience; suggested workaround unverified |
| [Required dashboard filters](https://github.com/frappe/insights/issues/1500), October 2026, open when checked | Some dashboards need mandatory context to prevent misleading combinations | One host-monitoring request, not evidence of market size |
| [Dashboard presentation discussion](https://github.com/frappe/insights/discussions/429), January 2025 with October 2026 reply | Branded layouts and printable outputs have concrete use cases | Community guidance does not establish every current export limitation |
| [Custom-role chart access](https://discuss.frappe.io/t/no-permitted-charts/156396), November 2025 | Clear permission diagnostics could reduce support work | No current defect reproduced |
| [Installation dependency issue](https://discuss.frappe.io/t/cannot-get-install-insights-app-in-my-current-setup/165920), November 2026 | Preflight checks and dependency guidance matter | Resolved environment issue, not a general failure of Insights |

These are product hypotheses, not validated willingness to pay. Resolved issues must not become marketing claims: precise datetime filtering was released in Insights 3.50, for example. [Issue and resolution](https://github.com/frappe/insights/issues/1501).

## Where our app stands

The `frappe-marketplace` baseline at `aa5ee77` provides 69 chart kinds, a 25 Free / 44 Premium catalog, five example dashboards, a no-code builder, raw and grouped DocType queries, saved configurations, permission checks and signed entitlements. The local validation record covers Frappe 16.61.0, real Bench tests and browser checks. It does not establish production scale, customer-specific accounting correctness or enterprise certification. See [validation](FRAPPE_VALIDATION.md) and [builder contract](FRAPPE_DASHBOARDS.md).

Current summaries reject more than 5,000 matching source records; raw results warn when truncated. This is a useful correctness safeguard. Panels run sequentially and aggregate in Python. There are no joins, Script Report sources, shared dashboard editing or cross-panel filters. Upgrade testing on populated sites, billing provisioning and Marketplace publication remain outstanding.

The core library has Word, PDF, PowerPoint and Excel export capabilities. The Frappe app still needs a deployed export workflow. Office charts are embedded images, with editable surrounding document content or spreadsheet cells; native editable Office charts are not promised. General agent interfaces also need host integration. A working library capability does not imply a turnkey Frappe feature.

## Prioritized product backlog

| Priority | Deliverable | Business outcome | Acceptance gate |
| --- | --- | --- | --- |
| P0 | Verified metric definitions and source reconciliation | Users can explain and trust a number | Selected metrics match authoritative ERPNext reports for every agreed fixture |
| P0 | Company/date context, viewer/editor access and permission diagnostics | Teams share useful dashboards safely | Direct API, UI, export and background-job role matrix passes |
| P0 | Guided setup for one complete workflow | A nontechnical operator gets useful results quickly | Four of five pilot users reach a correct standard dashboard in ten minutes after installation |
| P0 | Scalable query execution and visible data freshness | Refresh remains dependable as data grows | Published workload benchmark meets agreed targets; oversized requests have a clear bounded outcome |
| P1 | Consistent visual design and management report packs | The same analysis works in meetings and documents | Screen and exported snapshots reconcile; representative layouts pass visual review |
| P1 | Report adapters, versioned templates and Flow integration | Partners and agents extend the product predictably | A partner builds one custom pack using documented extension points |
| P0 for launch | Upgrade qualification, support process and Marketplace package | Sites can install, upgrade and recover confidently | Release checklist passes on clean and populated test sites |

### 1. Make the numbers explainable

Introduce a small metric registry: identifier, business definition, source, grain, unit, currency, date basis, company scope, document-status rules, calculation version and reconciliation reference. Every panel should expose its filters, refresh time, coverage warnings and source records/report.

Ship reviewed metrics for the first workflow. Keep arbitrary DocType field aggregation available as a clearly described calculation. For example, receivables require the accounting report's payment-ledger and ageing rules; summing invoice amounts is not equivalent. [ERPNext receivables/payables documentation](https://docs.frappe.io/erpnext/accounts-receivable-and-payable).

Build fixtures for partial payments, credits, cancelled records, backdated transactions, multiple companies/currencies, nulls and timezone boundaries. Reconcile using the same report date, permissions and filters, with explicit currency-precision tolerances. Display mixed units separately unless a reviewed conversion is supplied. Preserve the existing refusal to show incomplete summaries.

### 2. Turn a dashboard into a usable business workflow

Start with one workflow validated by three business teams and two implementation partners. Compare the entire task with their stock ERPNext/Insights setup before choosing it.

A candidate is a **collections review**: select company and reporting date, see overdue exposure and payment patterns, inspect an exception, open the underlying invoice, assign follow-up through existing Frappe facilities and generate the weekly review pack. Insights already has collections views; the pilot must demonstrate added value in setup, traceability, follow-through or reporting effort.

Manufacturing quality or supplier delivery reliability are alternatives if partners demonstrate a stronger recurring need. Do not launch five industry packs simultaneously.

Provide a goal-based setup wizard, readable business labels, field suggestions, required filters, global date/company controls and useful empty/error states. Include a preview of who can access the dashboard. Dashboard sharing must never grant source-data access. Record edits, configuration versions and publishing changes. Document links remain permission checked; changes to business records require their normal Frappe permissions and an explicit action.

### 3. Raise visual quality systematically

Create a shared design standard for dashboard cards, typography, spacing, legends, semantic colors, units, loading states and responsive layouts. Add coordinated filtering, drill-downs, comparisons, reference bands, annotations and presentation mode. Reserve animation for meaningful transitions and respect reduced-motion settings.

Use specialist charts where their data supports the decision:

| Business question | Candidate visual | Required interpretation safeguard |
| --- | --- | --- |
| Which suppliers have inconsistent delivery? | Violin/box plot with ordered observations | Show sample count and units; do not hide small samples |
| Is process variation changing? | Control chart | Explain how control limits were established |
| Which issues need review? | Risk matrix | Label the scoring rubric; ordinal scores are not measured probabilities |
| What drove the change? | Waterfall or Sankey | Reconcile components and totals |
| Where are facilities or delivery concentrations? | Map with meaningful sizes/colors | Require valid geography, disclose missing locations and map dependencies |
| Which experimental effects merit investigation? | Volcano chart | Require valid effect estimates and statistical significance inputs; never manufacture p-values from ordinary ERP totals |

Target WCAG 2.2 AA for the interface, with keyboard navigation, focus handling, adequate contrast, text alternatives and accessible data tables. Test with assistive technology; automated checks alone do not establish conformance. [W3C accessibility reference](https://www.w3.org/WAI/WCAG22/quickref/).

Build report packs from one versioned result snapshot carrying filters, units, timestamps and metric definitions. Keep labels legible, prevent clipped charts, control page breaks and repeat table headings. Verify long names, empty states, negative values, narrow screens and multilingual text. A report pack should contain substantive analysis; the previously removed generic conceptual diagrams remain excluded.

Deploy document rendering as an optional, documented worker. Check Frappe Cloud hosting constraints before choosing its runtime; offer a self-hosted option. Scheduled distribution must recheck recipient permissions, protect stored artifacts and define retention. Basic dashboards must work without an AI subscription or remote rendering service.

### 4. Make scale a measured property

The current aggregation cost is approximately O(N × M + G log G), excluding database and rendering work; M is capped at four. Sequential panels repeat query/setup costs. Increasing the 5,000-row limit alone is not a scale strategy. Large ERPNext stock reports themselves use prepared/background execution. [Current implementation contract](FRAPPE_DASHBOARDS.md), [ERPNext large-report guidance](https://docs.frappe.io/erpnext/stock-balance-or-stock-ageing-report-fails-with-an-error).

Add permission-preserving database aggregation for supported simple queries; allow reviewed report adapters for business calculations. Investigate an optional Insights adapter for complex analysis. Reject unsupported sources clearly. Avoid arbitrary SQL, executable expressions or permission-bypassing query shortcuts in the business-user interface.

Use asynchronous jobs for expensive work, with deduplication, deadlines, cancellation, bounded retries and per-site concurrency controls. Cache by site, user/permission context, normalized query, metric revision and data revision. Permission changes must invalidate access; recheck authorization at execution and delivery, including cached results. Show last successful refresh, stale status and progress.

Load chart engines only when needed. Profile the builder separately from renderer size; defer optional 3D, geospatial and layout engines until used. Benchmark chart families independently: distributions, dense scatterplots, networks and maps have different costs. Preserve statistical meaning when sampling or summarizing and disclose it.

Proposed initial benchmark: six panels, 100,000 indexed business records, 20 concurrent users on a named 4-vCPU/8-GB server. Aim for p95 full refresh below two seconds with a valid warm cache and five seconds for common uncached aggregate queries. Treat expensive report jobs separately. Stress one million rows for bounded memory and correct asynchronous/error behavior. These are targets to calibrate in the first sprint, not measured results or universal performance promises.

### 5. Make developers and agents productive

Keep the core chart specification portable across web apps, desktop WebViews and document renderers. Add a capability catalog covering chart fields, units, appearance controls, interactions, export support, cost limits and examples. Support theme tokens plus a validated advanced configuration path; reject unsupported settings with actionable errors.

Version the dashboard/template schema, metric registry and data-adapter contract. Provide Python adapter examples, typed client helpers, migration guidance and a template validator. An implementer should be able to import a pack, map its fields, see missing prerequisites and preview permission behavior without editing application code.

For Frappe AI, expose a small Flow integration: discover allowed metrics, recommend a compatible chart, preview a dashboard and prepare a report. Existing authenticated endpoints remain useful to other agents. Require explicit confirmation for publishing/sharing or business-record changes; use narrowly scoped identities for unattended work. Values come from approved calculations, and suggestions retain source references. Flow is optional and must be feature/version detected. These integrations are proposed, not already shipped. [Frappe app-supplied Flow tools](https://frappe.io/product-updates).

Begin the report/Insights adapter work with a two-day feasibility spike. Verify public extension points, permission propagation, version support and deployment constraints. If a stable boundary is unavailable, keep it experimental and ship the verified DocType/report path first.

## Free, Premium and community adoption

Make Free useful for a whole small team: builder, ordinary sharing, core filters, traceability, data export and permission controls. Risk matrix and histogram are already Free. Recommend moving box plot, violin and control charts into Free as well; that would make 28 Free and 41 Premium if the rest of the catalog stays unchanged. This is a proposed tier change, not an implemented one.

Test Premium value around maintained industry packs, sophisticated report assembly, managed scheduled delivery, approval workflows, onboarding and contractual support. Keep correctness, security fixes and essential accessibility available to everyone. Separate the optional paid product/service offering from the existing MIT source license; preserve existing code rights. Resolve the superseded pricing document and publish one current, unambiguous packaging page before launch. Prices and willingness to pay remain unvalidated.

Create a runnable sample site, a three-minute real workflow demonstration, actual Frappe screenshots and a ten-minute installation guide. Provide SECURITY.md, CONTRIBUTING.md, a support/version policy, issue templates, a public roadmap and documented extension examples. Offer partners a repeatable way to ship their own templates. Propose narrowly scoped upstream fixes or integration improvements when they benefit Frappe generally.

Use opt-in pilots and feedback; no outreach has been performed as part of this research. Publish measured results and case studies only with the participating organization's permission. Do not collect customer rows in product telemetry.

## Delivery sequence and ownership

Planning envelope: approximately 12 weeks after staffing and pilot access are available, with one Frappe/backend engineer, one frontend/data-visualization engineer, shared QA/design and an ERPNext functional expert. Re-estimate after the first two weeks. Marketplace review timing and external security review are separate dependencies.

| Window | Main work | Accountable role | Exit decision |
| --- | --- | --- | --- |
| Weeks 1–2 | Interview pilots; compare current Insights; choose workflow; metric fixtures; adapter spike; baseline timings | Product lead + functional expert, supported by both engineers | A recurring benefit beyond existing tools is demonstrated; scope and benchmark agreed |
| Weeks 3–5 | Metric registry, reconciliation, shared context/access, source diagnostics, scalable query prototype | Backend engineer + QA | All agreed metric/permission fixtures pass; architecture supports the pilot dataset |
| Weeks 6–8 | Guided workflow, cohesive design, drill/actions, accessible interactions, report snapshot/export path | Frontend engineer + designer, backend support | Business-user task test passes; report totals equal screen totals |
| Weeks 9–10 | Load work, cache/job authorization, populated upgrades/restore, optional Flow adapter, partner extension example | Backend engineer + QA | Performance/lifecycle gates pass; optional integrations degrade safely |
| Weeks 11–12 | Four-week pilot evidence review, defects, documentation, support and Marketplace preparation | Product lead + release owner | Release candidate meets gates; otherwise extend pilot before a general launch |

Start the four-week adoption pilot as soon as the workflow is stable around week seven. Security and accessibility checks run throughout. Defer optional Flow/Insights integration or a second workflow if it threatens correctness and release qualification.

## Release gates

| Area | Evidence required before a general-release claim |
| --- | --- |
| Accuracy | Reconciliation suite for every shipped business metric; coverage, units and dates visible; no silent partial totals |
| Access | Zero unauthorized disclosures across direct API/UI, role/company restrictions, sharing, caches, jobs and exported artifacts; test permission revocation during a job |
| Reliability | Published benchmark; bounded resource use; cancellation/retry recovery; diagnostics with no sensitive row contents |
| Compatibility | Named supported Frappe versions; clean install and populated-site upgrade from the previous release; backup/restore recovery tested. Current v16 testing does not establish v15 support |
| Usability | Four of five operators complete the standard setup/interpretation task; one partner imports a custom report workflow within 30 minutes |
| Visual quality | Reviewed desktop/mobile and document snapshots; no clipped legends or unreadable labels; manual keyboard/screen-reader checks with recorded limitations |
| Adoption | At least three pilot teams use the workflow weekly for four weeks; aim to halve measured report-preparation time against their own baseline |
| Release operations | Dependency/security checks, migration notes, support ownership, incident/recovery procedure and a reproducible release artifact |

For Marketplace submission, verify current stable compatibility, public source, unique app name and passing test/lint CI. Prepare the required website, support, documentation, terms and privacy links, actual app screenshots and release submission. Confirm paid provisioning, cancellation, expiry and key rotation separately if selling subscriptions. Frappe's review and publication are external steps; neither is complete today. [Official publishing requirements](https://docs.frappe.io/cloud/marketplace/publishing-an-app-to-marketplace), [authoring guidelines](https://docs.frappe.io/cloud/marketplace/app-authoring-guidelines).

## First sprint: concrete outputs

1. A comparison of one operator task in our app, ERPNext reports and current Insights, using the same authorized dataset.
2. One selected workflow with user steps, required metrics, source definitions and three pilot organizations identified for future outreach.
3. A reconciliation fixture suite and role/company test matrix, including the existing row-cap behavior.
4. A benchmark harness and results for the current six-panel path, with environment and dataset recorded.
5. A report/Insights adapter decision and a versioned metric/result schema proposal.
6. A clickable setup-to-review prototype and an agreed Free/Premium packaging proposal.

Implementation order after that sprint: trusted metrics and permission-safe execution, guided workflow, presentation/reporting, then optional integrations and additional packs. Expand the chart catalog when a real workflow needs a missing visual. The first public release should earn adoption through a complete, repeatable business task.
