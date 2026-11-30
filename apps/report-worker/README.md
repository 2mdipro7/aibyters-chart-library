# Optional report worker

This private, stateless service turns complete Frappe dashboard snapshots into DOCX, PDF, XLSX or PPTX. It uses the packaged Frappe chart bundle and `@aibyters/documents`; it has no database access, scheduling, or persistent report storage. `/health` returns `assets_ready`, `renderer_unverified: true`, and supported formats. The asset check returns 503 until the chart bundle exposes `renderSnapshotPanel`; it does not verify the browser, dependencies, or an end-to-end render.

## Local install and start

Use Node 20+ and pnpm 10.33.0. From the repository root, after rebuilding the checked-in Frappe chart assets:

```sh
pnpm install --frozen-lockfile
pnpm --filter @aibyters/documents build
pnpm --filter @aibyters/report-worker exec playwright install chromium
AIBYTERS_REPORT_TOKEN='replace-with-a-random-secret-at-least-32-characters' pnpm --filter @aibyters/report-worker start
```

On PowerShell, set `$env:AIBYTERS_REPORT_TOKEN` before starting instead. The token is required and must be at least 32 characters. Default bind is `127.0.0.1:8790`; set `AIBYTERS_REPORT_BIND` and `PORT` explicitly to change it. Keep the service private, use a secure transport or trusted host network, and restrict access to trusted Frappe callers. The bearer token is a shared service credential, not user authorization: Frappe must check each user's rights before assembling and sending a snapshot. Never expose the token to a browser.

POST `/v1/render`, with `Authorization: Bearer <token>` and JSON `{ "format": "pdf", "snapshot": ... }`. Snapshot is the output of `snapshot_api.create_snapshot`, including its `snapshot_id`. The response is the document binary and its MIME type and filename. The snapshot describes a bounded observation interval, not an atomic database snapshot. Results must be complete, without warnings; the service rejects unsupported chart plans or planning warnings rather than producing a misleading image. Limits are one active request, 1 MiB JSON, 12 panels, 1,000 rows per panel, 20 MiB output, a 30-second request-body deadline, and a 90-second child render deadline. Busy returns 429; timeout returns 504. Disconnects and timeouts terminate the render process tree. The worker holds its single slot until cleanup completes; if termination cannot be confirmed, it stays busy and must be restarted after an operator checks the process tree. The worker does not write reports to disk; Chromium may use its normal temporary profile until it exits.

PDF's built-in font has limited glyph coverage. For other scripts, set `AIBYTERS_REPORT_PDF_FONT` to an administrator-provisioned licensed TTF/OTF file readable by the worker. Missing glyphs cause an explicit PDF font error. Caller data cannot select fonts. Chart labels use fonts installed in the container; install licensed fonts covering your data as needed. No user-supplied HTML, scripts, paths or remote fonts are loaded. Browser network requests are blocked. The service must still run inside a host/container with appropriate egress and resource restrictions; a blocked browser route is not a substitute for a network boundary.

## Container

From the repository root: `docker compose -f apps/report-worker/compose.example.yaml build` and `docker compose -f apps/report-worker/compose.example.yaml up -d`, with `AIBYTERS_REPORT_TOKEN` exported first. Attach Frappe to the same private network and configure it to use `http://report-worker:8790`. The example intentionally does not publish a host port. The image runs as `pwuser`; keep Chromium sandboxing enabled. Docker's default seccomp profile may prevent Chromium's sandbox from launching on some hosts; configure a reviewed Chromium-compatible seccomp/user-namespace policy for that host, rather than adding `--no-sandbox`. Browser sandbox support and fonts must be verified on the deployment host. The image build accesses package registries; the running service does not need external network access.

Run `pnpm --filter @aibyters/report-worker test` for validation tests. Full rendering also requires the current vendor bundle, installed Chromium and document dependencies.
