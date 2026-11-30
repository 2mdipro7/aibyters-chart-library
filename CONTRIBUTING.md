# Contributing

Use small changes with a concrete problem statement, before/after behavior and relevant validation. For architecture changes, start with an issue describing the intended operator workflow and compatibility impact. The repository remains MIT licensed.

## Development

Follow [developer setup](docs/DEVELOPER_HANDOFF.md) and [Frappe setup](FRAPPE_README.md). Use a disposable Bench for mutation and lifecycle tests. Never run the test fixtures on a production site.

Before opening a pull request:

1. Run the checks relevant to your change and `git diff --check`.
2. For backend changes, run `python -m unittest discover -s tests/frappe_backend -q`; permission changes also need real Bench tests.
3. For Frappe UI changes, build with `node scripts/build-frappe-assets.mjs`, synchronize the app in your disposable Bench and exercise the actual Desk route. Include screenshots for visible changes.
4. Include versions, commands, results and skipped coverage in the pull request. Do not describe a mocked permission test as native framework coverage.

## Contracts to preserve

- Preserve Frappe source permissions for every read, filter, group and aggregate. Sharing a dashboard must not expand source access.
- Reject unsupported fields/options and incomplete summaries clearly. Keep record truncation visible.
- Keep statistical inputs meaningful. Do not generate significance values from ordinary financial totals or imply that ordinal risk scores are measured probabilities.
- Supply table alternatives, keyboard access and legible labels. Avoid color-only meaning and unnecessary animation.
- Update schema/API docs when changing contracts; provide migration and rollback guidance for persisted changes.
- Keep credentials, customer rows and private site screenshots out of commits and public issues. Use fictional fixtures in regression tests.

Report vulnerabilities privately through [SECURITY.md](SECURITY.md). Contributors should not publish exploit details as ordinary bug reports.
