# Dashboard reports in Frappe

Saved dashboards can create Word, PDF, Excel and PowerPoint reports through an optional private rendering service. The normal dashboard does not need this service. In Desk, save the layout, set the runtime filters, choose a format under **Management report**, then select **Create report**. Keep the dashboard open while it is prepared. A ready report has a separate download action.

The renderer uses the same packaged chart components as Desk, with print sizing and compact KPI cards. Word/PDF exhibits flow onto available pages. Office charts are embedded images; surrounding prose and Excel source cells remain editable. This does not create native editable Office charts or invent narrative conclusions.

## Deployment

1. Install/update the Frappe app and synchronize its DocTypes using the normal Bench migration procedure. The new metadata DocType is `AI Byters Export Job`.
2. Install the [private report worker](../apps/report-worker/README.md) on a supported host. Pin its version to the app's assets. Use a private network and verified TLS between remote hosts. The default listener is loopback. The worker needs no Frappe credentials or database connection.
3. In the site's private `site_config.json`, supply these administrator-owned settings. Preserve all existing settings:

   ```json
   {
     "aibyters_report_worker_url": "http://127.0.0.1:8790",
     "aibyters_report_worker_token": "YOUR_RANDOM_SERVICE_SECRET_AT_LEAST_32_CHARACTERS"
   }
   ```

   The token must match `AIBYTERS_REPORT_TOKEN` on the renderer. Provision it through your secret-management process; do not commit it or put it in browser code. Non-loopback HTTP is refused unless the administrator explicitly sets `aibyters_report_allow_http: 1` for a trusted private transport. Remote deployments should use HTTPS; TLS verification remains enabled and redirects are refused.
4. Add the following queue to **Bench's `sites/common_site_config.json`**, merging it with any existing `workers` entries. A site-only worker setting does not configure the Bench worker process:

   ```json
   {
     "workers": {
       "aibyters_exports": {"timeout": 240, "background_workers": 1}
     }
   }
   ```

5. Manage one dedicated `bench worker --queue aibyters_exports` process through your normal service manager. Reload the Bench processes after configuration changes. Keep the Frappe scheduler and its normal queue workers operating so the hourly `aibyters_charts.export_jobs.cleanup_expired` hook can remove expired files. If scheduling is deliberately disabled, run that method hourly through an approved operator process.
6. Check authenticated GET `export_api.get_status`, then create and download a real report on this deployment. `enabled: true` means configuration exists; it does not prove a healthy queue, browser or font installation. The renderer's `/health` checks packaged assets only and explicitly reports `renderer_unverified: true`.

Windows development rendering with Playwright 1.64.1 and sandboxed Chromium was tested locally. The pinned Linux image builds, but the tested Docker Desktop host could not launch Chromium's sandbox under its default policy. That container runtime is **not qualified**. Keep sandboxing enabled; provide a reviewed compatible deployment host. Windows production service isolation, resource enforcement and operational supervision also require deployment qualification.

## Data and access

The job captures a complete snapshot under the requesting user's current permissions. Dashboard sharing does not grant source access. Restricted, hidden, virtual and masked source fields remain excluded. The snapshot records filters, metric definitions, source counts and observation times; panels represent a bounded observation interval rather than an atomic accounting close.

Only the original enabled System User can poll, cancel or download their job. The API returns safe status metadata. Snapshots and documents are stored under the site's `private/aibyters_exports`, outside Frappe's public/private file-serving paths; there is no File document or public download URL. Native REST cannot create or change job records.

Before releasing bytes, Frappe repeats every source query and rechecks current dashboard/version/field access. All disclosed content must equal the stored snapshot, apart from designated observation timestamps. A changed value, filter, definition, business date, incomplete query or relevant permission change invalidates and removes the document. Equal aggregates establish equivalent currently authorized output, not identical contributing record IDs. This adds another query pass and can reject reports from frequently changing sources. Authorization is checked at the final request boundary; arbitrary later revocation cannot recall a downloaded file.

## Bounds and recovery

| Limit | Current behavior |
| --- | --- |
| Snapshot | Up to 12 panels, 1,000 returned rows per panel; complete results only |
| Render request/output | 1 MiB encoded request; 20 MiB document |
| Queue | Four active jobs per site; identical active requests deduplicate |
| Stored artifacts | 32 active/ready reservations, 256 MiB; active jobs reserve their maximum output |
| Deadlines | 240-second RQ job; 90-second renderer child; 10-second database statement |
| Retention | Documents expire after one hour; hourly cleanup removes expired files |
| Concurrency | One renderer request at a time; site rendering is serialized |
| Retries | Only an explicit pre-acceptance `429` is retried, at most twice; ambiguous failures are not retried |

Queued cancellation removes the queued work. Running cancellation is cooperative at execution boundaries; an in-flight query/render finishes within its bound. Client navigation cancels an active report and discards late responses. A process cleanup failure keeps the renderer slot busy until the operator restores the service, rather than admitting overlapping unknown work. Failed, cancelled and expired documents cannot be downloaded. Do not expose worker logs or private artifact paths to operators.

PDF text needs a font covering the report's characters. Configure a licensed local font with `AIBYTERS_REPORT_PDF_FONT` when necessary; unsupported glyphs fail explicitly. Chart labels use locally installed fonts. No caller-controlled HTML, scripts, fonts, paths or remote assets are loaded. Excel preserves typed cell values, including formula-looking text as text.

## Agent endpoints

All method names below are under `/api/method/aibyters_charts.` and use the caller's normal Frappe authentication and CSRF rules.

| Method | HTTP | Input / result |
| --- | --- | --- |
| `export_api.get_status` | GET | Configuration state, formats and bounds |
| `export_api.request_export` | POST | `name`, exact `modified`, `format`, optional `context`; returns job metadata |
| `export_api.get_export` | GET | `job`; returns status/progress/expiry |
| `export_api.cancel_export` | POST | `job`; cancels or requests cancellation |
| `export_api.download_export` | POST | `job`; freshly revalidates and returns a binary attachment |

Statuses are `queued`, `running`, `cancelling`, `ready`, `failed`, `cancelled` and `expired`. Poll at a modest interval, such as two seconds, and stop at a terminal status. A ready job may still be denied at download after data or access changes. Scheduled recipient distribution and cross-user report sharing are not implemented.
