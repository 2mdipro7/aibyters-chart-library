# AI Byters Charts

Charts, maps and diagrams for your product and its AI agents. Build interactive views in a web app, use them inside a desktop WebView, or export them into a report.

**69 chart kinds · React components · JSON agent API · Word, PDF, PowerPoint and Excel exports**

[Examples](#dashboard-examples) · [Quick start](#quick-start) · [AI agents](#connect-an-ai-agent) · [Frappe app](#install-in-frappe) · [Developer guide](docs/DEVELOPER_HANDOFF.md)

## Choose your integration

| Where you want charts | Start here |
| --- | --- |
| React web app | Import the components you need. [Integration guide](INSTALL.md) |
| Other web frameworks | Mount a chart with the script-based [embed package](packages/embed/README.md). |
| Desktop application | Render in an Electron, Tauri or WebView2 web surface. Packaging, the native bridge and desktop testing belong to the host app; this repository does not ship an `.exe` or a native Windows chart SDK. |
| AI agent | Discover chart schemas, submit JSON, validate and render through the [agent API](packages/agent/README.md). |
| Frappe Desk | Install [Chart Studio and the dashboard collection](FRAPPE_README.md). Explore complete dashboards or create charts from permitted DocType records. |
| Reports and presentations | Compose files with the [document package](packages/documents/README.md). |

This branch, `codex/frappe-marketplace`, includes both the library and the Frappe app. The same dashboard components run in the web playground and inside Frappe Desk.

## Dashboard examples

The screenshots below were captured inside **Frappe v16**. These are interactive dashboards rendered in Desk, with illustrative company data. Open **AI Byters Charts → Dashboard Examples**, or select **Dashboard examples** in Chart Studio.

### Asterion Energy · Executive overview

**Frappe Desk.** Revenue and gross margin, regional performance, portfolio mix and an opportunity funnel in one view. Hover for values and use the legend to show or hide a series.

![Asterion Energy dashboard running inside Frappe Desk, with revenue and margin trends, regional performance, portfolio mix and an opportunity funnel](docs/images/frappe-dashboard-executive.png)

### Helix Logistics · Operations overview

**Frappe Desk.** Global routes, regional fulfillment, delivery performance and hub capacity. Switch between Executive and Operations without leaving Desk.

![Helix Logistics dashboard running inside Frappe Desk, with global routes, a fulfillment heatmap, delivery performance and hub capacity](docs/images/frappe-dashboard-operations.png)

Both layouts adapt to smaller screens. In Frappe, open `/app/aibyters-dashboards/executive` or `/app/aibyters-dashboards/operations`. The standalone playground keeps the same views at `/#/showcase?view=executive` and `/#/showcase?view=operations`. Both hosts use the same [dashboard source](apps/playground/src/pages/DashboardShowcase.tsx) and [styles](apps/playground/src/pages/DashboardShowcase.css).

The dashboard collection uses bundled example data and is available on both app plans. Connecting these layouts to your own business data requires a host integration; a dashboard editor and automatic DocType binding are not included. Chart Studio remains the place to create and save individual charts from your records.

### Chart Studio · Frappe Desk

**Frappe v16.** Choose a chart, map DocType fields, preview the result and save its configuration.

![AI Byters Chart Studio inside Frappe v16, previewing a regional revenue chart from DocType records](docs/images/frappe-desk-chart.png)

## Quick start

Use **Node 24** and **pnpm 10.33.0** for library development. Run these commands in PowerShell, bash or zsh:

```sh
git clone --branch codex/frappe-marketplace https://github.com/2mdipro7/aibyters-chart-library.git
cd aibyters-chart-library
npm install --global pnpm@10.33.0
pnpm install --frozen-lockfile
pnpm build:library
pnpm dev
```

Open the URL printed by Vite, usually `http://localhost:5173`. No AI-provider key is needed for the examples.

| Playground route | What to try |
| --- | --- |
| `/#/showcase?view=executive` | The executive dashboard above |
| `/#/showcase?view=operations` | The operations dashboard above |
| `/#/ai/studio` | JSON chart requests and document export |
| `/#/ai/story` | Linked views, evidence, actions and report export |
| `/#/ai/coverage` | An executable example for every catalog kind |
| `/#/lab/responsive` | Charts at different container widths |

For another product, use workspace links, built package tarballs or your own registry. The `@aibyters/*` names below are workspace packages; public npm publication is a separate release step. See [installation](INSTALL.md) for integration details.

## Add a chart to your app

Import the theme stylesheet once, then pass data to a component:

```tsx
import '@aibyters/theme/styles.css';
import { ThemeProvider } from '@aibyters/theme';
import { LineChart } from '@aibyters/charts-bi';

const revenue = [
  { month: 'Jan', amount: 120000 },
  { month: 'Feb', amount: 148000 },
  { month: 'Mar', amount: 173000 },
];

export function RevenueChart() {
  return (
    <ThemeProvider theme="light">
      <LineChart
        title="Monthly revenue"
        data={revenue}
        index="month"
        categories={['amount']}
        seriesLabels={{ amount: 'Revenue' }}
        valueFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
      />
    </ThemeProvider>
  );
}
```

Set colors, typography and spacing through theme variables. Register product, client or workspace themes when you need several brands in the same application. Chart props control layout, labels, legends and interactions. The [theme guide](packages/theme/README.md) and [adoption guide](docs/ADOPTION.md) cover these controls.

## Connect an AI agent

Agents use a typed JSON contract: discover the available charts, read the selected schema, validate a request, then render it. Each kind declares the fields and presentation options it accepts. No model provider is required by the library.

After building the workspace, start the local discovery and validation server:

```sh
node packages/agent/examples/server.mjs
```

Open `http://127.0.0.1:8787/visualizations/catalog?compact=true`, or call it from the SDK:

```ts
import { createVisualizationClient } from '@aibyters/agent';

const charts = createVisualizationClient({
  baseUrl: 'http://127.0.0.1:8787/visualizations',
});

const suggestions = await charts.recommend('distribution');
const violin = await charts.catalog('violin');
console.log(suggestions, violin);
```

The example server handles discovery and validation immediately. Rendering and file export require a host-provided adapter; those endpoints return `501` until one is configured. Browser rendering needs a DOM. A production host supplies authentication, tenant access, persistence and rendering infrastructure.

Agents can customize the options exposed by each schema, including supported colors, formatting, labels, dimensions and presentation controls. The JSON API does not accept arbitrary JavaScript or every native component prop. Use the [agent guide](packages/agent/README.md) for request examples, endpoints, resource limits and visual stories.

## Chart catalog

The validated agent catalog contains **69 native kinds**. A few examples from each family:

| Family | Examples |
| --- | --- |
| Business performance | Line, bar, area, combo, gauge, funnel, treemap, waterfall |
| Statistical analysis | Violin, volcano, histogram, box plot, scatter, heatmap, control chart |
| Maps and relationships | Choropleth, bubble map, connection map, network, dependency tree, chord |
| Workflows and governance | Sankey, renewals calendar, policy diagram, enforcement flow, ROI waterfall, governance scorecard |
| Summaries and decisions | Metrics, targets, progress, tables, insights and recommendations |

Optional **ECharts GL, deck.gl, D3 and ELK** adapters support custom host integrations. These are separate from the native agent catalog and require their own dependencies. See the [engine guide](packages/engines/README.md).

## Install in Frappe

Chart Studio targets **Frappe v16** and ships its renderer with the app. It does not require ERPNext, pnpm or an AI-provider key for site use. Windows developers should run Bench in Linux, WSL or containers.

```sh
bench get-app --branch codex/frappe-marketplace https://github.com/2mdipro7/aibyters-chart-library.git
bench --site your-site install-app aibyters_charts
bench build --apps aibyters_charts
bench --site your-site migrate
```

Restart a production Bench with `bench restart`, or run `bench start` for development. Open **AI Byters Charts → Chart Studio** or **Dashboard Examples** in Desk. Follow the [Frappe setup guide](FRAPPE_README.md) for runtime requirements, permissions and Premium activation.

| Frappe app plan | Included chart kinds |
| --- | --- |
| Free | Metric, line, bar, column, pie, donut and table |
| Premium | The other 62 kinds, including advanced statistics, maps, flows and governance visuals |

These tiers apply to the Frappe app. The source remains MIT licensed. Premium entitlement checks are implemented; pricing, payment automation and Frappe marketplace publication remain release work. See the [release checklist](docs/FRAPPE_MARKETPLACE.md) and [validation record](docs/FRAPPE_VALIDATION.md).

## Export to reports

Use `@aibyters/documents` to compose **DOCX, PDF, PPTX and XLSX** files. Charts are embedded images; surrounding text is editable where the format supports it, and Excel can retain the source data as cells. Exports do not create native editable Office charts.

Install the optional dependencies for the formats you need. Font setup, data appendices and export sizing are covered in the [document guide](packages/documents/README.md). The Frappe app does not install the separate document-rendering service.

Maps may load external geography or tiles; the operations example loads world geometry from unpkg. Configure network access and attribution for your host, and review map readiness and label readability before exporting. WebGL adapters require compatible browser hardware.

## Development

```sh
pnpm typecheck
pnpm test
pnpm build:library
pnpm build:playground
node scripts/release-check.mjs
```

On this branch, `pnpm build` verifies the bundled Frappe assets; **`pnpm build:library` compiles the library**. The [developer handoff](docs/DEVELOPER_HANDOFF.md) covers package structure, browser checks and host integration.

To capture the Frappe dashboards, run `node tests/frappe_e2e/dashboards.mjs` against a disposable test site, with `FRAPPE_TEST_URL`, `FRAPPE_TEST_PASSWORD` and, if needed, `CHROME_PATH` set. It checks interactions and captures desktop/mobile views under `visual/frappe-dashboards/`. The reviewed desktop images are included in `docs/images/`.

For standalone React captures, start the playground and run `node scripts/dashboard-screenshots.mjs`. Both capture scripts require Node 24 and Chrome. See the [Frappe guide](FRAPPE_README.md#development-and-checks) for test-site setup.

## License

[MIT](LICENSE). Dependencies retain their own licenses. For commercial support, contact [contact@aibyters.com](mailto:contact@aibyters.com).
