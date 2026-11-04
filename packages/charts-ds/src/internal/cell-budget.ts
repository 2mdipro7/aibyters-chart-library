/** Prevent sparse inputs from expanding into an unbounded Cartesian SVG. */
export const MAX_HEATMAP_CELLS = 10_000;
export function heatmapCellCount(data: ReadonlyArray<{ x: string; y: string }>, xOrder: string[] = [], yOrder: string[] = []): number {
 const xs = new Set(xOrder), ys = new Set(yOrder);
 for (const row of data) { xs.add(row.x); ys.add(row.y); }
 return xs.size * ys.size;
}
