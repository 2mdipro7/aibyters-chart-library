# Frappe validation — 30 November 2026

This baseline record predates the enterprise implementation. For the current 28 Free / 41 Premium catalog, database aggregation, team access, mapped filters and Credit Union integration checks, see [enterprise implementation evidence](ENTERPRISE_IMPLEMENTATION.md). The historical results and scope below describe the earlier baseline only.

The baseline branch was installed and exercised in an isolated Linux Bench container, using **Frappe 16.61.0**, Bench 5.31.1, Python 3.14.10, Node 24.22.2, MariaDB 10.11 and Redis 7. Chrome on Windows exercised the actual Desk app through the local server. No production site or customer records were used in that baseline validation.

| Check | Observed result |
|---|---|
| Bench app acquisition and editable Python installation | Passed using a local Git source and `bench get-app --soft-link` |
| App installation, asset build and site migration | Passed; Desk Page, workspace and saved-chart DocType installed |
| Clean-site lifecycle | Passed installation, migration, uninstall and reinstall on a second disposable site; Frappe remained installed |
| Packaged renderer and server catalog | SHA-256 verification passed; both catalogs contain the same 69 kinds |
| Library unit tests | 212 passed across 28 files, including narrow decimal-axis regression coverage |
| Offline backend tests | 24 passed: tier policy, strict dashboard contract, exact aggregates/nulls/date buckets, row and byte limits, non-executable presentation controls, safe errors and source discovery without permission dialogs |
| Real Frappe integration tests | 12 passed: chart and dashboard CRUD, stale-save/delete conflicts, direct-document validation and owner preservation, two-user record filtering, live source-permission revocation, Guest/Website User denial, signed entitlement and downgrade behavior |
| Chrome smoke test | 9 checks passed; no captured JavaScript runtime exceptions |
| Browser behavior | Authenticated 25 Free / 44 Premium gallery, three-row bar chart, save, reload, newly Free histogram from source records, mobile overflow check and locked Premium controls |
| Full dashboards in Desk | 29 Chrome checks passed across Executive, Operations, Research, Risk and Quality: four KPIs/four panels per layout, tooltip and legend interaction, map readiness, volcano point selection, reconciled counts, numbered risk axes, direct routes/refresh, 390px layouts, unmount/remount and error recovery; no captured runtime exceptions |
| No-code builder with Free charts | 12 Chrome checks passed: unbound templates, seven panels configured through UI, typed filters, grouped revenue reconciliation, save/reload, refresh after a real record change, preserved results on appearance changes and 390px layouts |
| Dashboard lifecycle | 6 Chrome checks passed: cancel New, cancel Desk navigation, New route/reload, source change invalidation, readable stale-save error with server version preserved and delete/route cleanup |
| Premium panels with DocType data | 7 Chrome checks passed: volcano, violin, control and box plots over 48 persisted records, saved field bindings and thresholds, live reload and mobile sizing. Temporary signed test entitlement restored afterward |
| Shared dashboard build | Scoped TypeScript check passed for the shared component and Frappe entry; production playground and Frappe bundle builds passed |
| Standalone playground regression | 12 Chrome checks passed for all five populated dashboard views, 390px layouts, view switching and the existing chart route; no captured runtime exceptions |
| Screenshot evidence | All five dashboards captured inside the running Frappe v16 Desk and visually inspected, including chart axes, labels, legends, map geometry and surrounding Desk UI; mobile detail captures included in local evidence |

The browser runners save screenshots and JSON results under ignored `visual/frappe-smoke/`, `visual/frappe-dashboards/` and `visual/frappe-builder/`. The [Frappe CI workflow](https://github.com/2mdipro7/aibyters-chart-library/actions/workflows/frappe.yml) repeats a fresh Bench installation, build, migration, permission tests and all five Chrome runners on Linux for branch pushes. The table above records local results; check the workflow run for the revision you install.

The dashboard runner, `tests/frappe_e2e/dashboards.mjs`, saves its independent result and screenshots under `visual/frappe-dashboards/`. The reviewed desktop captures are published as `docs/images/frappe-dashboard-{view}.png` for `executive`, `operations`, `research`, `risk` and `quality`. The standalone runner records its checks under `visual/dashboard-showcase/`; set `SHOWCASE_SCREENSHOT_DIR` to keep optional standalone captures separate from published Frappe screenshots.

The local pnpm wrapper attempted an automatic dependency reinstall and stopped because it required a terminal. No dependency reinstall was forced. The playground production build passed through the already-installed Vite CLI; Frappe assets were rebuilt and their hashes verified separately.

During the builder update, the initial unconstrained library test run timed out in three existing export/D3 tests while other work was running. A complete rerun with `--maxWorkers=2 --no-file-parallelism` passed all 212 tests with unchanged test timeouts. The builder screenshots were inspected in desktop and mobile layouts; the published revenue/risk, editor and research captures come from `visual/frappe-builder/`.

## Scope and release limits

The enterprise work after this baseline has a separate [implementation and test record](ENTERPRISE_IMPLEMENTATION.md). It adds permission-aware database aggregation, explicit dashboard sharing, 28 Free kinds, progressive refresh, defined operational workflows and optional queued document exports. Read that record for the scoped Frappe15 credit-union integration; the earlier baseline below does not describe those later additions. Run native metadata-mutating tests and browser tests sequentially when they share a site.

- Browser validation covers Free metrics/bar/histogram/risk/donut panels and Premium volcano/violin/control/box plots with persisted test-site records, plus five example dashboards. It does not certify every chart/data combination inside Frappe. Existing library tests cover additional chart contracts separately.
- Dashboard Builder saves custom layouts, source bindings, filters, grouped summaries and supported appearance options. Summary queries refuse more than 5,000 matching rows; raw outputs warn when truncated. SQL/Script Reports, joins, formulas, shared editing, cross-panel filters and subscription checkout are outside this release.
- Chart Studio still saves individual chart configurations; its appearance selection applies to the preview. Dashboard Builder persists its documented appearance controls and light/dark theme.
- Version upgrades, customer-specific role matrices and real ERPNext report calculations still require release qualification. Uninstall/reinstall was checked on a clean test site, not a populated customer deployment.
- Frappe v15 and other major versions are not claimed compatible.
- Marketplace publication, price selection, payment collection and subscription provisioning have not been performed. Signed entitlement enforcement is implemented; billing integration is separate.
