# Marketplace release checklist

App identifier: `aibyters_charts`. Product title: AI Byters Charts. Initial compatibility target: Frappe v16; no ERPNext requirement. App-name availability must be confirmed in the marketplace before submission.

The branch provides a Python app, Chart Studio, a no-code Dashboard Builder, five dashboard examples, saved chart/dashboard DocTypes, a Free/Premium catalog, signed entitlements, bundled assets and tests. It has no checkout, payment credentials or automated Frappe Cloud subscription-to-token bridge.

## Before submitting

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
