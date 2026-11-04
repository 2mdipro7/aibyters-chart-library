import type { ExtendedChartKind, ExtendedChartSpec } from "./extended-chart-spec";
export type ChartKind =
  | ExtendedChartKind
  | "heatmap" | "sankey" | "renewals_calendar" | "policy_diagram" | "enforcement_flow" | "policy_gate_sankey" | "roi_waterfall" | "governance_scorecard"
  | "metric"
  | "delta"
  | "target"
  | "sparkline"
  | "severity"
  | "progress"
  | "line"
  | "bar"
  | "column"
  | "area"
  | "combo"
  | "pie"
  | "donut"
  | "table"
  | "matrix"
  | "waterfall"
  | "funnel"
  | "forecast"
  | "anomaly"
  | "insight"
  | "recommendation"
  | "ranked_bar"
  | "lollipop"
  | "pareto"
  | "waffle"
  | "diverging_bar"
  | "treemap"
  | "dumbbell"
  | "slope"
  | "progress_rings"
  | "gauge";

export type BaseSpec = {
  kind: ChartKind;
  title: string;
  description?: string;
};

// --- KPI Specs ---

export type MetricSpec = BaseSpec & {
  kind: "metric";
  encodings: {
    value: string; // key from DataFrame
  };
};

export type DeltaSpec = BaseSpec & {
  kind: "delta";
  encodings: {
    value: string;
    comparison: string;
  };
  presentation?: {
    invertColors?: boolean; // true if lower is better
  };
};

export type TargetSpec = BaseSpec & {
  kind: "target";
  encodings: {
    value: string;
    target: string;
  };
};

export type SparklineSpec = BaseSpec & {
  kind: "sparkline";
  encodings: {
    time: string;
    value: string;
  };
};

export type SeverityLevel = "positive" | "warning" | "critical" | "info";

export type SeveritySpec = BaseSpec & {
  kind: "severity";
  encodings: {
    status: string; // should map to SeverityLevel
    message: string;
  };
};

export type ProgressSpec = BaseSpec & {
  kind: "progress";
  encodings: {
    value: string;
    max: string;
  };
  presentation?: {
    type?: "circular" | "linear";
  };
};

// --- BI Specs ---

export type LineSpec = BaseSpec & {
  kind: "line";
  encodings: {
    x: string; // time or dimension
    y: string | string[]; // one or more measures
    color?: string; // dimension for multi-series
  };
  presentation?: {
    curve?: "linear" | "smooth" | "step";
    yDomain?: [number | "auto", number | "auto"];
    showDots?: boolean | "auto";
    referenceLines?: Array<{ y: number; label?: string; color?: string; dashed?: boolean }>;
  };
};

/** Horizontal bars: one bar per row of the `y` dimension, length from the `x` measure(s). */
export type BarSpec = BaseSpec & {
  kind: "bar";
  encodings: {
    x: string | string[]; // measure(s)
    y: string; // dimension
    color?: string;
  };
  presentation?: {
    mode?: "grouped" | "stacked";
    orientation?: "horizontal" | "vertical";
  };
};

/** Vertical columns: one column per row of the `x` dimension, height from the `y` measure(s). */
export type ColumnSpec = BaseSpec & {
  kind: "column";
  encodings: {
    x: string; // dimension
    y: string | string[]; // measure(s)
    color?: string;
  };
  presentation?: {
    mode?: "grouped" | "stacked";
  };
};

export type AreaSpec = BaseSpec & {
  kind: "area";
  encodings: {
    x: string;
    y: string | string[];
    color?: string;
  };
  presentation?: {
    mode?: "stacked" | "overlap";
  };
};

export type ComboSpec = BaseSpec & {
  kind: "combo";
  encodings: {
    x: string;
    yBar: string;
    yLine: string;
  };
};

/** Share of a whole: one slice per row, labelled by `name`, sized by `value`. */
export type PieSpec = BaseSpec & {
  kind: "pie";
  encodings: {
    name: string;
    value: string;
  };
};

export type DonutSpec = BaseSpec & {
  kind: "donut";
  encodings: {
    name: string;
    value: string;
  };
  presentation?: {
    centerLabel?: string; // text under the total shown in the hole
  };
};

export type TableSpec = BaseSpec & {
  kind: "table";
  encodings: {
    columns: string[];
  };
};

export type MatrixSpec = BaseSpec & {
  kind: "matrix";
  encodings: {
    rows: string[];
    columns: string[];
    values: string[];
  };
};

export type WaterfallSpec = BaseSpec & {
  kind: "waterfall";
  encodings: {
    x: string; // categories/steps
    y: string; // change amount
  };
};

export type FunnelSpec = BaseSpec & {
  kind: "funnel";
  encodings: {
    stage: string;
    value: string;
  };
};

// --- DS Specs ---

export type ForecastSpec = BaseSpec & {
  kind: "forecast";
  presentation?: { seriesLabels?: Record<string, string> };
  encodings: {
    time: string;
    actual: string;
    forecast: string;
    lowerBound: string;
    upperBound: string;
  };
};

export type AnomalySpec = BaseSpec & {
  kind: "anomaly";
  presentation?: { seriesLabels?: Record<string, string> };
  encodings: {
    time: string;
    value: string;
    isAnomaly: string; // boolean field
  };
};

// --- AI Specs ---

export type InsightCardSpec = BaseSpec & {
  kind: "insight";
  encodings: {
    severity: string;
    summary: string;
    metric?: string;
    evidenceIds?: string; // comma separated or array
  };
};

export type RecommendationSpec = BaseSpec & {
  kind: "recommendation";
  encodings: {
    action: string;
    confidence: string; // 0-1
    impact: string;
    reason: string;
  };
};

// --- Comparison, ranking and part-of-whole specs (one row per category) ---

/** One row per category: `name` labels it, `value` sizes it. */
export type NameValueSpec = BaseSpec & {
  kind: "ranked_bar" | "lollipop" | "pareto" | "waffle" | "diverging_bar" | "treemap";
  encodings: {
    name: string;
    value: string;
  };
};

/** Two measures per category shown as a pair of dots joined by a line (e.g. last year vs this year). */
export type DumbbellSpec = BaseSpec & {
  kind: "dumbbell";
  encodings: { name: string; a: string; b: string };
};

/** How each category moved between two points in time. */
export type SlopeSpec = BaseSpec & {
  kind: "slope";
  encodings: { name: string; start: string; end: string };
};

/** One ring per category; `max` is that ring's denominator (default: share of the total). */
export type ProgressRingsSpec = BaseSpec & {
  kind: "progress_rings";
  encodings: { name: string; value: string; max?: string };
};

/** A single value on a dial from 0 (or min) to max, with an optional target mark. */
export type GaugeSpec = BaseSpec & {
  kind: "gauge";
  encodings: { value: string; max?: string; target?: string };
  presentation?: { min?: number; max?: number; target?: number; caption?: string; sweep?: 180 | 270; bands?: Array<{ to: number; color: string; label?: string }> };
};

export type HeatmapSpec = BaseSpec & { kind: "heatmap"; encodings: { x: string; y: string; value: string }; presentation?: { domain?: [number, number]; xOrder?: string[]; yOrder?: string[]; valueLabel?: string; colorScale?: { min: string; max: string } } };
/** One row per directed edge. Sankey values must be positive; graphs must be acyclic. */
export type SankeySpec = BaseSpec & { kind: "sankey" | "policy_gate_sankey"; encodings: { source: string; target: string; value: string } };
export type PolicyDiagramSpec = BaseSpec & { kind: "policy_diagram" | "enforcement_flow"; encodings: { source: string; target: string; label?: string } };
/** Dates use YYYY-MM-DD; month defaults to the first valid event, never the system clock. */
export type RenewalsCalendarSpec = BaseSpec & { kind: "renewals_calendar"; encodings: { date: string; name: string; status?: string }; presentation?: { month?: string } };
export type RoiWaterfallSpec = BaseSpec & { kind: "roi_waterfall"; encodings: { x: string; y: string } };
export type GovernanceScorecardSpec = BaseSpec & { kind: "governance_scorecard"; encodings: { name: string; value: string; target: string; status?: string } };

export type ChartSpec =
  | ExtendedChartSpec
  | HeatmapSpec | SankeySpec | PolicyDiagramSpec | RenewalsCalendarSpec | RoiWaterfallSpec | GovernanceScorecardSpec
  | MetricSpec
  | DeltaSpec
  | TargetSpec
  | SparklineSpec
  | SeveritySpec
  | ProgressSpec
  | LineSpec
  | BarSpec
  | ColumnSpec
  | AreaSpec
  | ComboSpec
  | PieSpec
  | DonutSpec
  | TableSpec
  | MatrixSpec
  | WaterfallSpec
  | FunnelSpec
  | ForecastSpec
  | AnomalySpec
  | InsightCardSpec
  | RecommendationSpec
  | NameValueSpec
  | DumbbellSpec
  | SlopeSpec
  | ProgressRingsSpec
  | GaugeSpec;
