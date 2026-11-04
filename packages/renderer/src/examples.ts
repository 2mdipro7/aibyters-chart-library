import { ChartSpecSchema, type ChartSpec, type DataFrame, type FieldType, type Primitive } from "@aibyters/spec";
import { CATALOG } from "./catalog";

export interface ChartExample { spec: ChartSpec; frame: DataFrame }

/** Executable, JSON-safe input for every advertised kind, suitable for tool discovery and smoke tests. */
export const CHART_EXAMPLES: Record<string, ChartExample> = Object.fromEntries(CATALOG.map(entry => {
  const count = entry.rows === "one" ? 1 : 4;
  const rows: DataFrame["rows"] = Array.from({ length: count }, () => ({}));
  const fields: DataFrame["fields"] = [];
  const encodings: Record<string, string | string[]> = {};
  const add = (key: string, values: Primitive[], type?: FieldType) => {
    if (!fields.some(f => f.key === key)) fields.push({ key, label: key.replace(/_/g, " "), type: type ?? (typeof values.find(v => v != null) === "number" ? "number" : typeof values.find(v => v != null) === "boolean" ? "boolean" : "string") });
    rows.forEach((r, i) => { r[key] = values[i % values.length]; });
    return key;
  };
  for (const [role, definition] of Object.entries(entry.encodings)) {
    if (definition.optional) continue;
    const key = definition.many ? role + "_1" : role;
    let values: Primitive[] = definition.type === "measure" ? [1, 2, 3, 4] : [role + " A", role + " B", role + " C", role + " D"];
    if (["x", "time", "date"].includes(role) && definition.type === "dimension") values = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"];
    if (role === "isAnomaly") values = [false, true, false, false];
    if (role === "status" || role === "severity") values = ["warning"];
    if (role === "impact" && entry.kind === "recommendation") values = ["high"];
    if (role === "confidence") values = [0.86];
    add(key, values);
    encodings[role] = definition.many ? [key] : key;
  }
  let presentation: Record<string, unknown> | undefined;
  if (entry.kind === "control") { presentation = { mean: 10, lcl: 8, ucl: 12 }; add("value", [9, 10, 11, 10]); }
  if (entry.kind === "swot") add("category", ["strengths", "weaknesses", "opportunities", "threats"]);
  if (entry.kind === "pestle") add("category", ["political", "economic", "legal", "environmental"]);
  if (entry.kind === "risk_matrix") { add("likelihood", [1, 2, 3, 4]); add("impact", [4, 3, 2, 1]); }
  if (["violin", "box_plot"].includes(entry.kind)) { add("group", ["Line A", "Line A", "Line B", "Line B"]); add("value", [8.5, 9.2, 10.1, 11.4]); }
  if (entry.kind === "forecast") { add("actual", [10, 11, null, null], "number"); add("forecast", [null, null, 12, 13], "number"); add("lowerBound", [8, 9, 10, 11]); add("upperBound", [12, 13, 14, 15]); }
  if (entry.kind === "candlestick") { add("open", [10, 11, 12, 13]); add("high", [12, 13, 14, 15]); add("low", [9, 10, 11, 12]); add("close", [11, 12, 13, 14]); }
  if (entry.kind === "volcano") { add("effect", [-2, 2, 0.2, -0.5]); add("significance", [3, 4, 0.5, 1]); presentation = { pThreshold: -Math.log10(0.05), fcThreshold: 1, xAxisLabel: "Log2 relative failure rate", yAxisLabel: "−Log10 adjusted p" }; }
  if (entry.kind === "choropleth") add("region", ["United States of America", "Canada", "Germany", "Japan"]);
  if (["bubble_map", "tile_map"].includes(entry.kind)) { add("longitude", [-97, -106, 10, 138]); add("latitude", [30, 56, 51, 37]); }
  if (entry.kind === "connection_map") { add("sourceLongitude", [-97, 10, 138, -97]); add("sourceLatitude", [30, 51, 37, 30]); add("targetLongitude", [10, 138, -97, 138]); add("targetLatitude", [51, 37, 30, 37]); }
  if (entry.kind === "metric_strip") add("value", [345, 62.1, 480, 1480]);
  if (entry.kind === "dependency_tree") { add("id", ["root", "hardware", "software", "services"]); add("parent", [null, "root", "root", "root"]); add("name", ["Platform", "Hardware", "Software", "Services"]); }
  if (entry.kind === "flow") {
    add("id", ["start", "review", "decision", "end"]);
    add("label", ["Start", "Review evidence", "Ready?", "Complete"]);
    add("type", ["startEnd", "process", "decision", "startEnd"]);
    add("x", [0, 240, 480, 720]); add("y", [0, 0, 0, 0]);
    encodings.target = add("target", ["review", "decision", "end", null]);
  }
  const spec = ChartSpecSchema.parse({ kind: entry.kind, title: entry.use, encodings, ...(presentation ? { presentation } : {}) }) as ChartSpec;
  return [entry.kind, { spec, frame: { fields, rows } }];
}));
