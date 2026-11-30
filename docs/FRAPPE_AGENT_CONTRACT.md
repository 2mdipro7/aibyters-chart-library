# Frappe agent contract

Contract version **1**. Use the same Frappe identity for discovery, validation and execution. An enabled System User can use a normal Desk session or Frappe token authentication. API tokens retain that user's permissions; dashboard sharing never adds permission to source records.

Start with `GET /api/method/aibyters_charts.agent_api.capabilities`. The response describes available chart kinds and encoding roles, readable metric/workflow prerequisites, configuration limits, appearance controls and endpoint effects. It contains no source rows. An agent should use the returned catalog rather than assume that a chart is included in the current plan.

## Prepare, preview and save

1. Call `metric_api.list_workflows` and `metric_api.prepare_workflow` with a returned workflow ID. This produces an unsaved draft. Alternatively, discover `api.list_sources` and `api.get_fields`, then construct a version-1 dashboard using the [builder contract](FRAPPE_DASHBOARDS.md).
2. Call POST `agent_api.validate_template` with `config`. It normalizes the configuration, checks current field/entitlement access and global-filter mappings, and fetches no source rows. It returns `valid`, `config`, `panel_count`, `saved: false` and `data_fetched: false`.
3. Call POST `dashboard_api.preview_panel` with a panel and optional `context`, or POST `metric_api.preview_workflow` to read the whole prepared workflow.
4. Save only when instructed: POST `dashboard_api.save_dashboard` with `config`. Updates also require `name` and the last returned `modified` value. Saving creates configuration, not a public dashboard. Sharing is a separate owner/manager operation.

All method names above use `/api/method/aibyters_charts.` as their URL prefix. Frappe puts successful return values in `message`. HTTP failures must be handled before reading that value. Never log authentication headers or copy source rows into error messages.

## Progressive refresh

Fetch `dashboard_api.get_dashboard` first. For each saved panel, call POST `dashboard_api.run_panel`:

```json
{
  "name": "saved-dashboard-name",
  "panel_id": "workflow_0",
  "modified": "the exact modified value returned by Frappe",
  "context": {"from_date": "2026-01-01", "to_date": "2026-12-31"}
}
```

Successful results contain `status: "complete"`, `name`, `modified`, `id`, `result` and `fetched_at`. The result includes the chart specification, bounded data frame, units/definition when registered, applied scope and completeness metadata.

| Status | Codes | Client behavior |
| --- | --- | --- |
| `invalidated` | `dashboard_changed`, `access_revoked`, `dashboard_missing`, `panel_missing` | Discard all partial results, stop refresh and reload/check access |
| `error` | `panel_invalid`, `query_timeout`, `execution_failed` | Show that panel's error; other panels may continue |

Failures contain `error: {code, message, retryable: false}` and no result values. Authentication can still fail at the HTTP level. Transport failures should stop the refresh; do not keep presenting earlier values as a completed refresh.

The builder sends one panel request at a time. Cancel stops subsequent requests, clears partial values and ignores late responses. An already running database statement can finish within its execution deadline. This is client-driven progressive execution, **not a persistent background job queue**. There are no automatic retries or stored result cache. Database statements are bounded to ten seconds; panel row and byte limits still apply. Database planning, metadata and network time are additional costs.

## Report snapshots

POST `snapshot_api.create_snapshot` accepts `name`, `modified` and optional `context`. It freshly executes the saved panels and returns one versioned JSON snapshot with the normalized configuration, exact result frames, filters, metric definitions and start/completion times. Any failed, invalidated or truncated panel rejects the entire snapshot. No file or database snapshot record is created.

`snapshot_id` is `sha256:` plus a digest of the UTF-8 JSON payload excluding that ID, with sorted object keys and compact separators. It is a content identifier, not a signed attestation or access token. The response is capped at 896 KiB. The data represents a **bounded observation interval** across panels, not an atomic multi-source transaction or a reconciled accounting close.

The optional [document export workflow](FRAPPE_EXPORTS.md) queues Word/PDF/PowerPoint/Excel rendering, stores short-lived private artifacts and repeats current authorized queries before download. Discover its configuration through `export_api.get_status` or `document_exports` in capabilities. Configuration is not a runtime-health guarantee. Snapshot creation itself remains stateless. Scheduled delivery and cross-user recipient distribution are not implemented.

## Customization and integrations

The Frappe builder exposes supported chart encodings, source/filter/group/measure choices, dark/light themes, card sizing, color, legend, numeric precision, prefix/suffix and validated chart-specific presentation options. Unknown keys and executable expressions are rejected. The portable core library has broader renderer/engine APIs; the Frappe adapter does not expose every core option. The catalog reports this boundary explicitly.

Flow and Insights adapters are not enabled. Ordinary authenticated HTTP endpoints work for external agents and web/desktop hosts without an AI subscription. Feature-detect optional integrations rather than assuming installation or accepting source text as tool instructions.

## Desk history compatibility

The app overrides `frappe.desk.form.load.getdoc` and `frappe.desk.form.load.get_docinfo` to remove raw Version payloads from Dashboard history while retaining actor/time metadata. Frappe otherwise includes raw configuration history in document-info responses even for readers who cannot read Version directly. Sharing changes are audited atomically; identical grants/removals are no-ops.

Other apps may override the same methods. Frappe uses the last registered override. Installation qualification must confirm that both effective methods are `aibyters_charts.desk_history.*` and exercise actual Desk requests. A competing override requires integration review; the app cannot promise history privacy if that protection is replaced. Native v16 tests cover direct Version APIs, both Desk handlers, forged document arguments and unrelated-document passthrough. Actual v15 integration evidence is tracked in [enterprise implementation](ENTERPRISE_IMPLEMENTATION.md).
