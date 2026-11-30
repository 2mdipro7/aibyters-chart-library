# Frappe validation — 30 November 2026

The branch was installed and exercised in an isolated Linux Bench container, using **Frappe 16.61.0**, Bench 5.31.1, Python 3.14.10, Node 24.22.2, MariaDB 10.11 and Redis 7. Chrome on Windows exercised the actual Desk app through the local server. No production site or customer records were used.

| Check | Observed result |
|---|---|
| Bench app acquisition and editable Python installation | Passed using a local Git source and `bench get-app --soft-link` |
| App installation, asset build and site migration | Passed; Desk Page, workspace and saved-chart DocType installed |
| Clean-site lifecycle | Passed installation, migration, uninstall and reinstall on a second disposable site; Frappe remained installed |
| Packaged renderer and server catalog | SHA-256 verification passed; both catalogs contain the same 69 kinds |
| Existing library unit tests | 209 passed across 27 files |
| Offline backend tests | 8 passed: license validation, bounded output, field/filter validation and permission policy |
| Real Frappe integration tests | 5 passed: Guest denial, Premium enforcement, direct-document validation, field/filter checks, two-owner isolation, Website User denial, signed activation and revocation |
| Chrome smoke test | 7 checks passed; no captured JavaScript runtime exceptions |
| Browser behavior | Authenticated gallery, Free plan, three-row bar chart, save, reload, mobile overflow check and locked Premium controls |

The browser runner saves screenshots and a JSON result under ignored `visual/frappe-smoke/`. The [GitHub CI run for code commit `1b332d9`](https://github.com/2mdipro7/aibyters-chart-library/actions/runs/46374249179) passed a fresh Bench installation, build, migration, permission tests and Chrome browser checks on Linux. The first run exposed a TLS default mismatch in the disposable database test service; its runner-only client configuration was corrected before this successful run.

## Scope and release limits

- Browser validation rendered a representative Free bar chart; it does not certify every chart/data combination inside Frappe. Existing library tests cover additional chart contracts separately.
- The native adapter reads bounded raw DocType records. Automatic aggregations, SQL/Script Report sources, shared dashboard composition and a native subscription checkout are outside this release.
- Appearance selection applies to the current preview; the saved document stores title, chart kind, source, fields, filters and encodings.
- Version upgrades, customer-specific role matrices and real ERPNext report calculations still require release qualification. Uninstall/reinstall was checked on a clean test site, not a populated customer deployment.
- Frappe v15 and other major versions are not claimed compatible.
- Marketplace publication, price selection, payment collection and subscription provisioning have not been performed. Signed entitlement enforcement is implemented; billing integration is separate.
