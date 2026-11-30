import { dataNote, fitImage, sourceRows } from "./composition";
import type { PreparedDocument } from "./types";

export async function writePdf(options: PreparedDocument): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create(); doc.setTitle(options.title); if (options.subtitle) doc.setSubject(options.subtitle);
  if (options.pdfFont) { const { default: fontkit } = await import("@pdf-lib/fontkit"); doc.registerFontkit(fontkit); }
  const font = await doc.embedFont(options.pdfFont ?? StandardFonts.Helvetica, { subset: Boolean(options.pdfFont) });
  const bold = options.pdfFont ? font : await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(font.getCharacterSet());
  const safe = (value: string) => {
    if ([...value].some(character => !supported.has(character.codePointAt(0)!))) throw new Error("PDF font does not support every label character; supply pdfFont with the required Unicode glyphs or use DOCX/XLSX/PPTX");
    return value;
  };
  const color = (hex: string) => rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255);
  const colors = { ink: color(options.theme.ink), accent: color(options.theme.accent), muted: color(options.theme.muted), background: color(options.theme.background) };
  const width = 595.28, height = 841.89, margin = 48, bodyWidth = width - 2 * margin;
  type Font = typeof font;
  function wrap(value: string, size: number, face: Font = font): string[] {
    return value.replace(/\r\n?/g, "\n").split("\n").flatMap(paragraph => {
      const lines: string[] = []; let line = "";
      for (const word of safe(paragraph.replace(/\t/g, " ")).split(/\s+/u)) {
        const joined = `${line}${line ? " " : ""}${word}`;
        if (line && face.widthOfTextAtSize(joined, size) > bodyWidth) { lines.push(line); line = ""; }
        for (const character of word) {
          if (line && face.widthOfTextAtSize(line + character, size) > bodyWidth) { lines.push(line); line = ""; }
          line += character;
        }
        // Retain spaces between words, but not at the start of the next wrapped line.
        line += " ";
      }
      lines.push(line.trimEnd()); return lines;
    });
  }
  let page!: ReturnType<typeof doc.addPage>;
  let y = 0;
  const newPage = () => {
    page = doc.addPage([width, height]);
    page.drawRectangle({ x: 0, y: 0, width, height, color: colors.background });
    let headerY = height - margin;
    for (const line of wrap([options.company, options.title].filter(Boolean).join(" / "), 9)) {
      page.drawText(line, { x: margin, y: headerY, size: 9, font, color: colors.muted }); headerY -= 12;
    }
    page.drawLine({ start: { x: margin, y: headerY - 2 }, end: { x: width - margin, y: headerY - 2 }, thickness: 1, color: colors.accent });
    y = headerY - 24;
  };
  function paragraph(value: string, size = 11, kind: "ink" | "accent" | "muted" = "ink", face: Font = font) {
    const leading = size * 1.35;
    for (const line of wrap(value, size, face)) {
      if (y - leading < 56) newPage();
      page.drawText(line, { x: margin, y, size, font: face, color: colors[kind] }); y -= leading;
    }
    y -= 8;
  }
  for (const [index, chart] of options.charts.entries()) {
    if (index === 0 || options.pagination !== "flow") newPage();
    if (index === 0) {
      paragraph(options.title, 22, "ink", bold);
      if (options.subtitle) paragraph(options.subtitle, 12, "muted");
    }
    const image = await doc.embedPng(chart.png);
    const size = fitImage(image.width, image.height, bodyWidth, 330);
    const headingHeight = wrap(chart.title, 17, bold).length * 23 + (chart.section ? 20 : 0);
    const notesHeight = (chart.caption ? wrap(chart.caption, 11).length * 14.85 + 8 : 0)
      + (chart.insight ? wrap(`Implication: ${chart.insight}`, 11).length * 14.85 + 8 : 0)
      + (chart.source ? wrap(`Source: ${chart.source}`, 9).length * 12.15 + 8 : 0);
    if (y - headingHeight - size.height - Math.min(notesHeight, 180) < 76) newPage();
    if (chart.section) paragraph(chart.section, 9, "accent", bold);
    paragraph(chart.title, 17, "ink", bold);
    page.drawImage(image, { x: margin + (bodyWidth - size.width) / 2, y: y - size.height, width: size.width, height: size.height });
    y -= size.height + 16;
    if (chart.caption) paragraph(chart.caption);
    if (chart.insight) paragraph(`Implication: ${chart.insight}`, 11, "accent");
    if (chart.source) paragraph(`Source: ${chart.source}`, 9, "muted");
  }
  if (options.includeData) for (const chart of options.charts) {
    if (!chart.frame?.fields.length) continue;
    newPage(); paragraph(`${chart.title} - source data`, 17, "ink", bold);
    paragraph(dataNote(chart.frame, options.dataRowLimit), 9, "muted");
    const rows = sourceRows(chart.frame, options.dataRowLimit);
    paragraph(rows[0].join(" | "), 10, "accent", bold);
    for (const row of rows.slice(1)) paragraph(row.join(" | "), 9);
  }
  for (const [index, p] of doc.getPages().entries()) {
    p.drawLine({ start: { x: margin, y: 42 }, end: { x: width - margin, y: 42 }, thickness: 0.5, color: colors.muted });
    p.drawText(`${index + 1} / ${doc.getPageCount()}`, { x: width - margin - 40, y: 28, size: 8, font, color: colors.muted });
  }
  return doc.save();
}
