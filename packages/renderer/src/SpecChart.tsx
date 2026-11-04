import React, { lazy, Suspense, useEffect, useMemo } from "react";
import type { ChartSpec, DataFrame } from "@aibyters/spec";
import * as BusinessCharts from "@aibyters/charts-bi";
import * as DataScienceCharts from "@aibyters/charts-ds";
import * as KpiCharts from "@aibyters/charts-kpi";
import * as AiCharts from "@aibyters/charts-ai";
import * as GovernanceCharts from "@aibyters/charts-governance";
import { planChart, type PlanOptions, type RenderPlan } from "./plan";

/** Native components available to the planner; optional browser modules load on demand. */
export const components: Record<string, React.ComponentType<any>> = Object.fromEntries(
  Object.entries({ ...BusinessCharts, ...DataScienceCharts, ...KpiCharts, ...AiCharts, ...GovernanceCharts })
    .filter(([name, value]) => /^[A-Z]/.test(name) && typeof value === "function")
) as Record<string, React.ComponentType<any>>;

const loaders: Record<string, () => Promise<Record<string, unknown>>> = {};
for (const name of ["ChoroplethMap", "BubbleMap", "ConnectionMap", "TileMap"]) loaders[name] = () => import("@aibyters/charts-geo");
for (const name of ["NetworkGraph", "DependencyTree", "ChordDiagram"]) loaders[name] = () => import("@aibyters/charts-network");
loaders.FlowChart = () => import("@aibyters/charts-flow");
const pending = new Map<string, Promise<void>>();

/** Await before deterministic export. Prevents optional Leaflet/flow imports during server discovery. */
export async function ensureChartComponent(name: string): Promise<void> {
  if (!loaders[name]) {
    if (!components[name]) throw new Error("Unknown chart component: " + name);
    return;
  }
  let task = pending.get(name);
  if (!task) {
    task = loaders[name]().then(module => {
      if (typeof module[name] !== "function") throw new Error("Optional component is unavailable: " + name);
      components[name] = module[name] as React.ComponentType<any>;
    }).catch(error => { pending.delete(name); throw error; });
    pending.set(name, task);
  }
  await task;
}
for (const name of Object.keys(loaders)) {
  const Deferred = lazy(async () => { await ensureChartComponent(name); return { default: components[name] }; });
  components[name] = props => <Suspense fallback={<div data-chart-pending="true" role="status">Loading chart…</div>}><Deferred {...props} /></Suspense>;
}

export function registerComponent(name: string, component: React.ComponentType<any>): void {
  components[name] = component;
}

export interface SpecChartProps extends PlanOptions {
  spec: ChartSpec;
  frame: DataFrame;
  className?: string;
  /**
   * Presentation props applied to whatever component the plan picks, e.g.
   * { variant: "plain", height: 280, legend: false }. They never change the data or formatting.
   */
  chartProps?: Record<string, unknown>;
  /** Receives the plan each time it is computed; check `warnings` to tell the user what changed. */
  onPlan?: (plan: RenderPlan) => void;
}

/** Draws a ChartSpec over a DataFrame with the matching AI Byters component. */
export function SpecChart({ spec, frame, className, chartProps, onPlan, currencySymbol, locale }: SpecChartProps) {
  const plan = useMemo(() => planChart(spec, frame, { currencySymbol, locale }), [spec, frame, currencySymbol, locale]);

  useEffect(() => {
    onPlan?.(plan);
  }, [plan, onPlan]);

  const Component = components[plan.component];
  if (!Component) throw new Error("No renderer registered for " + plan.component);
  return <Component {...plan.props} {...chartProps} className={className} />;
}
