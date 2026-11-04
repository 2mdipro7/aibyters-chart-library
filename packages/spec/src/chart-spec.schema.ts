import { z } from "zod";
import { extendedChartKinds, ExtendedChartSpecSchemas } from "./extended-chart-spec";
import type { ChartSpec } from "./chart-spec";

export const ChartKindSchema = z.enum([
  ...extendedChartKinds,
  "heatmap", "sankey", "renewals_calendar", "policy_diagram", "enforcement_flow", "policy_gate_sankey", "roi_waterfall", "governance_scorecard",
  "metric", "delta", "target", "sparkline", "severity", "progress",
  "line", "bar", "column", "area", "combo", "pie", "donut", "table", "matrix", "waterfall", "funnel",
  "forecast", "anomaly", "insight", "recommendation",
  "ranked_bar", "lollipop", "pareto", "waffle", "diverging_bar", "treemap", "dumbbell", "slope", "progress_rings", "gauge"
]);

const BaseSpecSchema = z.strictObject({
  kind: ChartKindSchema,
  title: z.string(),
  description: z.string().optional(),
});

export const MetricSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("metric"),
  encodings: z.strictObject({ value: z.string() }),
});

export const DeltaSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("delta"),
  encodings: z.strictObject({ value: z.string(), comparison: z.string() }),
  presentation: z.strictObject({ invertColors: z.boolean().optional() }).optional(),
});

export const TargetSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("target"),
  encodings: z.strictObject({ value: z.string(), target: z.string() }),
});

export const SparklineSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("sparkline"),
  encodings: z.strictObject({ time: z.string(), value: z.string() }),
});

export const SeveritySpecSchema = BaseSpecSchema.extend({
  kind: z.literal("severity"),
  encodings: z.strictObject({ status: z.string(), message: z.string() }),
});

export const ProgressSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("progress"),
  encodings: z.strictObject({ value: z.string(), max: z.string() }),
  presentation: z.strictObject({ type: z.enum(["circular", "linear"]).optional() }).optional(),
});

export const LineSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("line"),
  encodings: z.strictObject({
    x: z.string(),
    y: z.union([z.string(), z.array(z.string())]),
    color: z.string().optional()
  }),
  presentation: z.strictObject({ curve: z.enum(["linear", "smooth", "step"]).optional(), yDomain: z.tuple([z.union([z.number(), z.literal("auto")]), z.union([z.number(), z.literal("auto")])]).optional(), showDots: z.union([z.boolean(), z.literal("auto")]).optional(), referenceLines: z.array(z.strictObject({ y: z.number(), label: z.string().optional(), color: z.string().optional(), dashed: z.boolean().optional() })).optional() }).optional(),
});

export const BarSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("bar"),
  encodings: z.strictObject({
    x: z.union([z.string(), z.array(z.string())]),
    y: z.string(),
    color: z.string().optional()
  }),
  presentation: z.strictObject({
    mode: z.enum(["grouped", "stacked"]).optional(),
    orientation: z.enum(["horizontal", "vertical"]).optional()
  }).optional(),
});

export const ColumnSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("column"),
  encodings: z.strictObject({
    x: z.string(),
    y: z.union([z.string(), z.array(z.string())]),
    color: z.string().optional()
  }),
  presentation: z.strictObject({
    mode: z.enum(["grouped", "stacked"]).optional()
  }).optional(),
});

export const AreaSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("area"),
  encodings: z.strictObject({
    x: z.string(),
    y: z.union([z.string(), z.array(z.string())]),
    color: z.string().optional()
  }),
  presentation: z.strictObject({
    mode: z.enum(["stacked", "overlap"]).optional()
  }).optional(),
});

export const ComboSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("combo"),
  encodings: z.strictObject({ x: z.string(), yBar: z.string(), yLine: z.string() }),
});

export const PieSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("pie"),
  encodings: z.strictObject({ name: z.string(), value: z.string() }),
});

export const DonutSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("donut"),
  encodings: z.strictObject({ name: z.string(), value: z.string() }),
  presentation: z.strictObject({ centerLabel: z.string().optional() }).optional(),
});

export const TableSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("table"),
  encodings: z.strictObject({ columns: z.array(z.string()) }),
});

export const MatrixSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("matrix"),
  encodings: z.strictObject({ rows: z.array(z.string()), columns: z.array(z.string()), values: z.array(z.string()) }),
});

export const WaterfallSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("waterfall"),
  encodings: z.strictObject({ x: z.string(), y: z.string() }),
});

export const FunnelSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("funnel"),
  encodings: z.strictObject({ stage: z.string(), value: z.string() }),
});

export const ForecastSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("forecast"),
  presentation: z.strictObject({ seriesLabels: z.record(z.string(), z.string()).optional() }).optional(),
  encodings: z.strictObject({
    time: z.string(),
    actual: z.string(),
    forecast: z.string(),
    lowerBound: z.string(),
    upperBound: z.string()
  }),
});

export const AnomalySpecSchema = BaseSpecSchema.extend({
  kind: z.literal("anomaly"),
  presentation: z.strictObject({ seriesLabels: z.record(z.string(), z.string()).optional() }).optional(),
  encodings: z.strictObject({ time: z.string(), value: z.string(), isAnomaly: z.string() }),
});

export const InsightCardSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("insight"),
  encodings: z.strictObject({
    severity: z.string(),
    summary: z.string(),
    metric: z.string().optional(),
    evidenceIds: z.string().optional()
  }),
});

export const RecommendationSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("recommendation"),
  encodings: z.strictObject({
    action: z.string(),
    confidence: z.string(),
    impact: z.string(),
    reason: z.string()
  }),
});

const nameValue = (kind: "ranked_bar" | "lollipop" | "pareto" | "waffle" | "diverging_bar" | "treemap") =>
  BaseSpecSchema.extend({ kind: z.literal(kind), encodings: z.strictObject({ name: z.string(), value: z.string() }) });

export const RankedBarSpecSchema = nameValue("ranked_bar");
export const LollipopSpecSchema = nameValue("lollipop");
export const ParetoSpecSchema = nameValue("pareto");
export const WaffleSpecSchema = nameValue("waffle");
export const DivergingBarSpecSchema = nameValue("diverging_bar");
export const TreemapSpecSchema = nameValue("treemap");

export const DumbbellSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("dumbbell"),
  encodings: z.strictObject({ name: z.string(), a: z.string(), b: z.string() }),
});

export const SlopeSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("slope"),
  encodings: z.strictObject({ name: z.string(), start: z.string(), end: z.string() }),
});

export const ProgressRingsSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("progress_rings"),
  encodings: z.strictObject({ name: z.string(), value: z.string(), max: z.string().optional() }),
});

export const GaugeSpecSchema = BaseSpecSchema.extend({
  kind: z.literal("gauge"),
  presentation: z.strictObject({ min: z.number().optional(), max: z.number().optional(), target: z.number().optional(), caption: z.string().optional(), sweep: z.union([z.literal(180), z.literal(270)]).optional(), bands: z.array(z.strictObject({ to: z.number(), color: z.string(), label: z.string().optional() })).optional() }).refine(p => p.min === undefined || p.max === undefined || p.min < p.max, "Gauge min must be less than max").optional(),
  encodings: z.strictObject({ value: z.string(), max: z.string().optional(), target: z.string().optional() }),
});

export const HeatmapSpecSchema = BaseSpecSchema.extend({ kind: z.literal("heatmap"), encodings: z.strictObject({ x: z.string().min(1), y: z.string().min(1), value: z.string().min(1) }), presentation: z.strictObject({ domain: z.tuple([z.number(), z.number()]).refine(([a,b]) => a < b, "Domain minimum must be less than maximum").optional(), xOrder: z.array(z.string()).optional(), yOrder: z.array(z.string()).optional(), valueLabel: z.string().optional(), colorScale: z.strictObject({ min: z.string(), max: z.string() }).optional() }).optional() });
const sankey = <T extends "sankey" | "policy_gate_sankey">(kind: T) => BaseSpecSchema.extend({ kind: z.literal(kind), encodings: z.strictObject({ source: z.string().min(1), target: z.string().min(1), value: z.string().min(1) }) });
export const SankeySpecSchema = sankey("sankey");
export const PolicyGateSankeySpecSchema = sankey("policy_gate_sankey");
const diagram = <T extends "policy_diagram" | "enforcement_flow">(kind: T) => BaseSpecSchema.extend({ kind: z.literal(kind), encodings: z.strictObject({ source: z.string().min(1), target: z.string().min(1), label: z.string().optional() }) });
export const PolicyDiagramSpecSchema = diagram("policy_diagram");
export const EnforcementFlowSpecSchema = diagram("enforcement_flow");
export const RenewalsCalendarSpecSchema = BaseSpecSchema.extend({ kind: z.literal("renewals_calendar"), encodings: z.strictObject({ date: z.string().min(1), name: z.string().min(1), status: z.string().optional() }), presentation: z.strictObject({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM").optional() }).optional() });
export const RoiWaterfallSpecSchema = BaseSpecSchema.extend({ kind: z.literal("roi_waterfall"), encodings: z.strictObject({ x: z.string().min(1), y: z.string().min(1) }) });
export const GovernanceScorecardSpecSchema = BaseSpecSchema.extend({ kind: z.literal("governance_scorecard"), encodings: z.strictObject({ name: z.string().min(1), value: z.string().min(1), target: z.string().min(1), status: z.string().optional() }) });

export const ChartSpecSchema = z.discriminatedUnion("kind", [
  ...ExtendedChartSpecSchemas,
  HeatmapSpecSchema, SankeySpecSchema, PolicyGateSankeySpecSchema, PolicyDiagramSpecSchema, EnforcementFlowSpecSchema, RenewalsCalendarSpecSchema, RoiWaterfallSpecSchema, GovernanceScorecardSpecSchema,
  MetricSpecSchema, DeltaSpecSchema, TargetSpecSchema, SparklineSpecSchema, SeveritySpecSchema, ProgressSpecSchema,
  LineSpecSchema, BarSpecSchema, ColumnSpecSchema, AreaSpecSchema, ComboSpecSchema, PieSpecSchema, DonutSpecSchema,
  TableSpecSchema, MatrixSpecSchema, WaterfallSpecSchema, FunnelSpecSchema, ForecastSpecSchema, AnomalySpecSchema,
  InsightCardSpecSchema, RecommendationSpecSchema,
  RankedBarSpecSchema, LollipopSpecSchema, ParetoSpecSchema, WaffleSpecSchema, DivergingBarSpecSchema, TreemapSpecSchema,
  DumbbellSpecSchema, SlopeSpecSchema, ProgressRingsSpecSchema, GaugeSpecSchema
]);

export function parseChartSpec(input: unknown): ChartSpec {
  return ChartSpecSchema.parse(input) as ChartSpec;
}

export function isValidChartSpec(input: unknown): input is ChartSpec {
  return ChartSpecSchema.safeParse(input).success;
}
