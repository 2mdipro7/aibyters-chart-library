import type * as D3 from "d3";
import { loadPeer, requireBrowser, validateSize } from "./capabilities";

export type D3Draw<T> = (svg: D3.Selection<SVGSVGElement, undefined, null, undefined>, data: T, d3: typeof D3) => void | (() => void);

/** Custom draw functions are trusted host code, never model-generated JavaScript. */
export async function mountD3<T>(element: HTMLElement, data: T, draw: D3Draw<T>, config: { width: number; height: number; title: string }) {
  requireBrowser("d3");
  validateSize(config.width, config.height);
  const d3 = await loadPeer("d3", () => import("d3"));
  const svg = d3.create("svg").attr("xmlns", "http://www.w3.org/2000/svg").attr("viewBox", `0 0 ${config.width} ${config.height}`).attr("width", config.width).attr("height", config.height).attr("role", "img").attr("aria-label", config.title);
  const node = svg.node()!;
  element.appendChild(node);
  let cleanup: void | (() => void);
  let disposed = false;
  const render = (next: T) => {
    if (disposed) throw new Error("Custom visual has been disposed.");
    cleanup?.();
    cleanup = undefined;
    svg.selectAll("*").each(function () { d3.interrupt(this as Element); }).remove();
    svg.append("title").text(config.title);
    cleanup = draw(svg, next, d3);
  };
  try { render(data); }
  catch (error) { node.remove(); throw error; }
  return {
    engine: "d3" as const,
    update: render,
    exportSvg(): string {
      if (disposed) throw new Error("Custom visual has been disposed.");
      return new XMLSerializer().serializeToString(node);
    },
    dispose() { if (!disposed) { disposed = true; cleanup?.(); svg.selectAll("*").each(function () { d3.interrupt(this as Element); }); node.remove(); } },
  };
}
