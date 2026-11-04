export interface DiagramEdge { source: string; target: string; label?: string }

/** Stable topological ranks; rejects cycles rather than passing them to a Sankey renderer. */
export function rankGraph(edges: DiagramEdge[]): Map<string, number> | null {
  const ranks = new Map<string, number>();
  const indegree = new Map<string, number>();
  const next = new Map<string, string[]>();
  for (const { source, target } of edges) {
    if (!indegree.has(source)) indegree.set(source, 0);
    indegree.set(target, (indegree.get(target) ?? 0) + 1);
    const targets = next.get(source);
    if (targets) targets.push(target);
    else next.set(source, [target]);
  }
  const queue = [...indegree].filter(([, n]) => n === 0).map(([id]) => id);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    ranks.set(id, ranks.get(id) ?? 0);
    for (const target of next.get(id) ?? []) {
      ranks.set(target, Math.max(ranks.get(target) ?? 0, ranks.get(id)! + 1));
      indegree.set(target, indegree.get(target)! - 1);
      if (indegree.get(target) === 0) queue.push(target);
    }
  }
  return queue.length === indegree.size ? ranks : null;
}

/** Strict date-only parsing avoids timezone shifts and JavaScript's invalid-day rollover. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
