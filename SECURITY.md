# Security policy

Version 0.1.0 is a pre-release. The tests documented in [implementation evidence](docs/ENTERPRISE_IMPLEMENTATION.md) cover specific permission and privacy cases; they are not a security certification or an exhaustive audit.

## Report privately

Use GitHub private vulnerability reporting if enabled on this repository. Its availability has not been verified. Otherwise, ask a maintainer for a private reporting channel without posting exploit details. No dedicated security contact or response SLA has been established.

Once a private channel is available, provide affected versions, a minimal reproduction, relevant permissions, impact and redacted evidence. Do not send production rows, passwords, tokens or session cookies. Keep exploit details out of public issues and discussions.

## Enforced boundaries

- Chart endpoints require an enabled System User. Source queries use native Frappe `get_list` permission predicates; a dashboard grant does not grant source-data access.
- Dashboard owners and System Managers manage explicit viewer/editor grants. Native **dashboard** DocShare is blocked. Editors cannot grant access or change the owner. Individual Chart Studio configurations retain their separate owner/manager execution rules.
- Masked, hidden, virtual and higher-permission-level source fields are excluded even for administrators. This restriction also applies to filters, grouping and derived measures, preventing inference through aliases.
- Company, branch and date filters require explicit panel mappings. Missing mappings fail visibly.
- Results are bounded to 64 KiB per panel. Raw records and complete grouped output are limited by the chart, never above 1,000 rows. Dashboard query statements have a ten-second deadline; there is no 5,000-input-row cutoff for summaries. These limits do not guarantee latency or prevent every resource-exhaustion scenario.
- Sharing changes create actor/time audit entries atomically. Scoped Desk method overrides return revision metadata without raw configuration or recipient payloads. Other apps replacing these overrides require integration review; see the [history compatibility contract](docs/FRAPPE_AGENT_CONTRACT.md#desk-history-compatibility).
- Progressive runs bind to the saved modification timestamp and recheck dashboard/source access. Invalidated runs release no result payload. Complete report snapshots are returned directly and are not stored or shared by the app.

Direct API requests must respect the same authorization rules as the UI. Report any bypass. Do not treat a saved configuration, chart identifier or client-side control as an access credential. Source permissions are checked when executing charts; already downloaded CSV files are outside server revocation control.

Review dependencies, keep supported Frappe security updates current, and qualify upgrades in staging. SQL, arbitrary executable expressions, unrestricted report adapters and caller-supplied permission bypass flags are not accepted by the no-code builder.
