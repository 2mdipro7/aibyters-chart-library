# AI Byters Charts for Frappe

This branch packages the chart library as a Frappe Desk app with Chart Studio, a no-code Dashboard Builder and five complete dashboard examples. Open **AI Byters Charts → Dashboard Builder**, or `/app/aibyters-dashboard-builder`, to select readable DocTypes, map fields, filter and summarize records, and save a custom layout. Chart Studio remains available at `/app/aibyters-charts` for individual charts. No ERPNext dependency and no AI-provider key are required.

Use **Start a workflow** for an automatically mapped task-operations draft, or membership/KYC when compatible Credit Union fields are available. These workflows expose versioned operational count definitions and current authorized values. Review the draft and save when ready; financial-statement metrics are separate qualification work.

![AI Byters Chart Studio running inside Frappe Desk with a saved regional revenue chart](docs/images/frappe-desk-chart.png)

Actual Frappe v16 test-site screenshot using example records. The [dashboard gallery](README.md#dashboard-examples) also shows Executive, Operations, Research, Risk and Quality dashboards running inside Desk.

## Dashboard collection

Open **Dashboard Examples** from the app workspace, or use the **Dashboard examples** button in Chart Studio:

| Dashboard | Desk route | Contents |
| --- | --- | --- |
| Asterion Energy | `/app/aibyters-dashboards/executive` | Revenue, margin, regional contribution, portfolio mix and pipeline |
| Helix Logistics | `/app/aibyters-dashboards/operations` | Global routes, fulfillment heatmap, service trend and hub capacity |
| Northstar Materials | `/app/aibyters-dashboards/research` | Clickable volcano plot, violin distributions, formulation means and histogram |
| Meridian Group | `/app/aibyters-dashboards/risk` | Numbered risk matrix, exposure scores, mitigation progress and severity mix |
| Arcwell Manufacturing | `/app/aibyters-dashboards/quality` | Control chart, measurement histogram, shift box plots and defect Pareto |

These views use the same React components and scoped styles as the standalone playground. Tooltips, series visibility, map interaction, volcano point selection and all five dashboard tabs work inside Desk. Direct links survive refresh, and the layouts adapt to phone widths.

All five examples use bundled illustrative data, identified in the header, and can be previewed on Free or Premium. Choose **Build with my data** to open a matching unbound layout in Dashboard Builder. Select each panel's DocType and fields, then preview and save. User-data panels enforce source permissions and chart tiers. The [dashboard guide](docs/FRAPPE_DASHBOARDS.md) covers grouping, measures, filters, appearance and advanced-chart field recipes.

For an existing installation, pull this branch in the app checkout, then run `bench build --apps aibyters_charts` and `bench --site your-site migrate` from the Bench directory. Restart the server and reload Desk to pick up the new page and assets.

## Free and Premium

Free includes **28 kinds**: metric, delta, target, progress, sparkline, line, area, stacked area, bar, column, ranked bar, lollipop, pie, donut, scatter, bubble, combo, funnel, gauge, treemap, heatmap, histogram, risk matrix, waterfall, table, box plot, violin and control chart.

The remaining **41 kinds** are Premium, including volcano, Sankey, maps, workflows and governance visuals. The gallery gets availability from the server and marks unavailable kinds. Both save and execution enforce the entitlement, including direct document saves. `aibyters_charts/license.py` is the source of truth for Free membership; the UI derives its counts from the catalog.

On Frappe Cloud, a paid Marketplace subscription unlocks Premium automatically: the app reads the subscription key that Frappe Cloud writes into site config and confirms the plan with Frappe Cloud, caching the answer for an hour. Elsewhere, Premium is unlocked with a signed token (see Premium activation). Invalid, missing, wrong-site or expired entitlements, a cancelled subscription, or an unreachable Frappe Cloud return the app to Free without deleting saved charts. Plan prices and payouts are set in the publisher's Frappe Cloud account, not in this code.

All code retains its MIT license. The offering sells managed integration, updates/support and Premium app features; it does not revoke existing MIT rights. A self-hosted administrator controls their server and can change code or verification keys. This is not DRM.

## Install on Bench

Package range: **Frappe 15.109+ and v16**, with the Python and Node versions required by that Frappe release. The app declares Python 3.10+ and ships a prebuilt renderer. Verification covers Frappe 16.61.0 and a narrower Frappe 15.109.0 Credit Union integration; other minors, Python versions and PostgreSQL are not yet qualified. See the [implementation evidence](docs/ENTERPRISE_IMPLEMENTATION.md). No pnpm installation is needed for site use. Windows developers should run Bench in Linux/WSL or containers.

```sh
bench get-app --branch frappe-marketplace https://github.com/2mdipro7/aibyters-chart-library.git
bench --site your-site clear-cache
bench --site your-site install-app aibyters_charts
bench build --apps aibyters_charts
bench --site your-site migrate
bench restart
```

Use `bench start` instead of `bench restart` in a development bench. Installing the app creates its module, Desk pages, workspace and saved chart/dashboard DocTypes. It does not modify ERPNext DocTypes or override authentication. An existing site should be backed up before normal deployment.

## Build and use a chart

1. Sign in as a Desk user. Website users and guests cannot use the chart API.
2. Open Chart Studio and select a Free chart (or an available Premium chart).
3. Choose a DocType you can read and map its fields to the displayed chart roles. Multi-select roles accept more than one field.
4. Preview. Refine filters when a chart expects one record or the response is truncated.
5. Save. Chart Studio execution remains owner/System Manager controlled. In Dashboard Builder, owners and System Managers can use **Manage access & revisions** to grant an enabled System User View or Edit access. Editors cannot change ownership or sharing. Native dashboard DocShare grants are blocked. Every execution rechecks source permissions; sharing never grants source-record access.

Chart Studio reads raw records. Dashboard Builder also supports count, sum, average, minimum and maximum, with up to two groups and four measures per panel. Summaries run in the database with native row-permission predicates and a ten-second statement deadline. The complete grouped output must fit the chart row limit and 64 KiB; oversized summaries fail. There is no 5,000-input-row cutoff. Individual-record outputs are capped at 1,000 rows, with lower chart-specific limits and truncation warnings. Numeric roles require numeric fields. Password, masked, hidden, virtual and higher-permission-level fields are excluded even for administrators. SQL, Script Reports and joins are not supported. Maps may fetch external geography or tiles; configure network access and attribution accordingly.

Dashboard filters apply company, branch and date values through explicit field mappings on each panel. Missing mappings produce an error. Viewers can change runtime filters without changing saved defaults. Expand **Inspect data** to inspect returned rows or download a CSV; it contains only the bounded result already returned to you. See the [dashboard guide](docs/FRAPPE_DASHBOARDS.md) for the API and limits.

## Premium activation

Marketplace installs on Frappe Cloud need no keys: choose a paid plan and reload Desk. A System Manager can force an immediate re-check with `aibyters_charts.subscription.refresh`.

For other sites, the publisher's Ed25519 public key is compiled into the app as `PUBLISHER_PUBLIC_KEY` in `aibyters_charts/subscription.py`. Once it is set, a key in site config is ignored outside test sites, so a site cannot substitute its own key. Until it is set, the site-config key below is used.

The trusted operator provisions these site configuration keys:

- `aibyters_license_public_key`: issuer Ed25519 public key, PEM or unpadded base64url raw key.
- `aibyters_license_token`: unpadded base64url payload + `.` + base64url Ed25519 signature over the exact payload bytes.

Payload: `{"site":"exact-bench-site-id","plan":"premium","expires_at":1800000000}`. The expiry is UTC epoch seconds. The site is `frappe.local.site`, **not** a request Host header or an arbitrary public URL. Use a fresh expiry for a real subscription. Do not put private signing keys in a site config, frontend bundle, repository or Desk field.

An offline publisher tool is provided:

```sh
python scripts/frappe/issue-license.py --private-key /secure/issuer.pem --site your-site --expires-at YOUR_UTC_EXPIRY
```

It does not create or charge a subscription. Connect verified billing events to a trusted provisioning service before selling automatic activation. Key rotation and revocation need an operating procedure; offline tokens remain valid until expiry unless the operator removes them or changes the trusted public key.

## Product and agent integration

Use Frappe session authentication/CSRF or a scoped API user. Methods are under `/api/method/aibyters_charts.api.`:

| Method | Purpose |
|---|---|
| `get_catalog` | All kinds, schemas for field roles, plan and availability |
| `list_sources`, `get_fields` | Readable source/field discovery |
| `list_charts` | Permission-filtered saved configurations |
| `preview_chart` | Validate and query raw records; returns spec, frame and warnings |
| `save_chart` | Create/update a saved configuration (POST) |
| `run_chart` | Recheck permissions/entitlement and query saved chart |

`fields` is an array of field names; `encodings` maps catalog roles to those names. `filters` is an array of `{field, operator, value}` objects. No caller-supplied SQL, JS callbacks or entitlement flags are accepted. The existing library's browser/React APIs remain available to host products. These Frappe methods do not install the separate document-rendering HTTP service.

Dashboard methods live under `aibyters_charts.dashboard_api`: `list_dashboards`, `get_dashboard`, `save_dashboard`, `delete_dashboard`, `preview_panel`, `run_dashboard` and progressive `run_panel`. Updates, deletes and individual saved-panel runs require the latest modification timestamp. Start agent integrations with `agent_api.capabilities`; validated drafts and complete result snapshots are covered in the [agent contract](docs/FRAPPE_AGENT_CONTRACT.md).

Saved dashboards can also produce Word, PDF, Excel and PowerPoint reports through the optional [private export service](docs/FRAPPE_EXPORTS.md). It adds a dedicated queue and short-lived artifact storage; basic dashboards work without it. Every download repeats current source and access checks. Follow the deployment qualification notes before enabling this on a production site.

## Development and checks

The original pnpm monorepo remains available to library developers. Use **pnpm 10.33.0** for this workspace. To regenerate the committed Frappe renderer after a chart change:

```sh
pnpm install --frozen-lockfile
pnpm build:library
node scripts/build-frappe-assets.mjs
pnpm test
```

Commit the resulting `aibyters_charts/public/vendor` assets and canonical `chart_catalog.json` together. Site installs use these assets; no CDN is needed for React or chart runtime. Run backend tests on a disposable site:

```sh
bench --site test-site set-config allow_tests true
bench --site test-site run-tests --app aibyters_charts
python -m unittest discover -s tests/frappe_backend -v
```

Bench invokes Yarn 1 during app installation/build. The root `yarn.lock` supports that installation; `pnpm-lock.yaml` remains the library workspace lockfile. Root `build` verifies the shipped assets without requiring a workspace build; `build:library` compiles the original library packages. Do not replace the pnpm lockfile with Yarn's resolution.

The browser smoke test requires a disposable `charts.localhost` site, Chrome and Node 24. Run `tests/frappe_e2e/seed.py` with the Bench Python environment after enabling `allow_tests`, then set `FRAPPE_TEST_URL`, `FRAPPE_TEST_PASSWORD` and (outside Windows) `CHROME_PATH` before running `node tests/frappe_e2e/browser.mjs`. Never seed a production site. See [validation evidence](docs/FRAPPE_VALIDATION.md) for the exact tested versions and remaining release checks.

Run `node tests/frappe_e2e/dashboards.mjs` with the same environment to check dashboard navigation, tooltips, legend controls, map readiness, mobile sizing and cleanup. It captures actual Desk screenshots in `visual/frappe-dashboards/`; inspect them before copying the desktop images to `docs/images/` for publication.

Run `node tests/frappe_e2e/builder.mjs` for the no-code Free dashboard workflow. `builder-premium.mjs` exercises advanced charts against stored research records. On the disposable `charts.localhost` test site only, run `test-entitlement.py enable` with Bench Python before the Premium runner and `test-entitlement.py restore` afterward, including on failure. The helper refuses to replace an existing entitlement and never stores the temporary private key. Builder evidence goes to `visual/frappe-builder/`.

See [marketplace release checklist](docs/FRAPPE_MARKETPLACE.md). A working branch does not mean the app has been approved or published by Frappe Cloud.
