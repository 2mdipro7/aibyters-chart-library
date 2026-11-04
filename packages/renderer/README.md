# @aibyters/renderer

Render a validated ChartSpec + DataFrame, or plan the component and props without a browser. The catalog exposes 69 kinds covering all 69 useful native chart, map, network, workflow, KPI, AI and governance components. The five fixed-content conceptual infographics have been removed from the library and playground.

## Server discovery and planning

Import the planner subpath on servers so discovery does not import React, Leaflet, chart widgets or WebGL runtimes:

```ts
import { CATALOG, CHART_COMPONENTS, CHART_EXAMPLES, planChart } from '@aibyters/renderer/planner';
import { parseChartSpec } from '@aibyters/spec';

const input = CHART_EXAMPLES.violin;
const plan = planChart(parseChartSpec(input.spec), input.frame);
// plan.component === 'ViolinChart'; inspect plan.warnings before exporting.
// Every CATALOG entry has component + browserOnly metadata.
```

CHART_EXAMPLES contains a complete executable JSON-safe request for **every kind**. These examples are checked against the strict schema, the catalog, the selected native component, and the native package barrel exports. Serialize them for an agent tool, a host gallery or an integration test:

```ts
const examples = JSON.parse(JSON.stringify(CHART_EXAMPLES));
for (const entry of CATALOG) {
  const { spec, frame } = examples[entry.kind];
  const plan = planChart(spec, frame);
}
```

## React rendering and export readiness

```tsx
import { SpecChart, ensureChartComponent } from '@aibyters/renderer';
import { planChart } from '@aibyters/renderer/planner';

const plan = planChart(spec, frame);
await ensureChartComponent(plan.component); // before deterministic browser capture

<SpecChart spec={spec} frame={frame}
  chartProps={{ variant: 'plain', height: 360, legend: false, animate: false }} />;
```

Maps, networks and FlowChart are loaded lazily. Ordinary React hosts can render SpecChart directly; its loading fallback exposes `data-chart-pending="true"`. Capture hosts must await ensureChartComponent and any map imagery/fonts, then wait for layout to settle. The preload resolves the module; it does not claim that remote map tiles have loaded. These visuals require a browser for rendering, while planning remains server-safe.

registerComponent(name, component) remains available to hosts. The in-process chartProps escape hatch forwards native props and can override plan props; it is trusted application code, not the public JSON validation contract. Agent-level declarative style/formatting controls are defined by @aibyters/agent.

## Catalog kinds

| Family | Kinds |
| --- | --- |
| KPI | metric, delta, target, sparkline, severity, progress, metric_strip |
| Cartesian and comparisons | line, area, stacked_area, bar, column, combo, ranked_bar, lollipop, pareto, diverging_bar, dumbbell, slope, paired_bar |
| Composition and performance | pie, donut, treemap, waffle, progress_rings, radial_bar, composition_band, polar_area, funnel, waterfall, gauge, bullet, radar |
| Tables and strategy | table, matrix, timeline, status_strip, scatter, bubble, competitive_positioning, swot, pestle, risk_matrix |
| Data science | forecast, anomaly, histogram, box_plot, heatmap, control, violin, candlestick, volcano |
| Geography | choropleth, bubble_map, connection_map, tile_map |
| Networks and workflows | network, dependency_tree, chord, flow |
| AI | insight, recommendation |
| Governance | renewals_calendar, policy_diagram, enforcement_flow, policy_gate_sankey, roi_waterfall, governance_scorecard |

## Data shapes and interpretation

All encodings name flat DataFrame columns. No serialized function, executable code or arbitrary React node is required. Field metadata supplies human labels and number/currency/date formatting. Missing required columns and semantically invalid data produce a DataTable plan with actionable warnings; no advertised kind intentionally falls back because its renderer is missing.

- **Color grouping:** line, area, stacked_area, bar and column accept a color dimension. Long rows pivot into named series; repeated dimension/group pairs sum their numeric measures. Multiple measures generate group/measure series. Missing observations remain gaps. More than 200 generated series requires aggregation.
- **Matrix:** rows and columns name dimension columns; values names numeric measures. Duplicate row/column cells sum. Multiple measures produce separate labeled columns. Null values do not become zero.
- **Violin / box plot:** one row per observation, with group and value encodings. Observations remain grouped; null/non-numeric observations are omitted with a warning. Histogram uses a single value column.
- **Volcano:** effect is an already-computed signed log2 effect; significance is already-computed nonnegative −log10 adjusted p. The library does not invent statistical tests or apply FDR adjustment. Configure pThreshold/fcThreshold and domain-specific axis/series labels in presentation.
- **Control:** presentation requires finite mean/lcl/ucl with lcl <= mean <= ucl. Limits are supplied evidence, not estimates calculated from the plotted values.
- **Forecast:** actual, forecast, lowerBound and upperBound stay separate. Null actual/forecast periods remain null; reversed bounds are rejected. Use seriesLabels to distinguish forecasts and planning ranges.
- **OHLC:** candlestick maps date/open/high/low/close. Invalid low/high relationships produce warnings rather than an impossible candle.
- **Maps:** bubble_map/tile_map map name/longitude/latitude and optional details; bubble_map also requires value. The planner emits [longitude, latitude] for BubbleMap and [latitude, longitude] for TileMap. Tile center uses [latitude, longitude]. connection_map uses one row per source/target route with explicit coordinates for both endpoints. Coordinates are range checked. Choropleth region values must match the host map's region names/IDs; low-resolution geometry may omit small countries, so preserve a complete value key where needed.
- **Networks:** network and chord use source/target edge rows and optional/nonnegative numeric weights. Chord duplicates sum directionally; symmetric inputs will count both directions. Network nodes are derived from edge endpoints. Chord is bounded to 100 nodes. dependency_tree uses unique id/name and nullable parent; missing parents and parent cycles are rejected; a forest receives a labeled super-root.
- **Flow:** one row declares id/label/type/x/y and optionally target/edgeLabel. Repeat identical node fields for multiple outgoing edges. Types are process, decision, swimlane, group, startEnd and document. Optional parent/width/height/subtitle columns and viewport/interaction switches are declarative. Edges must reference declared nodes; parent relationships must not cycle. Workflow edges may represent iterative loops. Include the charts-flow stylesheet in hosts that do not automatically load package CSS.
- **SWOT / PESTLE:** category/text rows use the documented native category keys, not a single free-text paragraph. Risk matrix likelihood and impact are integers from 1 to 5.

## Supported presentation controls

The kind-specific strict schemas expose implemented native controls: line curve/yDomain/showDots/referenceLines; scatter/bubble axis labels, size range and reference lines; radar scale/fill; gauge bounds/bands/target/sweep/caption; heatmap domain/order/color scale; volcano thresholds/labels; grouped-distribution bandwidth/medians/outliers; histogram bins; supplied control limits; timeline categories; tile-map viewport/tiles; and flow viewport/interaction settings. Inspect ChartSpecSchema or the generated agent input schema for exact fields. Unknown fields fail validation instead of disappearing.

The legacy area presentation.mode='stacked' remains supported alongside the explicit stacked_area kind. Line curve='smooth' maps to the native monotone curve. Supported options are forwarded; axes or event callbacks not represented in a kind's schema remain host-native APIs rather than claimed JSON capabilities.
