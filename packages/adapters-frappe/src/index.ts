import React from "react";
import { createRoot, Root } from "react-dom/client";
import "@aibyters/theme/styles.css";

// KPI Cards
import {
  SparklineCard,
  DeltaCard,
  ProgressCard,
  SeverityCard,
  TargetCard,
  MetricCard
} from "@aibyters/charts-kpi";

// BI Charts
import {
  AreaChart,
  BarChart,
  ColumnChart,
  LineChart,
  DonutChart,
  PieChart,
  GaugeChart,
  FunnelChart,
  WaterfallChart,
  RiskMatrixChart,
  BulletChart,
  TreemapChart,
  SankeyChart,
  BubbleChart,
  RadarChart,
  RadialBarChart,
  StackedAreaChart,
  TimelineChart,
  PolarAreaChart,
  DataTable,
  MatrixTable
} from "@aibyters/charts-bi";

// Data Science Charts
import {
  ForecastBand,
  AnomalyTimeline,
  HistogramChart,
  BoxPlotChart,
  HeatmapChart,
  ControlChart,
  ViolinChart,
  CandlestickChart,
  VolcanoPlot
} from "@aibyters/charts-ds";

type Registry = Record<string, React.ComponentType<any>>;
const components: Registry = {
  SparklineCard,
  DeltaCard,
  ProgressCard,
  SeverityCard,
  TargetCard,
  MetricCard,
  AreaChart,
  BarChart,
  ColumnChart,
  LineChart,
  DonutChart,
  PieChart,
  GaugeChart,
  FunnelChart,
  WaterfallChart,
  RiskMatrixChart,
  BulletChart,
  TreemapChart,
  SankeyChart,
  BubbleChart,
  RadarChart,
  RadialBarChart,
  StackedAreaChart,
  TimelineChart,
  PolarAreaChart,
  DataTable,
  MatrixTable,
  ForecastBand,
  AnomalyTimeline,
  HistogramChart,
  BoxPlotChart,
  HeatmapChart,
  ControlChart,
  ViolinChart,
  CandlestickChart,
  VolcanoPlot
};

const roots = new WeakMap<Element, Root>();

function parseDataProps(el: Element) {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries((el as HTMLElement).dataset)) {
    if (key === "component") continue;
    if (value === undefined) continue;
    try {
      out[key] = JSON.parse(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export function register(name: string, component: React.ComponentType<any>) {
  components[name] = component;
}

export function mount(
  el: Element,
  opts?: {
    component?: string;
    props?: Record<string, any>;
    identifierPrefix?: string;
  }
) {
  const host = el as HTMLElement;
  const componentName = opts?.component ?? host.dataset.component;
  const Component = componentName ? components[componentName] : null;
  if (!Component) throw new Error(`Unknown component: ${componentName}`);

  const existing = roots.get(el);
  const props = { ...parseDataProps(el), ...(opts?.props ?? {}) };

  if (existing) {
    existing.render(React.createElement(Component, props));
    return existing;
  }

  const root = createRoot(el as HTMLElement, {
    identifierPrefix: opts?.identifierPrefix ?? "abf-"
  });
  root.render(React.createElement(Component, props));
  roots.set(el, root);
  return root;
}

export function unmount(el: Element) {
  const root = roots.get(el);
  if (root) {
    root.unmount();
    roots.delete(el);
  }
}

export function scan(scope: ParentNode = document) {
  scope.querySelectorAll("[data-component]").forEach((el) => mount(el));
}

declare global {
  interface Window {
    AibytersFrappe?: {
      mount: typeof mount;
      unmount: typeof unmount;
      scan: typeof scan;
      register: typeof register;
    };
  }
}

if (typeof window !== "undefined") window.AibytersFrappe = { mount, unmount, scan, register };
