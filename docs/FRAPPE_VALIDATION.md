# Frappe validation — 30 November 2026

The branch was installed and exercised in an isolated Linux Bench container, using **Frappe 16.61.0**, Bench 5.31.1, Python 3.14.10, Node 24.22.2, MariaDB 10.11 and Redis 7. Chrome on Windows exercised the actual Desk app through the local server. No production site or customer records were used.

| Check | Observed result |
|---|---|
| Bench app acquisition and editable Python installation | Passed using a local Git source and `bench get-app --soft-link` |
| App installation, asset build and site migration | Passed; Desk Page, workspace and saved-chart DocType installed |
| Clean-site lifecycle | Passed installation, migration, uninstall and reinstall on a second disposable site; Frappe remained installed |
| Packaged renderer and server catalog | SHA-256 verification passed; both catalogs contain the same 69 kinds |
| Library unit tests | 212 passed across 28 files, including narrow decimal-axis regression coverage |
| Offline backend tests | 9 passed: 25 Free / 44 Premium catalog split, retained Premium gates, license validation, bounded output, field/filter validation and permission policy |
| Real Frappe integration tests | 6 passed: newly Free preview/save/run, Guest denial, Premium enforcement, direct-document validation, field/filter checks, two-owner isolation, Website User denial, signed activation and revocation |
| Chrome smoke test | 9 checks passed; no captured JavaScript runtime exceptions |
| Browser behavior | Authenticated 25 Free / 44 Premium gallery, three-row bar chart, save, reload, newly Free histogram from source records, mobile overflow check and locked Premium controls |
| Full dashboards in Desk | 29 Chrome checks passed across Executive, Operations, Research, Risk and Quality: four KPIs/four panels per layout, tooltip and legend interaction, map readiness, volcano point selection, reconciled counts, numbered risk axes, direct routes/refresh, 390px layouts, unmount/remount and error recovery; no captured runtime exceptions |
| Shared dashboard build | Scoped TypeScript check passed for the shared component and Frappe entry; production playground and Frappe bundle builds passed |
| Standalone playground regression | 12 Chrome checks passed for all five populated dashboard views, 390px layouts, view switching and the existing chart route; no captured runtime exceptions |
| Screenshot evidence | All five dashboards captured inside the running Frappe v16 Desk and visually inspected, including chart axes, labels, legends, map geometry and surrounding Desk UI; mobile detail captures included in local evidence |

The browser runner saves screenshots and a JSON result under ignored `visual/frappe-smoke/`. The [Frappe CI workflow](https://github.com/2mdipro7/aibyters-chart-library/actions/workflows/frappe.yml) repeats a fresh Bench installation, build, migration, permission tests and both Chrome runners on Linux for branch pushes. The table above records local results; check the workflow run for the revision you install.

The dashboard runner, `tests/frappe_e2e/dashboards.mjs`, saves its independent result and screenshots under `visual/frappe-dashboards/`. The reviewed desktop captures are published as `docs/images/frappe-dashboard-{view}.png` for `executive`, `operations`, `research`, `risk` and `quality`. The standalone runner records its checks under `visual/dashboard-showcase/`; set `SHOWCASE_SCREENSHOT_DIR` to keep optional standalone captures separate from published Frappe screenshots.

The local pnpm wrapper attempted an automatic dependency reinstall and stopped because it required a terminal. No dependency reinstall was forced. The playground production build passed through the already-installed Vite CLI; Frappe assets were rebuilt and their hashes verified separately.

## Scope and release limits

- Browser validation covers permission-backed Free bar/histogram charts and five complete dashboards using illustrative data. It does not certify every chart/data combination inside Frappe. Existing library tests cover additional chart contracts separately.
- The native adapter reads bounded raw DocType records. Dashboard examples use bundled datasets and can be previewed on either plan; user-data APIs retain existing Premium checks. Automatic aggregations, SQL/Script Report sources, a custom dashboard editor, automatic dashboard data binding and a native subscription checkout are outside this release.
- Appearance selection applies to the current preview; the saved document stores title, chart kind, source, fields, filters and encodings.
- Version upgrades, customer-specific role matrices and real ERPNext report calculations still require release qualification. Uninstall/reinstall was checked on a clean test site, not a populated customer deployment.
- Frappe v15 and other major versions are not claimed compatible.
- Marketplace publication, price selection, payment collection and subscription provisioning have not been performed. Signed entitlement enforcement is implemented; billing integration is separate.
