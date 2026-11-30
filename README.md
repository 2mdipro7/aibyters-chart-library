# AI Byters Visual Intelligence Library

**Frappe marketplace branch:** install and use the Desk app with the [Frappe setup guide](FRAPPE_README.md). It offers seven Free chart types and a Premium advanced catalog. See the [release checklist](docs/FRAPPE_MARKETPLACE.md) for billing and submission steps still required. The original library documentation follows.

React charts, maps, diagrams and document exports for products and their AI agents. The validated agent catalog covers **69 native analytical kinds**, including violin and volcano plots, gauges, treemaps, heatmaps, maps, workflows, renewals calendars and governance visuals.

Use native React components directly, send declarative JSON through the agent SDK, or compose a multi-scene visual story. Word, PDF, PowerPoint and Excel exports contain chart images with editable surrounding text or source cells. They are genuine files, not native editable Office chart objects.

## Dashboard examples

**These two dashboards run in the standalone React playground.** They demonstrate layouts a host product can build with the library, using illustrative company data. The current Frappe app provides Chart Studio for individual charts; these multi-chart dashboard layouts have not been integrated into Frappe.

### React example: executive overview · Asterion Energy

Revenue and gross-margin trends, regional contribution, portfolio mix and an opportunity cohort funnel, with consistent currency units and a coordinated dark theme.

![Asterion Energy executive dashboard with revenue, margin, regional bars, revenue mix and opportunity funnel](docs/images/dashboard-executive.png)

### React example: operations overview · Helix Logistics

Global route connections, a regional fulfillment heatmap, delivery performance against target and hub utilization in one operating view.

![Helix Logistics dashboard with world routes, fulfillment heatmap, service trends and hub capacity](docs/images/dashboard-operations.png)

Run `pnpm dev` after the setup below, then open `http://localhost:5173/#/showcase?view=executive` or `http://localhost:5173/#/showcase?view=operations`. Use the Executive / Operations switch to change views. The layouts also adapt to mobile screens.

Start with [the dashboard source](apps/playground/src/pages/DashboardShowcase.tsx) and [scoped styles](apps/playground/src/pages/DashboardShowcase.css) to adapt the composition to your product. These examples demonstrate React dashboard composition; the [Frappe Desk app](FRAPPE_README.md) currently creates and saves individual charts. The connection map loads its world geography from unpkg.

To regenerate the screenshots from a running playground, use `node scripts/dashboard-screenshots.mjs` with Node 24 and Chrome. Set `SHOWCASE_URL` for a different port and `CHROME_PATH` when Chrome is installed elsewhere. Images are written to `docs/images/`; desktop/mobile checks are recorded under `visual/dashboard-showcase/`.

### Frappe example: Chart Studio

This screenshot was captured inside Frappe v16. Chart Studio reads permitted DocType records, maps fields to a chart, previews the result and saves the individual chart configuration. It includes the Free/Premium catalog. Shared multi-chart dashboard composition is not implemented in this release.

![Chart Studio inside Frappe Desk, displaying an individual saved revenue chart](docs/images/frappe-desk-chart.png)

Use the [Frappe installation guide](FRAPPE_README.md) for this app.

## Run locally

Use **Node 24** and **pnpm 10.33.0** for library development. The Frappe branch omits the root `packageManager` declaration so Bench's Yarn install can run; CI pins pnpm explicitly. Chrome smoke scripts require Node 22+. Frappe site requirements are in the separate setup guide.

From the repository root, these commands work in PowerShell and POSIX shells:

```sh
npm install --global pnpm@10.33.0
pnpm install --frozen-lockfile
pnpm build:library
pnpm dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. Useful routes:

| Route | Purpose |
| --- | --- |
| `/#/ai/studio` | Declarative requests, governance examples and document export |
| `/#/ai/story` | Linked regional filtering, evidence/action scenes and four-format report export |
| `/#/ai/coverage` | Execute every catalog example through the browser adapter |
| `/#/lab/responsive` | Inspect charts at narrow and wide container sizes |

No AI-provider API key is needed for these local examples. Read the [developer handoff](docs/DEVELOPER_HANDOFF.md) for architecture, host integration and verification.

## Choose the integration

| Package | Responsibility |
| --- | --- |
| `@aibyters/charts-kpi`, `charts-bi`, `charts-ds` | KPI cards, business charts, tables and statistical visuals |
| `@aibyters/charts-geo`, `charts-network`, `charts-flow`, `charts-ai` | Geographic maps, relationships, workflows and insight/recommendation cards |
| `@aibyters/charts-governance` | Calendar, policy diagram, enforcement flow, policy-gate Sankey, ROI waterfall and scorecard |
| `@aibyters/core`, `layout`, `tokens`, `theme` | Chart frames, layout, design tokens and scoped themes |
| `@aibyters/spec`, `renderer` | Typed data/spec contract, catalog, planner and native component rendering |
| `@aibyters/agent` | JSON validation, recommendations, SDK, Fetch-compatible endpoints and visual stories |
| `@aibyters/documents` | In-memory DOCX/PDF/XLSX/PPTX composition |
| `@aibyters/engines` | Opt-in ECharts GL, deck.gl, D3 and ELK adapters |
| `@aibyters/embed` | Script-based integration for non-React pages |

The five fixed-content conceptual infographics and their package have been removed. They are not data-driven chart kinds. The remaining visualization catalog supports 69 kinds.

```tsx
import '@aibyters/theme/styles.css';
import { ThemeProvider } from '@aibyters/theme';
import { LineChart } from '@aibyters/charts-bi';

const rows = [{ month: 'Jan', revenue: 12 }, { month: 'Feb', revenue: 15 }];

export function RevenueChart() {
  return <ThemeProvider theme="light">
    <LineChart title="Revenue" data={rows} index="month" categories={['revenue']} />
  </ThemeProvider>;
}
```

An agent can discover inputs with `getAgentManifest()` or the catalog endpoint, validate with `prepareVisualization()`, and render through a host adapter. Server-only planning uses `@aibyters/renderer/planner` without importing browser chart components.

```ts
import { createVisualizationClient } from '@aibyters/agent';
const client = createVisualizationClient({ baseUrl: '/visualizations' });
const options = await client.recommend('distribution');
const violin = await client.catalog('violin');
```

The SDK needs a mounted HTTP handler. The supplied Node example serves discovery/validation after a build:

```sh
node packages/agent/examples/server.mjs
```

Open `http://127.0.0.1:8787/visualizations/catalog?compact=true`. Rendering/export needs a host-provided adapter; without it those endpoints return 501. The browser adapter needs a DOM and cannot run directly in Node. Production hosts supply authentication, tenant authorization, persistence and rendering infrastructure. See the [agent guide](packages/agent/README.md).

## Verify changes

```sh
pnpm typecheck
pnpm test
pnpm build:library
pnpm build:playground
node scripts/release-check.mjs
node scripts/coverage-smoke.mjs
node scripts/story-smoke.mjs
```

Browser smoke scripts require Chrome and Node 22+. Set `CHROME_PATH` when Chrome is outside the script's default Windows installation path. The [handoff](docs/DEVELOPER_HANDOFF.md) includes Windows/POSIX examples and focused checks. Generated screenshots and downloads go under ignored `visual/` directories.

## Boundaries and installation

Use workspace packages while developing; package tarballs or a host registry can distribute builds. Package publication and deployment into a host product are separate steps.

Install optional document peers for the formats you use (`docx`, `pdf-lib`, `exceljs`, `pptxgenjs`). Optional engine peers stay outside the default chart bundle. Maps may fetch geometry or tiles and require network permission and attribution; WebGL engines require compatible browser hardware. Inspect exported labels, legends and map readiness at the intended output size.

Themes can be customized for each product or workspace. Document-export font requirements and data-appendix behavior are covered in the [document export guide](packages/documents/README.md); these are separate library capabilities from the Frappe Chart Studio app.

Read the [document export guide](packages/documents/README.md), [theme registry](packages/theme/README.md), [engine guide](packages/engines/README.md), [renderer contract](packages/renderer/README.md), and [adoption guide](docs/ADOPTION.md).

MIT licensed; preserve [LICENSE](LICENSE) notices. Dependencies retain their own licenses. Optional commercial support is available at contact@aibyters.com.
