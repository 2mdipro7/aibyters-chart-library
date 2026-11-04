import type { EChartsOption } from "echarts";
import { loadPeer, requireBrowser, requireWebGL, validateSize } from "./capabilities";

export interface EChartsMountOptions {
  width?: number;
  height?: number;
  /** GL series require canvas; GL 2.x is paired with ECharts 5.x. */
  gl?: boolean;
  renderer?: "svg" | "canvas";
  theme?: string | object;
}

/** GL options are not included in ECharts' built-in 2D union. */
export type EngineChartOption = EChartsOption | Record<string, unknown>;

export async function mountECharts(element: HTMLElement, option: EngineChartOption, config: EChartsMountOptions = {}) {
  requireBrowser(config.gl ? "echarts-gl" : "echarts");
  const width = config.width ?? element.clientWidth;
  const height = config.height ?? element.clientHeight;
  validateSize(width, height);
  if (config.gl && config.renderer === "svg") throw new Error("ECharts GL requires canvas; provide a separate SVG fallback for document export.");
  if (config.gl) requireWebGL("echarts-gl");
  const echarts = await loadPeer("echarts", () => import("echarts"));
  if (config.gl) await loadPeer("echarts-gl", () => import("echarts-gl"));
  const renderer = config.renderer ?? (config.gl ? "canvas" : "svg");
  if (echarts.getInstanceByDom(element)) throw new Error("This element already contains an ECharts instance. Dispose it before mounting again.");
  const chart = echarts.init(element, config.theme, { width, height, renderer });
  try { chart.setOption(option as EChartsOption); }
  catch (error) { chart.dispose(); throw error; }
  let disposed = false;
  const active = () => { if (disposed) throw new Error("Chart has been disposed."); };
  return {
    engine: config.gl ? "echarts-gl" as const : "echarts" as const,
    update(next: EngineChartOption) { active(); chart.setOption(next as EChartsOption, { notMerge: true }); },
    resize(nextWidth: number, nextHeight: number) { active(); validateSize(nextWidth, nextHeight); chart.resize({ width: nextWidth, height: nextHeight }); },
    exportImage(format: "svg" | "png" = renderer === "svg" ? "svg" : "png"): string {
      active();
      if (format === "svg" && renderer !== "svg") throw new Error("Canvas/GL charts export PNG. Mount a 2D SVG fallback to export SVG.");
      if (format === "png" && renderer !== "canvas") throw new Error("SVG charts export SVG. Rasterize the SVG or mount with renderer: 'canvas' to export PNG.");
      return chart.getDataURL({ type: format, pixelRatio: 2, backgroundColor: "#ffffff" });
    },
    dispose() { if (!disposed) { chart.dispose(); disposed = true; } },
  };
}

/** Animated globe routes in [longitude, latitude, altitude] coordinates. */
export function createAnimatedFlow3D(routes: Array<{ coords: [number, number, number][]; value?: number }>): EngineChartOption {
  if (routes.some((r) => r.coords.length < 2 || r.coords.some((p) => p.length !== 3 || !p.every(Number.isFinite) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90))) throw new Error("Every flow needs at least two finite [longitude,latitude,altitude] coordinates within geographic bounds.");
  return {
    globe: { shading: "color", baseColor: "#0f172a", viewControl: { autoRotate: false } },
    // lines3D supports globe/geo3D, not cartesian3D. Polyline retains all waypoints.
    series: [{ type: "lines3D", coordinateSystem: "globe", polyline: true, effect: { show: true, trailWidth: 3, trailLength: 0.2, trailOpacity: 0.7 }, lineStyle: { width: 1, opacity: 0.3 }, data: routes }],
  };
}
