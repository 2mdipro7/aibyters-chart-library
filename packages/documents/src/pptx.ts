import { base64, dataNote, fitImage, sourceRows, wrapText } from "./composition";
import type { PreparedDocument } from "./types";

export async function writePptx(options: PreparedDocument): Promise<Uint8Array> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE"; deck.author = "AI Byters"; deck.company = options.company ?? ""; deck.subject = options.subtitle ?? ""; deck.title = options.title;
  const { theme } = options;
  deck.theme = { headFontFace: theme.fontFace, bodyFontFace: theme.fontFace };
  const common = { fontFace: theme.fontFace, color: theme.ink, margin: 0, breakLine: false };
  let slideCount = 0;
  const headerLines = wrapText([options.company, options.title].filter(Boolean).join(" / "), 170);
  const headerHeight = Math.max(0.18, headerLines.length * 0.15);
  const ruleY = 0.2 + headerHeight + 0.12;
  function newSlide() {
    const slide = deck.addSlide(); slide.background = { color: theme.background };
    slide.addText(headerLines.join("\n"), { ...common, x: 0.55, y: 0.2, w: 12.2, h: headerHeight, fontSize: 9, color: theme.muted, fit: "shrink" });
    slide.addShape(deck.ShapeType.line, { x: 0.55, y: ruleY, w: 12.2, h: 0, line: { color: theme.accent, width: 1.2 } });
    slide.addText(String(++slideCount), { ...common, x: 12.3, y: 7.1, w: 0.4, h: 0.15, align: "right", fontSize: 9, color: theme.muted });
    return slide;
  }
  function title(slide: ReturnType<typeof deck.addSlide>, value: string) {
    const lines = wrapText(value, 63);
    const h = Math.min(1.5, Math.max(0.5, lines.length * 0.38));
    slide.addText(lines.join("\n"), { ...common, x: 0.55, y: ruleY + 0.2, w: 12.2, h, fontSize: 26, bold: true, fit: "shrink", valign: "top" });
    return ruleY + 0.2 + h + 0.18;
  }
  function continueText(heading: string, lines: string[]) {
    while (lines.length) {
      const slide = newSlide(); const top = title(slide, heading);
      const capacity = Math.max(1, Math.floor((6.8 - top) * 72 / 22));
      slide.addText(lines.splice(0, capacity).join("\n"), { ...common, x: 0.6, y: top, w: 12.1, h: 6.8 - top, fontSize: 17, lineSpacingMultiple: 1.15, valign: "top", fit: "shrink" });
    }
  }
  for (const [index, chart] of options.charts.entries()) {
    const slide = newSlide(); const top = title(slide, chart.title);
    const narrative = [chart.caption ? `Context\n${chart.caption}` : "", chart.insight ? `Implication\n${chart.insight}` : ""].filter(Boolean).join("\n\n");
    const hasSidebar = Boolean(narrative);
    const area = { x: 0.6, y: top, w: hasSidebar ? 8.45 : 12.1, h: 6.65 - top };
    const image = fitImage(chart.width, chart.height, area.w, area.h);
    slide.addImage({ data: `image/png;base64,${base64(chart.png)}`, x: area.x + (area.w - image.width) / 2, y: area.y + (area.h - image.height) / 2, w: image.width, h: image.height, altText: chart.caption ?? chart.title });
    const sidebarLines = wrapText(narrative, 30);
    const sidebarCapacity = Math.max(1, Math.floor(area.h * 72 / 18));
    const first = sidebarLines.splice(0, sidebarCapacity);
    if (hasSidebar) slide.addText(first.join("\n"), { ...common, x: 9.35, y: top + 0.03, w: 3.35, h: area.h - 0.03, fontSize: 15, lineSpacingMultiple: 1.15, valign: "top", fit: "shrink" });
    const sourceLines = chart.source ? wrapText(`Source: ${chart.source}`, 165) : [];
    if (sourceLines.length) slide.addText(sourceLines.splice(0, 2).join("\n"), { ...common, x: 0.6, y: 6.84, w: 11.5, h: 0.33, fontSize: 9, color: theme.muted, fit: "shrink", valign: "top" });
    slide.addNotes([chart.section ? `Section: ${chart.section}` : undefined, options.subtitle, chart.caption, chart.insight, chart.source ? `Source: ${chart.source}` : undefined].filter(Boolean).join("\n\n"));
    if (sidebarLines.length || sourceLines.length) {
      const rest = [sidebarLines.length ? wrapText(sidebarLines.join(" "), 88).join("\n") : "", sourceLines.length ? wrapText(`Source continued: ${sourceLines.join(" ")}`, 88).join("\n") : ""].filter(Boolean).join("\n\n").split("\n");
      continueText(`${chart.title} - detail`, rest);
    }
    // Make the document subtitle editable and visible without adding a mandatory cover slide.
    if (index === 0 && options.subtitle) {
      const subtitle = wrapText(options.subtitle, 165);
      slide.addText(subtitle.shift()!, { ...common, x: 0.6, y: 7.22, w: 12.1, h: 0.17, fontSize: 9, color: theme.muted, fit: "shrink" });
      if (subtitle.length) continueText("Report context", wrapText(subtitle.join(" "), 88));
    }
  }
  if (options.includeData) for (const chart of options.charts) {
    if (!chart.frame?.fields.length) continue;
    const rows = sourceRows(chart.frame, options.dataRowLimit);
    const lines = [dataNote(chart.frame, options.dataRowLimit), "", ...rows.flatMap(row => wrapText(row.join(" | "), 88))];
    continueText(`${chart.title} - source data`, lines);
  }
  return new Uint8Array(await deck.write({ outputType: "arraybuffer", compression: true }) as ArrayBuffer);
}
