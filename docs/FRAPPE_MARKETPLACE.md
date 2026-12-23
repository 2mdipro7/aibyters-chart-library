# Marketplace release checklist

App identifier: `aibyters_charts`. Product title: AI Byters Charts. Initial compatibility target: Frappe v16; no ERPNext requirement. App-name availability must be confirmed in the marketplace before submission.

The branch provides a Python app, Chart Studio, a no-code Dashboard Builder, five dashboard examples, saved chart/dashboard DocTypes, a Free/Premium catalog, signed entitlements, bundled assets and tests. It has no checkout or payment credentials. On Frappe Cloud it recognises a paid Marketplace subscription through the site's `sk_aibyters_charts` key (`aibyters_charts/subscription.py`); that path is unit-tested but has not yet been exercised against a real paid subscription.

## Before submitting

- Generate the issuer Ed25519 key pair offline, set `PUBLISHER_PUBLIC_KEY` in `aibyters_charts/subscription.py`, and keep the private key out of the repository.
- Use `docs/MARKETPLACE_LISTING.md` for the listing text. The automated review rejects install commands and links in the long description.
- After creating paid plans, subscribe a test site and confirm Premium unlocks, then cancel and confirm it returns to Free within the hour.

- Push the branch to an owner-controlled public GitHub repository. Confirm name availability.
- Verify a clean install, migrate, uninstall and upgrade on the intended Frappe v16 release.
- Run server permission tests and browser checks in CI. Review security audit findings.
- Verify chart rendering with actual ERPNext/customer data and role matrices; raw records and grouped numeric summaries do not replace ERPNext report calculations.
- Configure real paid plans/payouts in Frappe Cloud, then implement and test activation, renewal, cancellation, expiry and key rotation. Do not treat a client checkout success callback as entitlement evidence.
- Confirm support contact, screenshots of the actual app, description, logo and commercial terms. Logo source is `aibyters_charts/public/images/logo.svg`.
- Submit the listing for Frappe review. Do not claim approval until Frappe grants it.

The MIT license remains unchanged. Pricing and support terms are separate from rights granted by that license. Existing users' code rights are not retroactively restricted.

## Official references checked for this implementation

- [Publishing an app](https://docs.frappe.io/cloud/marketplace/publishing-an-app-to-marketplace)
- [Authoring guidelines](https://docs.frappe.io/cloud/marketplace/app-authoring-guidelines)
- [Marketplace listing requirements](https://docs.frappe.io/cloud/marketplace/marketplace-guidelines)
- [Frappe apps](https://docs.frappe.io/framework/user/en/basics/apps)
- [Desk Page API](https://docs.frappe.io/framework/user/en/api/page)

These references require open-source, compatible apps and passing CI. Publication and pricing configuration are platform actions, not performed by this code change.

## Publishing the installable app

Bench and the Marketplace install from the `marketplace-app` branch, which holds only the
standalone app written by `scripts/frappe/export-app.mjs`: the Python package with prebuilt
assets, `pyproject.toml`, the README and the licence. The library workspace stays on
`frappe-marketplace`. Never install the workspace branch on a Bench: its lockfile makes Bench
run a full Node install that the app does not need.

Publish after CI is green on `frappe-marketplace`:

```sh
git clone --branch marketplace-app https://github.com/2mdipro7/aibyters-chart-library.git /tmp/publish/aibyters_charts
find /tmp/publish/aibyters_charts -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
node scripts/frappe/export-app.mjs /tmp/export/aibyters_charts
cp -R /tmp/export/aibyters_charts/. /tmp/publish/aibyters_charts/
git -C /tmp/publish/aibyters_charts add -A
git -C /tmp/publish/aibyters_charts commit -m "Release from frappe-marketplace@$(git rev-parse --short HEAD)"
git -C /tmp/publish/aibyters_charts push origin marketplace-app
```

For a Marketplace listing, the same tree can be pushed to a dedicated public repository.
