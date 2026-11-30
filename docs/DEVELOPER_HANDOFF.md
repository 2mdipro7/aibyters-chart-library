# Developer handoff

This repository contains the chart library, a Vite playground, portable integration APIs and, on this branch, the Frappe Chart Studio app. Host-product deployment, a hosted rendering service and an AI model provider are separate integration steps. No provider key is needed for the included examples.

The README shows five example dashboards, Chart Studio and a custom dashboard running inside Frappe v16. Executive, Operations, Research, Risk and Quality examples share React components and styles with the playground. Dashboard Builder uses the same chart renderer with operator-selected DocTypes, fields, filters and summaries. It saves configuration and queries current permission-filtered records on load/refresh. Both Chart Studio and Dashboard Builder use 28 Free kinds and 41 additional Premium kinds. Read the [dashboard guide](FRAPPE_DASHBOARDS.md) for the API contract and limits.

The enterprise changes add explicit viewer/editor sharing, revision metadata, mapped company/branch/date context, accessible returned-data tables/CSV and permission-preserving database aggregation. Masked fields are excluded even for administrators. Current implementation and unresolved release gates are tracked in [enterprise evidence](ENTERPRISE_IMPLEMENTATION.md); operational and vulnerability reporting policies are in [SUPPORT.md](../SUPPORT.md) and [SECURITY.md](../SECURITY.md).

## First run

Use Node 24 and `pnpm@10.33.0` for library development. This Frappe branch omits the root package-manager declaration for compatibility with Bench's Yarn installer; CI pins pnpm explicitly. Browser smoke scripts use Node's built-in WebSocket and require Node 22+. For the Frappe site installation, use [the Frappe guide](../FRAPPE_README.md).

Run from the cloned repository root:

```sh
npm install --global pnpm@10.33.0
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm build:library
pnpm dev
```

These commands work in PowerShell, bash and zsh. `pnpm build:library` builds library packages in workspace dependency order and creates ESM, CommonJS and TypeScript declarations. It does not build the playground; `pnpm build:playground` does. `pnpm dev` starts Vite, normally on port 5173; use the printed URL if that port is occupied. Stop it with Ctrl+C.

`pnpm-workspace.yaml` discovers `packages/*` and `apps/*`. Keep the lockfile with dependency changes. The pinned pnpm currently warns that root `pnpm.overrides` is ignored; do not assume those overrides enforce resolved versions. Inspect the lockfile when changing dependency constraints.

## Entry points

| Location | Start here for |
| --- | --- |
| `apps/playground/src/App.tsx` | Hash routes and playground composition |
| `apps/playground/src/pages/DashboardShowcase.tsx` | Shared full dashboards; controlled host navigation or standalone hash routes |
| `apps/playground/src/pages/AdvancedShowcases.tsx` | Research, risk and quality panels with deterministic, reconciled example datasets |
| `aibyters_charts/frontend/index.tsx` | Frappe bundle exports for chart rendering and dashboard mount/unmount |
| `aibyters_charts/ai_byters_charts/page/aibyters_dashboards` | Native Desk page, route lifecycle and scoped host styles |
| `aibyters_charts/frontend/DashboardBuilder.tsx` | No-code configuration, preview, saved-dashboard lifecycle and responsive canvas |
| `aibyters_charts/dashboard_api.py` | Strict dashboard validation, permission-filtered queries, bounded aggregation and timestamp conflicts |
| `aibyters_charts/dashboard_permissions.py` | Owner/manager access restrictions for API, lists and direct DocType access |
| `aibyters_charts/ai_byters_charts/doctype/ai_byters_dashboard` | Saved configuration schema, direct-save validation and real Frappe tests |
| `aibyters_charts/license.py` | Canonical Free tier membership and signed Premium entitlement verification |
| `apps/playground/src/pages/AgentStudio.tsx` | Agent requests and governance export examples |
| `apps/playground/src/pages/AgentCoverage.tsx` | All catalog example rendering |
| `packages/spec/src` | ChartSpec/DataFrame validation and presentation controls |
| `packages/renderer/src` | Catalog, executable examples, planning and lazy native components |
| `packages/agent/src/index.ts` | Public request, adapter interface, HTTP handler and fetch SDK |
| `packages/agent/src/browser.tsx` | DOM rendering, capture, browser adapter and resource limits |
| `packages/agent/src/story.ts` | Story schema, immutable patches and linked scope |
| `packages/documents/src` | DOCX/PDF/XLSX/PPTX composition and asset conversion |
| `packages/theme/src` | Provider and scoped theme registry |
| `packages/engines/src` | Optional ECharts/GL, deck.gl, D3 and ELK adapters |
| `packages/charts-*`, `packages/core/src` | Native components and shared frame/axis/legend behavior |
| `scripts` | Build checks, browser smoke tests and benchmarks |

Useful playground URLs: `/#/ai/studio`, `/#/ai/story`, `/#/ai/coverage`, `/#/lab/responsive`. These are browser hash routes, not backend endpoints. The five conceptual infographics and `charts-infographics` package were removed; do not reintroduce them as supported agent charts. The catalog contains 69 analytical kinds.

## Integrate a host product

Choose a direct React component, `SpecChart` for a spec/data pair, or `AgentVisualization` for the validated agent contract. Import `@aibyters/theme/styles.css` once. Server discovery/planning should import `@aibyters/renderer/planner`; actual browser rendering needs a DOM. The catalog includes complete executable examples and kind-specific schemas. Common JSON controls cover styling, formatting, annotations and sources; specialized options use `spec.presentation`. Arbitrary model-generated JavaScript is not part of this contract.

The default endpoint prefix is `/visualizations`:

| Method and suffix | Purpose |
| --- | --- |
| `GET /catalog?compact=true` or `?kind=violin` | Discovery and selected schema |
| `POST /recommend` | Intent-based chart choices |
| `POST /validate` | Normalized request, plan and warnings |
| `POST /patch` | Validated immutable request revision |
| `POST /render` | SVG/PNG or composed document bytes |
| `GET /stories/schema` | Versioned story contract |
| `POST /stories/validate` | Validate all scenes |
| `POST /stories/patch` | Validated scene revision |
| `POST /stories/export` | Composed DOCX/PDF/PPTX/XLSX |

Mount `createVisualizationHandler()` in the host's Fetch-compatible server and point `createVisualizationClient({baseUrl})` at it. The host supplies `authorize`, authenticated fetch behavior and an `AgentAdapter`. Tenant/theme selectors do not grant authorization. Retain request/resource budgets and bound the host browser pool.

For local discovery and validation, after `pnpm build:library`:

```sh
node packages/agent/examples/server.mjs
```

It binds loopback port 8787. Open `http://127.0.0.1:8787/visualizations/catalog?compact=true`. Rendering needs `VISUALIZATION_ADAPTER` pointing to a local ESM file exporting `adapter` with the public `AgentAdapter` interface. A server can use a managed browser pool or trusted rendering service. `createBrowserAdapter()` requires a DOM and is not a renderer for ordinary Node. Missing render capabilities return 501.

PowerShell configuration example:

```powershell
$env:VISUALIZATION_ADAPTER = './host/visualization-adapter.mjs'
$env:PORT = '8787'
node packages/agent/examples/server.mjs
```

POSIX equivalent:

```sh
VISUALIZATION_ADAPTER=./host/visualization-adapter.mjs PORT=8787 node packages/agent/examples/server.mjs
```

The adapter path is illustrative: supply that module in your host. The example server has no production authentication configured. See the [agent guide](../packages/agent/README.md) for SDK methods, types, limits and browser lifecycle.

## Optional capabilities

Workspace development dependencies support testing these formats. A consuming product installs the optional peers for its selected capabilities:

| Capability | Runtime peers |
| --- | --- |
| Word | `docx@^9.5.1` |
| PDF | `pdf-lib@^1.17.1`; `@pdf-lib/fontkit@^1.1.1` and licensed font bytes for multilingual native text |
| Excel | `exceljs@^4.4.0` |
| PowerPoint | `pptxgenjs@^4.0.1` |
| Node SVG rasterization | `@resvg/resvg-js@^2.6.2`; unnecessary for PNG input |
| ECharts GL | `echarts@^5.6.0`, `echarts-gl@^2.0.9` |
| deck.gl | `@deck.gl/core@^9.1.0`, `@deck.gl/layers@^9.1.0` |
| D3 adapter | `d3@^7.9.0`; TypeScript consumers also need `@types/d3` |
| ELK layout | `elkjs@^0.11.0` |

Dedicated engine subpaths (`/echarts`, `/deck`, `/d3`, `/elk`, `/capabilities`) keep runtime/type requirements scoped. Engines are typed host APIs; the agent JSON contract does not accept executable engine callbacks or arbitrary engine option trees.

DOCX/PDF/PPTX use chart images and editable surrounding narrative. XLSX uses pictures plus typed source-data cells. None creates native editable Office chart objects. Editorial data appendices default off; enable `includeData` deliberately. Their default row limit is 100 with an explicit omission note; XLSX retains every supplied row unless explicitly capped. Browser SVG capture uses HTML foreignObject; prefer PNG for Office portability. The documents package rasterizes self-contained geometry SVG and does not accept foreignObject input directly.

Configure product-specific theme palettes and register client/workspace overrides from authenticated host context. The registry is in memory, not persistence or access control. Maps may fetch external geometry/tiles and need permitted networking, CORS and attribution; small countries may not resolve at coarse scales. WebGL captures the current raster frame; wait for rendering and provide a 2D fallback where needed. Review fonts, legends and dense charts at the actual export size.

## Verification

Run from the root:

```sh
pnpm typecheck
pnpm test
pnpm build:library
pnpm build:playground
node scripts/release-check.mjs
```

The release check inspects package artifacts/configuration; it does not publish. After building the playground, run Chrome smoke tests:

```sh
node scripts/coverage-smoke.mjs
node scripts/story-smoke.mjs
pnpm test:visual
```

The coverage and story scripts start their own local servers and temporary Chrome profiles; a Vite dev server is unnecessary. Their Chrome executable defaults to its standard Windows installation path. Override it when needed:

```powershell
$env:CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node scripts/story-smoke.mjs
```

```sh
CHROME_PATH=/usr/bin/google-chrome node scripts/story-smoke.mjs
```

Use the actual executable on your machine. Output overrides are documented in script headers. Inspect generated `validation.json` and images under `visual/agent-coverage` and `visual/story-smoke`; a successful download alone is not visual proof. Open DOCX/PPTX in Office or LibreOffice, check PDF pagination and verify legends, endpoint labels, units and sources. Coverage establishes renderability, not statistical validity or readiness for every host dataset.

The older `pnpm test:visual` runner additionally requires globally installed Playwright (`npm install --global playwright`) and an explicit `CHROME_PATH` outside its default Linux browser-cache path. It can exit successfully with a **skipped** message when prerequisites are absent; that is not a passing browser test. The coverage/story runners do not require Playwright.

Focused checks:

```sh
pnpm exec vitest run packages/documents/src/__tests__/documents.test.ts
pnpm --filter @aibyters/documents typecheck
pnpm --filter @aibyters/engines test:browser
node scripts/benchmark-native-layout.mjs
```

Rebuild affected packages/playground before browser checks. Keep generated reports, downloads, profiles and private source data out of commits. Package publication, deployment, host credentials and tenant access remain separate integration work.

The Frappe branch now includes an optional private report service in `apps/report-worker`. Follow [Frappe export deployment](FRAPPE_EXPORTS.md) for its dedicated queue, server-only credentials, storage retention and current-data download checks. The packaged renderer and Frappe app must come from the same revision. Configuration discovery does not certify runtime health; qualify an actual report on the target host. See [enterprise implementation evidence](ENTERPRISE_IMPLEMENTATION.md) for tested Windows/Frappe16 and scoped Credit Union/Frappe15 results and the unresolved Linux sandbox qualification.

Run the native Bench suite and browser fixtures sequentially on a shared test site: the native suite deliberately changes metadata caches. Inspect every test-category summary as well as the command exit code. Frappe can run legacy and new test categories separately. The CI workflow checks for any failed category. Worker protocol/lifecycle tests use Node's built-in test runner; full rendering additionally needs the pinned browser and document dependencies.

The optional [native Flow bridge](FRAPPE_FLOW.md) registers 12 imported tools through the app hook. Migration syncs the definitions; an administrator attaches them to an existing agent. The focused native suite is `bench --site <test-site> run-tests --module aibyters_charts.ai_byters_charts.doctype.ai_byters_dashboard.test_flow_adapter`. It needs no model provider or renderer. The bridge detects the native tool API; capability discovery does not imply that an agent, daemon or model is configured.
