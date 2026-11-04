/** One visit per row, preserving first appearance and row identity. */
export function groupScatterRows<T extends Record<string, any>>(data: T[], key: string): Map<string, T[]> {
 const groups = new Map<string, T[]>();
 for (const row of data) { const name = String(row[key]); const rows = groups.get(name); if (rows) rows.push(row); else groups.set(name, [row]); }
 return groups;
}
