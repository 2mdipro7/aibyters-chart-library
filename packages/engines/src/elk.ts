import type { ElkNode, LayoutOptions } from "elkjs/lib/elk-api";
import { loadPeer } from "./capabilities";

export type { ElkNode, ElkExtendedEdge, LayoutOptions } from "elkjs/lib/elk-api";

/** CPU layout works in Node and browsers, without a DOM, WebGL or a worker URL. */
export async function layoutDiagram(graph: ElkNode, layoutOptions: LayoutOptions = {}): Promise<ElkNode> {
  const { default: ELK } = await loadPeer("elkjs", () => import("elkjs/lib/elk.bundled.js"));
  const elk = new ELK();
  // The bundled in-process implementation has no real Worker to terminate.
  // ELK may mutate graph objects: keep callers' reusable model/data untouched.
  const copy = JSON.parse(JSON.stringify(graph)) as ElkNode;
  copy.layoutOptions = {
    "elk.algorithm": "layered", "elk.direction": "RIGHT", "elk.edgeRouting": "ORTHOGONAL",
    "elk.spacing.nodeNode": "32", "elk.layered.spacing.nodeNodeBetweenLayers": "64",
    ...copy.layoutOptions, ...layoutOptions,
  };
  return elk.layout(copy);
}
