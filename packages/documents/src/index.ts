import { checkSvg, pngDimensions, svgToPng, validateDimensions } from "./assets";
import { resolveTheme } from "./composition";
import { writeDocx } from "./docx";
import { writePdf } from "./pdf";
import { writePptx } from "./pptx";
import { writeXlsx } from "./xlsx";
import type { ChartDocumentOptions, DocumentArtifact, DocumentFormat, PreparedChart, PreparedDocument } from "./types";

export type { ChartDocumentOptions, DocumentArtifact, DocumentChart, DocumentFormat, DocumentTheme } from "./types";
export { svgToPng } from "./assets";
export const documentMimeTypes: Record<DocumentFormat, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** Compose real Office/PDF artifacts from rendered charts, editable narrative and optional source data. */
export async function exportChartDocument(options: ChartDocumentOptions): Promise<DocumentArtifact> {
  if (!Object.prototype.hasOwnProperty.call(documentMimeTypes, options.format)) throw new Error("Unsupported document format");
  if (typeof options.title !== "string" || !options.title.trim() || !Array.isArray(options.charts) || !options.charts.length) throw new Error("A document title and at least one chart are required");
  if (options.title.length > 300) throw new Error("Document titles must be at most 300 characters");
  for (const key of ["subtitle", "company"] as const) if (options[key] !== undefined && typeof options[key] !== "string") throw new Error(`${key} must be text`);
  if (options.company && options.company.length > 200) throw new Error("Company names must be at most 200 characters");
  if (options.includeData !== undefined && typeof options.includeData !== "boolean") throw new Error("includeData must be a boolean");
  if (options.pagination !== undefined && !["exhibit", "flow"].includes(options.pagination)) throw new Error("Unsupported pagination");
  const dataRowLimit = options.dataRowLimit ?? (options.format === "xlsx" ? Number.MAX_SAFE_INTEGER : 100);
  if (!Number.isSafeInteger(dataRowLimit) || dataRowLimit < 1) throw new Error("dataRowLimit must be a positive safe integer");
  const theme = resolveTheme(options.theme);
  const charts: PreparedChart[] = [];
  for (const chart of options.charts) {
    if (typeof chart.title !== "string" || !chart.title.trim() || Boolean(chart.svg) === Boolean(chart.png)) throw new Error("Each chart needs a title and exactly one SVG or PNG asset");
    if (chart.title.length > 300) throw new Error("Chart titles must be at most 300 characters");
    for (const key of ["section", "caption", "insight", "source"] as const) if (chart[key] !== undefined && typeof chart[key] !== "string") throw new Error(`${key} must be text`);
    if (chart.frame && (!Array.isArray(chart.frame.fields) || !Array.isArray(chart.frame.rows))) throw new Error("Chart source data must contain fields and rows arrays");
    const width = chart.width ?? 960, height = chart.height ?? 540; validateDimensions(width, height);
    if (chart.svg) { if (typeof chart.svg !== "string") throw new Error("svg must be a string"); checkSvg(chart.svg); }
    const png = chart.png ?? await (options.rasterizeSvg ?? svgToPng)(chart.svg!, width, height);
    if (!(png instanceof Uint8Array)) throw new Error("PNG assets must be Uint8Array bytes");
    const dimensions = pngDimensions(png);
    charts.push({ title: chart.title, png, ...dimensions, frame: chart.frame, section: chart.section, caption: chart.caption, insight: chart.insight, source: chart.source });
  }
  const prepared: PreparedDocument = { ...options, charts, theme, dataRowLimit, includeData: options.includeData ?? options.format === "xlsx" };
  const bytes = options.format === "docx" ? await writeDocx(prepared) : options.format === "pdf" ? await writePdf(prepared) : options.format === "pptx" ? await writePptx(prepared) : await writeXlsx(prepared);
  const name = (options.filename ?? options.title).replace(/\.(docx|pdf|xlsx|pptx)$/i, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "charts";
  return { bytes, mimeType: documentMimeTypes[options.format], filename: `${name}.${options.format}` };
}
