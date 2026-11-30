import { dataNote, fitImage, sourceRows } from "./composition";
import type { PreparedDocument } from "./types";

export async function writeDocx(options: PreparedDocument): Promise<Uint8Array> {
  const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, HeadingLevel, Footer, PageNumber, AlignmentType, WidthType } = await import("docx");
  const { theme } = options;
  const paragraph = (text: string, extra: Record<string, unknown> = {}) => new Paragraph({
    spacing: { after: 120, line: 276 },
    children: [new TextRun({ text, font: theme.fontFace, size: 22, color: theme.ink })], ...extra,
  });
  const blocks: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  for (const [index, chart] of options.charts.entries()) {
    if (index === 0) {
      if (options.company) blocks.push(paragraph(options.company, { keepNext: true }));
      blocks.push(new Paragraph({ text: options.title, heading: HeadingLevel.TITLE, keepNext: true, spacing: { after: 180 } }));
      if (options.subtitle) blocks.push(paragraph(options.subtitle));
    }
    const breakBefore = index > 0 && options.pagination !== "flow";
    if (chart.section) blocks.push(paragraph(chart.section, { pageBreakBefore: breakBefore, keepNext: true }));
    blocks.push(new Paragraph({ text: chart.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: breakBefore && !chart.section, keepNext: true, spacing: { before: index ? 240 : 120, after: 120, line: 276 } }));
    // A4, 0.75-inch margins. Reserve space for the report header, caption, insight and source.
    const size = fitImage(chart.width, chart.height, 640, 440);
    blocks.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new ImageRun({ type: "png", data: chart.png, transformation: { width: Math.round(size.width), height: Math.round(size.height) }, altText: { title: chart.title, name: chart.title, description: chart.caption ?? chart.title } })] }));
    if (chart.caption) blocks.push(paragraph(chart.caption));
    if (chart.insight) blocks.push(new Paragraph({ spacing: { before: 80, after: 140, line: 276 }, children: [new TextRun({ text: "Implication  ", bold: true, color: theme.accent }), new TextRun({ text: chart.insight, color: theme.ink })] }));
    if (chart.source) blocks.push(new Paragraph({ spacing: { before: 80, after: 140, line: 240 }, children: [new TextRun({ text: `Source: ${chart.source}`, size: 18, color: theme.muted })] }));
  }
  if (options.includeData) for (const chart of options.charts) {
    if (!chart.frame?.fields.length) continue;
    blocks.push(new Paragraph({ text: `${chart.title} — source data`, heading: HeadingLevel.HEADING_1, pageBreakBefore: true, keepNext: true }));
    blocks.push(paragraph(dataNote(chart.frame, options.dataRowLimit)));
    // Split wide frames into six-column panels instead of shrinking text across an unreadable table.
    const rows = sourceRows(chart.frame, options.dataRowLimit);
    for (let column = 0; column < chart.frame.fields.length; column += 6) {
      if (chart.frame.fields.length > 6) blocks.push(paragraph(`Fields ${column + 1}–${Math.min(column + 6, chart.frame.fields.length)}`, { keepNext: true }));
      blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: rows.map((row, rowIndex) => new TableRow({ tableHeader: rowIndex === 0, children: row.slice(column, column + 6).map(text => new TableCell({ shading: rowIndex === 0 ? { fill: theme.accent } : undefined, margins: { top: 90, bottom: 90, left: 90, right: 90 }, children: [new Paragraph({ spacing: { after: 40, line: 240 }, children: [new TextRun({ text, size: 20, color: rowIndex === 0 ? "FFFFFF" : theme.ink, bold: rowIndex === 0 })] })] })) })) }));
      blocks.push(paragraph(""));
    }
  }
  const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${options.company ?? options.title}  |  `, size: 17, color: theme.muted }), new TextRun({ children: [PageNumber.CURRENT], size: 17, color: theme.muted })] })] });
  return new Uint8Array(await Packer.toArrayBuffer(new Document({ title: options.title, subject: options.subtitle, background: { color: theme.background }, styles: { default: { document: { run: { font: theme.fontFace, size: 22, color: theme.ink }, paragraph: { spacing: { after: 120, line: 276 } } } }, paragraphStyles: [
    { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { font: theme.fontFace, size: 40, bold: true, color: theme.ink } },
    { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", run: { font: theme.fontFace, size: 30, bold: true, color: theme.accent } },
  ] }, sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } }, footers: { default: footer }, children: blocks }] })));
}
