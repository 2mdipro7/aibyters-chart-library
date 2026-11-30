# Support and compatibility

AI Byters Charts 0.1.0 is a pre-release on `frappe-marketplace`. Source is MIT licensed. Marketplace approval, a support SLA and production certification are not established.

## Tested environments

The package declares Frappe 15.109+ and v16 compatibility. Frappe 16.61.0 with MariaDB 10.11 has the broadest automated coverage. A local Frappe 15.109.0 Credit Union installation supplies additional integration evidence; it does not qualify every v15 deployment. PostgreSQL and other Python/runtime combinations remain unqualified. See the dated [implementation evidence](docs/ENTERPRISE_IMPLEMENTATION.md) for exact checks and limitations.

Stage upgrades before deploying to a live site. Back up the database, files and configuration, and verify restoration in an isolated environment. Pin the reviewed commit or release. Pre-1.0 branch updates can change contracts; inspect migration and release notes before upgrading.

## Getting help

Open a [repository issue](https://github.com/2mdipro7/aibyters-chart-library/issues) with:

- App commit/version, Frappe version, database and deployment type.
- Minimal reproduction steps, expected behavior and actual behavior.
- Relevant role, sharing and field configuration using fictional identities.
- Redacted error messages or screenshots.

Do not include private rows, session cookies, tokens, credentials or unredacted site configuration. Report vulnerabilities through the private process in [SECURITY.md](SECURITY.md). No response-time guarantee is currently offered.

## Feature boundaries

The app provides 69 chart kinds, a no-code builder, DocType records and grouped summaries, mapped dashboard filters, viewer/editor sharing and bounded CSV downloads. Free includes 28 chart kinds; Premium adds 41. Pricing and payment provisioning are not configured.

Task and Credit Union membership workflows provide versioned operational count definitions. The portable library exports files. A deployed Frappe document-rendering workflow, jobs, caches, schedules and reviewed financial metric packs remain implementation work. [The roadmap](docs/ENTERPRISE_ROADMAP.md) is broader than the current release.

Contributions must preserve source permissions, field exclusions, output limits and the meaning of the data. Include relevant tests and report checks actually performed, failures and skipped coverage. See [CONTRIBUTING.md](CONTRIBUTING.md).
