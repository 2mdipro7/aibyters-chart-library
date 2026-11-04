export type EngineId = "echarts" | "echarts-gl" | "deck.gl" | "d3" | "elk";
export type EngineExportFormat = "svg" | "png" | "layout";

/** Capabilities describe adapters, not whether an optional peer is installed. */
export const ENGINE_CAPABILITIES = Object.freeze({
  echarts: { browser: true, webgl: false, exports: ["svg", "png"], use: "2D charts, animated flows" },
  "echarts-gl": { browser: true, webgl: true, exports: ["png"], use: "3D plots, globes and animated 3D flows" },
  "deck.gl": { browser: true, webgl: true, exports: ["png"], use: "spatial points, arcs and GeoJSON layers" },
  d3: { browser: true, webgl: false, exports: ["svg"], use: "custom SVG visualizations" },
  elk: { browser: false, webgl: false, exports: ["layout"], use: "orthogonal policy and workflow layout, including Node servers" },
} satisfies Record<EngineId, { browser: boolean; webgl: boolean; exports: EngineExportFormat[]; use: string }>);

export function requireBrowser(engine: EngineId): void {
  if (typeof document === "undefined") throw new Error(`${engine} rendering requires a browser DOM. Use an SVG fallback or ELK layout on a server.`);
}

export function requireWebGL(engine: EngineId): void {
  requireBrowser(engine);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2") || canvas.getContext("webgl");
  if (!context) throw new Error(`${engine} requires WebGL. Supply a 2D/SVG document fallback for this environment.`);
  context.getExtension("WEBGL_lose_context")?.loseContext();
}

export function validateSize(width: number, height: number): void {
  if (![width, height].every((n) => Number.isFinite(n) && n > 0)) throw new Error("Chart width and height must be positive finite numbers.");
}

export async function loadPeer<T>(name: string, loader: () => Promise<T>): Promise<T> {
  try { return await loader(); }
  catch (error) { throw new Error(`Cannot load optional engine ${name}. Install its peer package(s) in the host application. ${error instanceof Error ? error.message : String(error)}`); }
}
