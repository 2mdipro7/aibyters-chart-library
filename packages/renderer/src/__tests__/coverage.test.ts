import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ChartKindSchema, ChartSpecSchema, DataFrameSchema, type ChartSpec, type DataFrame } from "@aibyters/spec";
import { CATALOG } from "../catalog";
import { CHART_COMPONENTS } from "../capabilities";
import { CHART_EXAMPLES } from "../examples";
import { planChart } from "../plan";
import { components } from "../SpecChart";

const frame = (rows: DataFrame["rows"]): DataFrame => ({ fields: Object.keys(rows[0]).map(key => ({ key, label: key, type: typeof rows[0][key] === "number" ? "number" : typeof rows[0][key] === "boolean" ? "boolean" : "string" })), rows });

describe("schema, catalog, planner and native component coverage", () => {
  it("keeps every schema kind executable and discoverable", () => {
    const expected = [...ChartKindSchema.options].sort();
    expect(CATALOG.map(c => c.kind).sort()).toEqual(expected);
    expect(Object.keys(CHART_COMPONENTS).sort()).toEqual(expected);
    expect(Object.keys(CHART_EXAMPLES).sort()).toEqual(expected);
    for (const item of CATALOG) {
      const input = JSON.parse(JSON.stringify(CHART_EXAMPLES[item.kind]));
      const spec = ChartSpecSchema.parse(input.spec);
      const plan = planChart(spec, input.frame);
      expect(plan.component, item.kind).toBe(item.component);
      expect(plan.warnings, item.kind).toEqual([]);
      expect(components[plan.component], item.kind).toBeTypeOf("function");
    }
  });

  it("covers all useful native barrel exports, without counting nodes or helpers as charts", () => {
    const native = new Set<string>();
    for (const pkg of ["charts-bi", "charts-ds", "charts-geo", "charts-network", "charts-kpi", "charts-ai", "charts-governance", "charts-flow"]) {
      const root = resolve(__dirname, "../../../", pkg, "src");
      const barrel = readFileSync(resolve(root, "index.ts"), "utf8");
      const modules = pkg === "charts-flow" ? ["FlowChart"] : [...barrel.matchAll(/from ["']\.\/([^"']+)["']/g)].map(m => m[1]);
      for (const module of modules) {
        const file = resolve(root, module + ".tsx");
        if (!existsSync(file)) continue;
        for (const match of readFileSync(file, "utf8").matchAll(/export function ([A-Z]\w+)/g)) native.add(match[1]);
      }
    }
    expect([...new Set(Object.values(CHART_COMPONENTS))].sort()).toEqual([...native].sort());
  });

  it("rejects unrecognized top-level and nested spec options", () => {
    const spec = CHART_EXAMPLES.line.spec;
    for (const input of [{ ...spec, unknown: true }, { ...spec, encodings: { ...spec.encodings, unknown: "x" } }, { ...spec, presentation: { unknown: true } }]) expect(ChartSpecSchema.safeParse(input).success).toBe(false);
    const data = CHART_EXAMPLES.line.frame;
    for (const input of [{ ...data, unknown: true }, { ...data, fields: [{ ...data.fields[0], unknown: true }] }, { ...data, meta: { unknown: true } }]) expect(DataFrameSchema.safeParse(input).success).toBe(false);
  });
});

describe("typed data transport and semantic planning", () => {
  it("groups raw violin/box observations without flattening populations", () => {
    for (const kind of ["violin", "box_plot"] as const) {
      const plan = planChart({ kind, title: "Cycles", encodings: { group: "line", value: "hours" } }, frame([{ line: "A", hours: 8 }, { line: "B", hours: 10 }, { line: "A", hours: 9 }, { line: "A", hours: null }]));
      expect(plan.props.data).toEqual([{ label: "A", values: [8, 9] }, { label: "B", values: [10] }]);
      expect(plan.warnings).toHaveLength(1);
    }
  });

  it("retains explicit volcano thresholds, labels and significance scale", () => {
    const plan = planChart({ kind: "volcano", title: "Quality", encodings: { effect: "effect", significance: "fdr", name: "name" }, presentation: { pThreshold: 1.30103, fcThreshold: 1, xAxisLabel: "Log2 relative failure rate", seriesLabels: { down: "Fewer failures" } } }, frame([{ name: "V1", effect: -2, fdr: 4 }]));
    expect(plan.props).toMatchObject({ pThreshold: 1.30103, fcThreshold: 1, xAxisLabel: "Log2 relative failure rate", seriesLabels: { down: "Fewer failures" }, data: [{ x: -2, y: 4, name: "V1" }] });
  });

  it("uses the correct geographic coordinate order for each native map", () => {
    const data = frame([{ name: "Austin", longitude: -97.74, latitude: 30.27, amount: 10 }]);
    const encodings = { name: "name", longitude: "longitude", latitude: "latitude", value: "amount" };
    expect(planChart({ kind: "bubble_map", title: "Sites", encodings }, data).props.data[0].coordinates).toEqual([-97.74, 30.27]);
    expect(planChart({ kind: "tile_map", title: "Sites", encodings, presentation: { center: [30.27, -97.74], zoom: 4 } }, data).props).toMatchObject({ center: [30.27, -97.74], zoom: 4, data: [{ coordinates: [30.27, -97.74] }] });
    expect(planChart({ kind: "bubble_map", title: "Bad", encodings }, frame([{ name: "Bad", longitude: 200, latitude: 0, amount: 1 }])).component).toBe("DataTable");
  });

  it("builds named geographic connections and a directed chord matrix", () => {
    const chord = planChart({ kind: "chord", title: "Handoffs", encodings: { source: "a", target: "b", value: "v" } }, frame([{ a: "A", b: "B", v: 2 }, { a: "A", b: "B", v: 3 }, { a: "B", b: "A", v: 1 }]));
    expect(chord.props.labels).toEqual(["A", "B"]);
    expect(chord.props.matrix).toEqual([[0, 5], [1, 0]]);
    const example = CHART_EXAMPLES.connection_map;
    expect(planChart(example.spec, example.frame).props.connections).toHaveLength(4);
  });

  it("rejects invalid hierarchy references and cycles instead of recursing indefinitely", () => {
    const spec: ChartSpec = { kind: "dependency_tree", title: "Dependencies", encodings: { id: "id", parent: "parent", name: "name" } };
    for (const rows of [[{ id: "A", parent: "B", name: "A" }, { id: "B", parent: "A", name: "B" }], [{ id: "A", parent: "missing", name: "A" }]]) {
      const plan = planChart(spec, frame(rows));
      expect(plan.component).toBe("DataTable");
      expect(plan.warnings).toHaveLength(1);
    }
  });

  it("transports all six flow node types with explicit edges", () => {
    const types = ["startEnd", "process", "decision", "document", "group", "swimlane"];
    const rows = types.map((type, i) => ({ id: "n" + i, label: type, type, x: i * 220, y: 0, target: i < 5 ? "n" + (i + 1) : null }));
    const plan = planChart({ kind: "flow", title: "Review", encodings: { id: "id", label: "label", type: "type", x: "x", y: "y", target: "target" } }, frame(rows));
    expect(plan.component).toBe("FlowChart");
    expect(plan.props.template.nodes.map((n: { type: string }) => n.type)).toEqual(types);
    expect(plan.props.template.edges).toHaveLength(5);
    expect(plan.props.interactive).toBe(false);
  });

  it("preserves null forecast periods and refuses reversed bounds or impossible OHLC", () => {
    const example = CHART_EXAMPLES.forecast;
    const plan = planChart(example.spec, example.frame);
    expect(plan.props.data[2].actual).toBeNull();
    const invalid = { ...example.frame, rows: [{ ...example.frame.rows[0], lowerBound: 20, upperBound: 10 }] };
    expect(planChart(example.spec, invalid).warnings[0]).toMatch(/lower bound/);
    const candles = CHART_EXAMPLES.candlestick;
    expect(planChart(candles.spec, { ...candles.frame, rows: [{ ...candles.frame.rows[0], high: 1 }] }).warnings[0]).toMatch(/OHLC/);
  });

  it("forwards curve/domain options and pivots a color dimension into correctly labeled series", () => {
    const data = frame([{ month: "Jan", team: "A", amount: 2 }, { month: "Jan", team: "B", amount: 5 }, { month: "Jan", team: "A", amount: 3 }, { month: "Feb", team: "B", amount: 7 }]);
    const plan = planChart({ kind: "line", title: "Revenue", encodings: { x: "month", y: "amount", color: "team" }, presentation: { curve: "step", yDomain: [0, 10], showDots: false, referenceLines: [{ y: 8, label: "Target" }] } }, data);
    expect(plan.props.curve).toBe("step");
    expect(plan.props.yDomain).toEqual([0, 10]);
    expect(plan.props.referenceLines[0].label).toBe("Target");
    expect(plan.props.seriesLabels).toEqual({ __series_0_0: "A", __series_1_0: "B" });
    expect(plan.props.data).toEqual([{ __index: "Jan", __series_0_0: 5, __series_1_0: 5 }, { __index: "Feb", __series_1_0: 7 }]);
    expect(planChart({ kind: "line", title: "Smooth", encodings: { x: "month", y: "amount" }, presentation: { curve: "smooth" } }, data).props.curve).toBe("monotone");
  });

  it("forwards supported gauge, heatmap and forecast presentation controls", () => {
    const gauge = planChart({ kind: "gauge", title: "Utilization", encodings: { value: "value" }, presentation: { max: 2000, sweep: 270, bands: [{ to: 1000, color: "#f90" }, { to: 2000, color: "#099" }] } }, frame([{ value: 1200 }]));
    expect(gauge.component).toBe("GaugeChart");
    expect(gauge.props).toMatchObject({ max: 2000, sweep: 270, bands: [{ to: 1000 }, { to: 2000 }] });
    const heatmap = planChart({ kind: "heatmap", title: "Counts", encodings: { x: "x", y: "y", value: "v" }, presentation: { domain: [0, 10], xOrder: ["B", "A"], valueLabel: "Cases" } }, frame([{ x: "A", y: "X", v: 3 }]));
    expect(heatmap.props).toMatchObject({ domain: [0, 10], xOrder: ["B", "A"], valueLabel: "Cases" });
    const example = CHART_EXAMPLES.forecast;
    expect(planChart({ ...example.spec, presentation: { seriesLabels: { actual: "Historical", forecast: "Plan", band: "Planning bounds" } } } as ChartSpec, example.frame).props.seriesLabels.band).toBe("Planning bounds");
  });
});
