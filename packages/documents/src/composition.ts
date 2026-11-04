import type { DataFrame } from "@aibyters/spec";
import type { ChartDocumentOptions, ResolvedTheme } from "./types";

export function resolveTheme(theme: ChartDocumentOptions["theme"] = {}): ResolvedTheme {
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) throw new Error("Document theme must be an object of colors and fontFace");
  const result = { ink: "11283F", accent: "007F82", muted: "536877", background: "FFFFFF", fontFace: "Arial", ...theme };
  for (const key of ["ink", "accent", "muted", "background"] as const) {
    if (typeof result[key] !== "string" || !/^#?[\da-f]{6}$/i.test(result[key])) throw new Error(`Document theme ${key} must be a six-digit RGB hex color`);
    result[key] = result[key].replace(/^#/, "");
  }
  if (typeof result.fontFace !== "string" || !result.fontFace.trim()) throw new Error("Document theme fontFace must be a nonempty font name");
  return result;
}
export function cell(value: unknown): string { return value == null ? "" : value instanceof Date ? value.toISOString() : String(value); }
export function sourceRows(frame: DataFrame, limit: number) {
  return [frame.fields.map(field => field.label), ...frame.rows.slice(0, limit).map(row => frame.fields.map(field => cell(row[field.key])))];
}
export function dataNote(frame: DataFrame, limit: number): string {
  return frame.rows.length > limit ? `Source data: showing ${limit.toLocaleString()} of ${frame.rows.length.toLocaleString()} rows. The complete DataFrame is not embedded in this document.` : `Source data: ${frame.rows.length.toLocaleString()} rows.`;
}
export function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
export function fitImage(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}
/** Conservative text wrapping for PowerPoint's editable shapes; never drops source text. */
export function wrapText(value: string, columns: number): string[] {
  return value.replace(/\r\n?/g, "\n").split("\n").flatMap(paragraph => {
    if (!paragraph) return [""];
    const lines: string[] = []; let line = "";
    for (const word of paragraph.split(/\s+/u)) {
      if (line && [...`${line} ${word}`].length > columns) { lines.push(line); line = ""; }
      const characters = [...word];
      while (characters.length > columns) {
        if (line) { lines.push(line); line = ""; }
        lines.push(characters.splice(0, columns).join(""));
      }
      const remainder = characters.join("");
      if (remainder) line += `${line ? " " : ""}${remainder}`;
    }
    if (line) lines.push(line);
    return lines;
  });
}
