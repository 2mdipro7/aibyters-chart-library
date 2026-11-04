import type { DataFrame, Primitive } from "@aibyters/spec";

/** Pivot long-form series by an explicit color dimension; duplicates sum within a series. */
export function mapSeries(frame: DataFrame, index: string, measures: string[], color?: string) {
  const labels = new Map(frame.fields.map(f => [f.key, f.label]));
  if (!color) return { data: frame.rows, index, categories: measures, seriesLabels: Object.fromEntries(measures.map(k => [k, labels.get(k) ?? k])) };
  const groups = [...new Set(frame.rows.map(r => String(r[color] ?? "(blank)")))];
  if (groups.length * measures.length > 200) throw new Error("Color grouping creates more than 200 series; aggregate the grouping dimension first.");
  const categories = groups.flatMap((_, i) => measures.map((__, j) => `__series_${i}_${j}`));
  const output = new Map<string, Record<string, Primitive>>();
  const groupIndex = new Map(groups.map((name, i) => [name, i]));
  for (const row of frame.rows) {
    const value = row[index];
    const key = JSON.stringify([typeof value, value]);
    let result = output.get(key);
    if (!result) { result = { __index: value ?? null }; output.set(key, result); }
    const i = groupIndex.get(String(row[color] ?? "(blank)"))!;
    measures.forEach((measure, j) => {
      const seriesKey = `__series_${i}_${j}`;
      const n = row[measure];
      if (n == null) { result![seriesKey] ??= null; return; }
      if (typeof n !== "number" || !Number.isFinite(n)) throw new Error(`Color-grouped measure '${measure}' must contain numbers or null.`);
      result![seriesKey] = Number(result![seriesKey] ?? 0) + n;
    });
  }
  const seriesLabels = Object.fromEntries(groups.flatMap((group, i) => measures.map((measure, j) => [`__series_${i}_${j}`, measures.length === 1 ? group : `${group} / ${labels.get(measure) ?? measure}`])));
  return { data: [...output.values()], index: "__index", categories, seriesLabels };
}
