import type { DataFrame } from "@aibyters/spec";

export type DocumentFormat = "docx" | "pdf" | "xlsx" | "pptx";
export interface DocumentChart {
  title: string;
  /** Exactly one self-contained SVG or PNG. Inline theme variables before exporting SVG. */
  svg?: string;
  png?: Uint8Array;
  /** Rasterization bounds. Composed images always preserve the resulting PNG's aspect ratio. */
  width?: number;
  height?: number;
  frame?: DataFrame;
  section?: string;
  caption?: string;
  insight?: string;
  source?: string;
}
export interface DocumentTheme {
  /** Six-digit RGB hex, with or without #. */
  ink?: string;
  accent?: string;
  muted?: string;
  background?: string;
  /** DOCX/PPTX text face. PDF uses Helvetica or pdfFont. */
  fontFace?: string;
}
export interface ChartDocumentOptions {
  format: DocumentFormat;
  title: string;
  subtitle?: string;
  company?: string;
  filename?: string;
  charts: DocumentChart[];
  theme?: DocumentTheme;
  /** Flow compact exhibits onto available pages in DOCX/PDF; default is one exhibit per page. */
  pagination?: "exhibit" | "flow";
  /** Include source-data appendices. Default false in editorial formats; true in XLSX. */
  includeData?: boolean;
  /** Maximum source rows per chart appendix. Default 100; an omission note always states the limit. */
  dataRowLimit?: number;
  rasterizeSvg?: (svg: string, width: number, height: number) => Promise<Uint8Array>;
  /** Licensed TTF/OTF covering your PDF text. Requires @pdf-lib/fontkit. */
  pdfFont?: Uint8Array;
}
export interface DocumentArtifact { bytes: Uint8Array; mimeType: string; filename: string }
export interface ResolvedTheme { ink: string; accent: string; muted: string; background: string; fontFace: string }
export type PreparedChart = Omit<DocumentChart, "svg" | "png" | "width" | "height"> & { png: Uint8Array; width: number; height: number };
export interface PreparedDocument extends Omit<ChartDocumentOptions, "charts" | "theme" | "includeData" | "dataRowLimit"> {
  charts: PreparedChart[];
  theme: ResolvedTheme;
  includeData: boolean;
  dataRowLimit: number;
}
