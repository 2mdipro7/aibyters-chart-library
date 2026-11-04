import { mapSeries } from "./series";
import type { ChartSpec, DataFrame, Primitive } from "@aibyters/spec";
import type { RenderPlan } from "./plan";
import { axisFormatter, formatCell, type FormatOptions } from "./format";

const text = (v: Primitive | undefined): string => v instanceof Date ? v.toISOString() : v == null ? "" : String(v);
const finite = (v: Primitive | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const adaptedKinds = new Set(["matrix", "forecast", "anomaly", "stacked_area", "radar", "scatter", "bubble", "radial_bar", "timeline", "bullet", "polar_area", "composition_band", "paired_bar", "status_strip", "competitive_positioning", "swot", "pestle", "risk_matrix", "histogram", "box_plot", "control", "violin", "candlestick", "volcano", "choropleth", "bubble_map", "connection_map", "tile_map", "network", "dependency_tree", "chord", "metric_strip", "flow"]);

/** Flat-row adapters for JSON transports. No executable callbacks enter the request. */
export function planExtendedChart(spec: ChartSpec, frame: DataFrame, format: FormatOptions): RenderPlan | undefined {
  if (!adaptedKinds.has(spec.kind)) return undefined;
  const rows = frame.rows;
  const fields = new Map(frame.fields.map(f => [f.key, f]));
  const base = { title: spec.title, description: spec.description };
  const warnings: string[] = [];
  const fallback = (why: string): RenderPlan => ({ component: "DataTable", props: { ...base, data: rows, columns: frame.fields.map(f => ({ key: f.key, header: f.label })) }, warnings: [why] });
  const label = (key: string) => fields.get(key)?.label ?? key;
  const formatter = (keys: string[]) => axisFormatter(keys.map(k => fields.get(k)), format);
  const done = (component: string, props: Record<string, unknown>): RenderPlan => ({ component, props: { ...base, ...props }, warnings });
  const allKeys = Object.values(spec.encodings).flatMap(v => v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const missing = allKeys.filter(k => !fields.has(k) && !rows.some(r => k in r));
  if (missing.length) return fallback(`Missing data columns: ${missing.join(", ")}`);
  const finiteRows = (keys: string[]) => rows.every(r => keys.every(k => finite(r[k])));

  switch (spec.kind) {
    case "forecast": {
      const e = spec.encodings;
      if (rows.some(r => [e.actual, e.forecast, e.lowerBound, e.upperBound].some(k => r[k] != null && !finite(r[k])))) return fallback("Forecast measures must be finite numbers or null.");
      if (rows.some(r => finite(r[e.lowerBound]) && finite(r[e.upperBound]) && Number(r[e.lowerBound]) > Number(r[e.upperBound]))) return fallback("Forecast lower bound cannot exceed upper bound.");
      return done("ForecastBand", { data: rows, index: e.time, actualKey: e.actual, forecastKey: e.forecast, lowerBandKey: e.lowerBound, upperBandKey: e.upperBound, valueFormatter: formatter([e.actual, e.forecast]), seriesLabels: { [e.actual]: label(e.actual), [e.forecast]: label(e.forecast), ...spec.presentation?.seriesLabels } });
    }
    case "anomaly": {
      const e = spec.encodings;
      if (!finiteRows([e.value]) || rows.some(r => typeof r[e.isAnomaly] !== "boolean")) return fallback("Anomaly values must be finite numbers and anomaly flags must be booleans.");
      return done("AnomalyTimeline", { data: rows, index: e.time, valueKey: e.value, anomalyKey: e.isAnomaly, ...spec.presentation, valueFormatter: formatter([e.value]) });
    }
    case "matrix": {
      const e = spec.encodings;
      if (!e.rows.length || !e.columns.length || !e.values.length) return fallback("Matrix rows, columns and values each need at least one field.");
      const byRow = new Map<string, Record<string, Primitive>>();
      const columns = new Map<string, { key: string; header: string }>();
      for (const r of rows) {
        const rowLabel = e.rows.map(k => text(r[k])).join(" / ");
        const colLabel = e.columns.map(k => text(r[k])).join(" / ");
        let output = byRow.get(rowLabel);
        if (!output) { output = { __row: rowLabel }; byRow.set(rowLabel, output); }
        for (const measure of e.values) {
          if (r[measure] == null) continue;
          if (!finite(r[measure])) return fallback("Matrix values must be finite numbers or null.");
          const header = e.values.length === 1 ? colLabel : colLabel + " / " + label(measure);
          let column = columns.get(header);
          if (!column) { column = { key: "cell" + columns.size, header }; columns.set(header, column); }
          output[column.key] = Number(output[column.key] ?? 0) + Number(r[measure]);
        }
      }
      return done("MatrixTable", { data: [...byRow.values()], rowKey: "__row", columns: [{ key: "__row", header: e.rows.map(label).join(" / ") }, ...columns.values()], valueFormatter: formatter(e.values) });
    }
    case "stacked_area": return done("StackedAreaChart", { ...mapSeries(frame, spec.encodings.x, spec.encodings.y, spec.encodings.color), valueFormatter: formatter(spec.encodings.y) });
    case "radar": return done("RadarChart", { data: rows, index: spec.encodings.index, categories: spec.encodings.values, seriesLabels: Object.fromEntries(spec.encodings.values.map(k => [k, label(k)])), ...spec.presentation, valueFormatter: formatter(spec.encodings.values) });
    case "scatter":
    case "bubble": {
      const e = spec.encodings;
      if (!finiteRows([e.x, e.y, ...(e.size ? [e.size] : [])])) return fallback("Scatter and bubble measures must be finite numbers.");
      if (e.size && rows.some(r => Number(r[e.size!]) < 0)) return fallback("Bubble sizes cannot be negative.");
      return done(spec.kind === "scatter" ? "ScatterChart" : "BubbleChart", { data: rows, xKey: e.x, yKey: e.y, sizeKey: e.size, nameKey: e.name, groupKey: e.group, xLabel: label(e.x), yLabel: label(e.y), xFormatter: (v: number) => formatCell(v, fields.get(e.x), format), yFormatter: (v: number) => formatCell(v, fields.get(e.y), format), ...spec.presentation });
    }
    case "radial_bar":
    case "polar_area":
    case "composition_band": {
      const e = spec.encodings;
      if (!finiteRows([e.value]) || rows.some(r => Number(r[e.value]) < 0)) return fallback("Part-of-whole values must be finite nonnegative numbers.");
      const data = rows.map(r => ({ name: text(r[e.name]), value: Number(r[e.value]) }));
      return done({ radial_bar: "RadialBarChart", polar_area: "PolarAreaChart", composition_band: "CompositionBandChart" }[spec.kind], { data, dataKey: "value", nameKey: "name", ...("presentation" in spec ? spec.presentation : {}), valueFormatter: formatter([e.value]) });
    }
    case "timeline": {
      const e = spec.encodings;
      if (rows.some(r => !Number.isFinite(Date.parse(text(r[e.date]))))) return fallback("Timeline dates must be parseable calendar dates or ISO timestamps.");
      return done("TimelineChart", { events: rows.map(r => ({ date: text(r[e.date]), label: text(r[e.label]), category: e.category ? text(r[e.category]) : undefined, description: e.description ? text(r[e.description]) : undefined })) });
    }
    case "bullet": {
      const e = spec.encodings;
      if (!finiteRows([e.actual, e.target, ...(e.comparative ? [e.comparative] : [])])) return fallback("Bullet values and targets must be finite numbers.");
      return done("BulletChart", { rows: rows.map(r => ({ label: text(r[e.name]), actual: r[e.actual], target: r[e.target], comparative: e.comparative ? r[e.comparative] : undefined, ranges: spec.presentation?.ranges })), max: spec.presentation?.max, valueFormatter: formatter([e.actual, e.target]) });
    }
    case "paired_bar": {
      const e = spec.encodings;
      if (!finiteRows([e.a, e.b])) return fallback("Paired values must be finite numbers.");
      return done("PairedBarChart", { data: rows.map(r => ({ name: text(r[e.name]), a: r[e.a], b: r[e.b] })), aLabel: label(e.a), bLabel: label(e.b), ...spec.presentation, valueFormatter: formatter([e.a, e.b]) });
    }
    case "status_strip": {
      const e = spec.encodings;
      return done("StatusStripChart", { data: rows.map(r => ({ label: text(r[e.label]), status: text(r[e.status]), count: e.count && finite(r[e.count]) ? r[e.count] : undefined })), ...spec.presentation });
    }
    case "competitive_positioning": {
      const e = spec.encodings;
      if (!finiteRows([e.x, e.y, ...(e.size ? [e.size] : [])])) return fallback("Positioning coordinates and sizes must be finite numbers.");
      return done("CompetitivePositioningChart", { data: rows.map(r => ({ name: text(r[e.name]), x: r[e.x], y: r[e.y], z: e.size ? r[e.size] : undefined })), ...spec.presentation });
    }
    case "swot":
    case "pestle": {
      const e = spec.encodings;
      const keys = spec.kind === "swot" ? ["strengths", "weaknesses", "opportunities", "threats"] : ["political", "economic", "sociocultural", "technological", "legal", "environmental"];
      const data: Record<string, string[]> = Object.fromEntries(keys.map(k => [k, []]));
      for (const r of rows) { const key = text(r[e.category]).trim().toLowerCase(); if (!keys.includes(key)) return fallback("Unknown " + spec.kind + " category: " + key + ". Use " + keys.join(", ")); data[key].push(text(r[e.text])); }
      return done(spec.kind === "swot" ? "SWOTAnalysisCard" : "PestleAnalysisCard", { data });
    }
    case "risk_matrix": {
      const e = spec.encodings;
      if (!finiteRows([e.likelihood, e.impact]) || rows.some(r => [r[e.likelihood], r[e.impact]].some(v => !Number.isInteger(v) || Number(v) < 1 || Number(v) > 5))) return fallback("Risk likelihood and impact must be integers from 1 to 5.");
      return done("RiskMatrixChart", { data: rows.map((r, i) => ({ id: e.id ? text(r[e.id]) : "risk" + i, name: text(r[e.name]), likelihood: r[e.likelihood], impact: r[e.impact] })) });
    }
    case "histogram": {
      const key = spec.encodings.value;
      const values = rows.map(r => r[key]).filter(finite);
      if (values.length !== rows.length) warnings.push("Null or nonnumeric histogram observations were omitted.");
      return done("HistogramChart", { data: values, ...spec.presentation });
    }
    case "box_plot":
    case "violin": {
      const e = spec.encodings;
      const groups = new Map<string, number[]>();
      let omitted = 0;
      for (const r of rows) { if (!finite(r[e.value])) { omitted++; continue; } const name = text(r[e.group]); if (!groups.has(name)) groups.set(name, []); groups.get(name)!.push(Number(r[e.value])); }
      if (omitted) warnings.push(`${omitted} null or nonnumeric observations were omitted.`);
      return done(spec.kind === "violin" ? "ViolinChart" : "BoxPlotChart", { data: [...groups].map(([label, values]) => ({ label, values })), ...spec.presentation, valueFormatter: formatter([e.value]) });
    }
    case "control": {
      const e = spec.encodings;
      if (!finiteRows([e.value])) return fallback("Control observations must be finite numbers.");
      return done("ControlChart", { data: rows, index: e.time, valueKey: e.value, ...spec.presentation, valueFormatter: formatter([e.value]) });
    }
    case "candlestick": {
      const e = spec.encodings;
      if (!finiteRows([e.open, e.high, e.low, e.close])) return fallback("OHLC observations must be finite numbers.");
      if (rows.some(r => Number(r[e.low]) > Math.min(Number(r[e.open]), Number(r[e.close])) || Number(r[e.high]) < Math.max(Number(r[e.open]), Number(r[e.close])))) return fallback("OHLC requires low <= open/close <= high.");
      return done("CandlestickChart", { data: rows.map(r => ({ date: text(r[e.date]), open: r[e.open], high: r[e.high], low: r[e.low], close: r[e.close] })), ...spec.presentation });
    }
    case "volcano": {
      const e = spec.encodings;
      if (!finiteRows([e.effect, e.significance]) || rows.some(r => Number(r[e.significance]) < 0)) return fallback("Volcano effects must be finite and -log10 adjusted-p values nonnegative.");
      return done("VolcanoPlot", { data: rows.map((r, i) => ({ id: e.id ? text(r[e.id]) : "point" + i, name: e.name ? text(r[e.name]) : undefined, x: r[e.effect], y: r[e.significance] })), ...spec.presentation });
    }
    case "choropleth": {
      const e = spec.encodings;
      const values = rows.filter(r => finite(r[e.value]));
      if (values.length !== rows.length) warnings.push("Null or nonnumeric country values were omitted rather than displayed as zero.");
      return done("ChoroplethMap", { data: values.map(r => ({ region: text(r[e.region]), value: r[e.value] })), ...spec.presentation });
    }
    case "bubble_map":
    case "tile_map": {
      const e = spec.encodings;
      if (!finiteRows([e.longitude, e.latitude]) || rows.some(r => Math.abs(Number(r[e.longitude])) > 180 || Math.abs(Number(r[e.latitude])) > 90)) return fallback("Map coordinates must be finite longitude [-180,180] and latitude [-90,90].");
      if (e.value && (!finiteRows([e.value]) || rows.some(r => Number(r[e.value!]) < 0))) return fallback("Map values must be finite nonnegative numbers.");
      return done(spec.kind === "tile_map" ? "TileMap" : "BubbleMap", { data: rows.map(r => ({ name: text(r[e.name]), coordinates: spec.kind === "tile_map" ? [r[e.latitude], r[e.longitude]] : [r[e.longitude], r[e.latitude]], value: e.value ? r[e.value] : undefined, details: "details" in e && e.details ? text(r[e.details]) : undefined })), ...(spec.kind === "tile_map" ? spec.presentation : {}) });
    }
    case "connection_map": {
      const e = spec.encodings;
      if (!finiteRows([e.sourceLongitude, e.sourceLatitude, e.targetLongitude, e.targetLatitude])) return fallback("Connection coordinates must be finite numbers.");
      const points: { name: string; coordinates: [number, number] }[] = [], lookup = new Map<string, number>(), connections: { from: number; to: number; value?: number }[] = [];
      for (const r of rows) {
        const point = (nameKey: string, lon: string, lat: string) => { const coordinates: [number, number] = [Number(r[lon]), Number(r[lat])]; if (Math.abs(coordinates[0]) > 180 || Math.abs(coordinates[1]) > 90) return -1; const key = JSON.stringify([text(r[nameKey]), coordinates]); if (!lookup.has(key)) { lookup.set(key, points.length); points.push({ name: text(r[nameKey]), coordinates }); } return lookup.get(key)!; };
        const from = point(e.source, e.sourceLongitude, e.sourceLatitude), to = point(e.target, e.targetLongitude, e.targetLatitude);
        if (from < 0 || to < 0) return fallback("Connection coordinates are outside geographic bounds.");
        connections.push({ from, to, value: e.value && finite(r[e.value]) ? Number(r[e.value]) : undefined });
      }
      return done("ConnectionMap", { points, connections });
    }
    case "network":
    case "chord": {
      const e = spec.encodings;
      const names = [...new Set(rows.flatMap(r => [text(r[e.source]), text(r[e.target])]))];
      if (names.some(n => !n)) return fallback("Network source and target identifiers must be nonempty.");
      if (e.value && (!finiteRows([e.value]) || rows.some(r => Number(r[e.value!]) < 0))) return fallback("Network weights must be finite nonnegative numbers.");
      const index = new Map(names.map((n, i) => [n, i]));
      if (spec.kind === "chord" && names.length > 100) return fallback("Chord diagrams support at most 100 distinct nodes; aggregate the interaction table first.");
      if (spec.kind === "chord") { const matrix = names.map(() => names.map(() => 0)); for (const r of rows) matrix[index.get(text(r[e.source]))!]![index.get(text(r[e.target]))!]! += Number(r[e.value!]); return done("ChordDiagram", { labels: names, matrix }); }
      const groups = new Map<string, number>();
      for (const r of rows) { if ("sourceGroup" in e && e.sourceGroup && finite(r[e.sourceGroup])) groups.set(text(r[e.source]), Number(r[e.sourceGroup])); if ("targetGroup" in e && e.targetGroup && finite(r[e.targetGroup])) groups.set(text(r[e.target]), Number(r[e.targetGroup])); }
      return done("NetworkGraph", { nodes: names.map(id => ({ id, label: id, group: groups.get(id) })), links: rows.map(r => ({ source: text(r[e.source]), target: text(r[e.target]), value: e.value ? r[e.value] : undefined })) });
    }
    case "dependency_tree": {
      const e = spec.encodings;
      type Node = { name: string; children: Node[] };
      const nodes = new Map<string, Node>(), parents = new Map<string, string>();
      for (const r of rows) { const id = text(r[e.id]), parent = text(r[e.parent]); if (!id || nodes.has(id)) return fallback("Dependency nodes require unique nonempty ids."); nodes.set(id, { name: text(r[e.name]), children: [] }); parents.set(id, parent); }
      const roots: Node[] = [];
      for (const [id, parent] of parents) { if (parent) { if (!nodes.has(parent)) return fallback("Dependency parent not found: " + parent); const seen = new Set([id]); let ancestor = parent; while (ancestor) { if (seen.has(ancestor)) return fallback("Dependency tree contains a cycle."); seen.add(ancestor); ancestor = parents.get(ancestor) ?? ""; } nodes.get(parent)!.children.push(nodes.get(id)!); } else roots.push(nodes.get(id)!); }
      const data = roots.length === 1 ? roots[0] : { name: spec.presentation?.rootLabel ?? spec.title, children: roots };
      return done("DependencyTree", { data, orientation: spec.presentation?.orientation });
    }
    case "metric_strip": {
      const e = spec.encodings;
      return done("MetricStrip", { items: rows.map(r => ({ label: text(r[e.label]), value: formatCell(r[e.value], fields.get(e.value), format), sub: e.sub ? text(r[e.sub]) : undefined, delta: e.delta && finite(r[e.delta]) ? r[e.delta] : undefined })), ...spec.presentation });
    }
    case "flow": {
      const e = spec.encodings;
      const allowed = ["process", "decision", "swimlane", "group", "startEnd", "document"];
      const nodes = new Map<string, Record<string, unknown>>(), edges: Record<string, unknown>[] = [];
      for (const r of rows) {
        const id = text(r[e.id]), type = text(r[e.type]);
        if (!id || !allowed.includes(type) || !finite(r[e.x]) || !finite(r[e.y])) return fallback("Flow nodes require a nonempty id, one of the six supported node types and finite x/y coordinates.");
        const node = { id, type, position: { x: r[e.x], y: r[e.y] }, ...(e.parent && r[e.parent] ? { parentId: text(r[e.parent]) } : {}), style: { ...(e.width && finite(r[e.width]) ? { width: r[e.width] } : {}), ...(e.height && finite(r[e.height]) ? { height: r[e.height] } : {}) }, data: { label: text(r[e.label]), ...(e.subtitle ? { subtitle: text(r[e.subtitle]) } : {}) } };
        if (nodes.has(id) && JSON.stringify(nodes.get(id)) !== JSON.stringify(node)) return fallback("Repeated flow node ids must carry identical node definitions.");
        nodes.set(id, node);
        if (e.target && r[e.target] != null && text(r[e.target])) edges.push({ id: "edge" + edges.length, source: id, target: text(r[e.target]), ...(e.edgeLabel ? { label: text(r[e.edgeLabel]) } : {}) });
      }
      if (edges.some(edge => !nodes.has(String(edge.target)))) return fallback("Every flow edge target must reference a declared node.");
      for (const node of nodes.values()) if (node.parentId && !nodes.has(String(node.parentId))) return fallback("Every flow parent must reference a declared node.");
      for (const node of nodes.values()) {
        const seen = new Set([String(node.id)]);
        let parent = node.parentId;
        while (parent) {
          if (seen.has(String(parent))) return fallback("Flow parent relationships contain a cycle.");
          seen.add(String(parent));
          parent = nodes.get(String(parent))?.parentId;
        }
      }
      return done("FlowChart", { template: { id: "declarative-flow", name: spec.title, description: spec.description ?? "", nodes: [...nodes.values()], edges, viewport: spec.presentation?.viewport }, interactive: false, showMinimap: false, showControls: false, showBackground: false, ...spec.presentation });
    }
  }
}
