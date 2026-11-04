import type { DeckProps, Layer } from "@deck.gl/core";
import type { GeoJsonLayerProps } from "@deck.gl/layers";
import { loadPeer, requireWebGL } from "./capabilities";

export interface SpatialPoint {
  position: [longitude: number, latitude: number];
  radius?: number;
  color?: [number, number, number] | [number, number, number, number];
  label?: string;
}

export interface SpatialArc {
  source: [number, number];
  target: [number, number];
  width?: number;
}

function validPosition(position: [number, number]): boolean {
  return position.every(Number.isFinite) && Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90;
}

/** Creates spatial layers without requiring React or a third-party basemap/token. */
export async function createSpatialLayers(input: { points?: SpatialPoint[]; arcs?: SpatialArc[]; geojson?: GeoJsonLayerProps["data"] }): Promise<Layer[]> {
  if (input.points?.some((p) => !validPosition(p.position)) || input.arcs?.some((a) => !validPosition(a.source) || !validPosition(a.target))) throw new Error("Spatial coordinates must be finite [longitude, latitude] within geographic bounds.");
  const { ScatterplotLayer, ArcLayer, GeoJsonLayer } = await loadPeer("@deck.gl/layers", () => import("@deck.gl/layers"));
  const layers: Layer[] = [];
  if (input.points) layers.push(new ScatterplotLayer<SpatialPoint>({
    id: "aibyters-points", data: input.points, pickable: true,
    getPosition: (d) => d.position, getRadius: (d) => d.radius ?? 1000,
    getFillColor: (d) => d.color ?? [13, 148, 136, 220], radiusMinPixels: 3,
  }));
  if (input.arcs) layers.push(new ArcLayer<SpatialArc>({
    id: "aibyters-arcs", data: input.arcs, pickable: true,
    getSourcePosition: (d) => d.source, getTargetPosition: (d) => d.target,
    getWidth: (d) => d.width ?? 2, getSourceColor: [13, 148, 136], getTargetColor: [124, 58, 237],
  }));
  if (input.geojson) layers.push(new GeoJsonLayer({ id: "aibyters-geojson", data: input.geojson, pickable: true, filled: true, stroked: true, getFillColor: [13, 148, 136, 100], getLineColor: [13, 148, 136], lineWidthMinPixels: 1 }));
  return layers;
}

/** Host owns its canvas and view state. dispose() releases GPU resources, not host DOM. */
export async function mountDeck(canvas: HTMLCanvasElement, props: Omit<DeckProps, "canvas" | "parent">) {
  requireWebGL("deck.gl");
  const { Deck } = await loadPeer("@deck.gl/core", () => import("@deck.gl/core"));
  const deck = new Deck({ ...props, canvas, deviceProps: { ...props.deviceProps, webgl: { ...props.deviceProps?.webgl, preserveDrawingBuffer: true } } });
  let disposed = false;
  const active = () => { if (disposed) throw new Error("Map has been disposed."); };
  return {
    engine: "deck.gl" as const,
    update(next: Partial<DeckProps>) { active(); deck.setProps(next); },
    /** Call after onAfterRender; export is a flattened current view, without an external basemap. */
    exportImage(): string { active(); deck.redraw("document export"); return canvas.toDataURL("image/png"); },
    dispose() { if (!disposed) { deck.finalize(); disposed = true; } },
  };
}
