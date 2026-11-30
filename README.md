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
| Frappe Desk | Install [Chart Studio and Dashboard Builder](FRAPPE_README.md). Choose DocTypes, map fields and customize dashboards without coding. |
| Reports and presentations | Compose files with the [document package](packages/documents/README.md). |

This branch, `frappe-marketplace`, includes both the library and the Frappe app. The same dashboard components run in the web playground and inside Frappe Desk.

## Dashboard examples

The screenshots below were captured inside **Frappe v16**. These are interactive dashboards rendered in Desk, with illustrative company data. Open **AI Byters Charts → Dashboard Examples**, or select **Dashboard examples** in Chart Studio.

### Asterion Energy · Executive overview

**Frappe Desk.** Revenue and gross margin, regional performance, portfolio mix and an opportunity funnel in one view. Hover for values and use the legend to show or hide a series.

![Asterion Energy dashboard running inside Frappe Desk, with revenue and margin trends, regional performance, portfolio mix and an opportunity funnel](docs/images/frappe-dashboard-executive.png)

### Helix Logistics · Operations overview

**Frappe Desk.** Global routes, regional fulfillment, delivery performance and hub capacity. Switch between all five dashboards without leaving Desk.

![Helix Logistics dashboard running inside Frappe Desk, with global routes, a fulfillment heatmap, delivery performance and hub capacity](docs/images/frappe-dashboard-operations.png)

### Northstar Materials · Research insights

**Frappe Desk.** Screen 32 materials with a volcano plot, select a point to inspect its effect and adjusted p-value, then compare follow-up strength measurements with violin plots, averages and a histogram.

![Northstar Materials research dashboard inside Frappe Desk, showing a volcano plot, violin distributions, formulation means and a histogram](docs/images/frappe-dashboard-research.png)

### Meridian Group · Risk intelligence

**Frappe Desk.** Place five operational risks on a numbered likelihood–impact matrix. Compare exposure scores, mitigation progress and the severity mix, with the same risk IDs across panels.

![Meridian Group risk dashboard inside Frappe Desk, showing a risk matrix, exposure scores, mitigation progress and severity mix](docs/images/frappe-dashboard-risk.png)

### Arcwell Manufacturing · Process quality

**Frappe Desk.** Follow 24 batch measurements against control limits, inspect the two out-of-control readings, compare shift distributions and prioritize defect categories with a Pareto chart.

![Arcwell Manufacturing quality dashboard inside Frappe Desk, showing process control, a measurement histogram, box plots and a Pareto chart](docs/images/frappe-dashboard-quality.png)

All five layouts adapt to smaller screens. In Frappe, open `/app/aibyters-dashboards/{view}`; in the standalone playground, open `/#/showcase?view={view}`. Choose `executive`, `operations`, `research`, `risk` or `quality`. Both hosts use the same [dashboard source](apps/playground/src/pages/DashboardShowcase.tsx), [analytical panels](apps/playground/src/pages/AdvancedShowcases.tsx) and [styles](apps/playground/src/pages/DashboardShowcase.css).

The dashboard collection uses bundled example data and is available on both app plans. Choose **Build with my data** to start a matching layout in Dashboard Builder, then select your DocTypes and fields. Premium charts require Premium when connected to your records.

### Your records · Your dashboard

Open **AI Byters Charts → Dashboard Builder**. Start from a blank canvas or one of five layouts, choose readable DocTypes, map fields and add filters. Summarize records by count, sum, average, minimum or maximum, with category and date groups. Set panel sizes, colors, number formats and the dashboard theme, then save and bookmark the result.

![Saved revenue and risk dashboard inside Frappe, querying persisted DocType records](docs/images/frappe-bound-dashboard.png)

![No-code dashboard builder inside Frappe, with DocType selection, groups, measures and field mapping](docs/images/frappe-dashboard-builder.png)

These captures use records stored in a disposable Frappe test site. Reopening or refreshing a saved dashboard queries current records and rechecks permissions. Database summaries refuse incomplete grouped results; individual-record charts have explicit truncation warnings. Team sharing, mapped dashboard filters and accessible data tables are included. See the [operator guide](docs/FRAPPE_DASHBOARDS.md) for field recipes, limits and the dashboard API.

Premium panels use the same field-binding workflow. This saved research dashboard reads 48 DocType measurements into volcano, violin, control and box plots:

![Research dashboard inside Frappe, with volcano, violin, control and box plots bound to stored measurements](docs/images/frappe-bound-research.png)

### Chart Studio · Frappe Desk

**Frappe v16.** Choose a chart, map DocType fields, preview the result and save its configuration.

![AI Byters Chart Studio inside Frappe v16, previewing a regional revenue chart from DocType records](docs/images/frappe-desk-chart.png)

## Quick start

Use **Node 24** and **pnpm 10.33.0** for library development. Run these commands in PowerShell, bash or zsh:

```sh
git clone --branch frappe-marketplace https://github.com/2mdipro7/aibyters-chart-library.git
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
| `/#/showcase?view=research` | Volcano screening, violin distributions and follow-up measurements |
| `/#/showcase?view=risk` | Risk matrix, exposure and mitigation |
| `/#/showcase?view=quality` | Control limits, box plots, histogram and Pareto analysis |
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

Inside Frappe, [native Flow tools](docs/FRAPPE_FLOW.md) let an agent discover permitted sources, prepare and preview dashboard drafts, read saved panels and request private reports. They use the Flow session owner's existing access. Flow is optional; ordinary dashboards work on sites without it.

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

Chart Studio declares **Frappe 15.109+ and v16** compatibility and ships its renderer with the app. Frappe 16.61.0 has the broadest test coverage; v15 integration qualification is in progress. It does not require ERPNext, pnpm or an AI-provider key for site use. Windows developers should run Bench in Linux, WSL or containers.

```sh
bench get-app --branch frappe-marketplace https://github.com/2mdipro7/aibyters-chart-library.git
bench --site your-site clear-cache
bench --site your-site install-app aibyters_charts
bench build --apps aibyters_charts
bench --site your-site migrate
```

Restart a production Bench with `bench restart`, or run `bench start` for development. Open **AI Byters Charts → Dashboard Builder**, **Chart Studio** or **Dashboard Examples** in Desk. Follow the [Frappe setup guide](FRAPPE_README.md) for runtime requirements, permissions and Premium activation.

| Frappe app plan | Included chart kinds |
| --- | --- |
| Free · 28 kinds | Metric, delta, target, progress, sparkline, line, area, stacked area, bar, column, ranked bar, lollipop, pie, donut, scatter, bubble, combo, funnel, gauge, treemap, heatmap, histogram, risk matrix, waterfall, table, violin, box plot and control chart |
| Premium · 41 more kinds | Includes volcano, maps, Sankeys, workflows and governance visuals |

Free covers everyday reporting, distributions and risk assessment. Every dashboard example is open to either plan, so you can explore the advanced visuals before activating Premium for your own records.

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
