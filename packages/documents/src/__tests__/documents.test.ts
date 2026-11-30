import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { exportChartDocument, type ChartDocumentOptions } from "../index";

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><rect width="320" height="160" fill="#0f766e"/><text x="10" y="30" fill="white">Chart</text></svg>';
const options = { title: "Report", charts: [{ title: "Revenue", svg, frame: { fields: [{ key: "name", label: "Name", type: "string" as const }, { key: "value", label: "Value", type: "number" as const }], rows: [{ name: "A & B", value: 42 }] } }] };

describe("document exports", () => {
  it("flows compact exhibits together while retaining explicit exhibit pagination", async () => {
    const charts = [options.charts[0], {...options.charts[0], title: "Quality"}];
    const flow = await PDFDocument.load((await exportChartDocument({...options,charts,format:"pdf",pagination:"flow"})).bytes);
    const separate = await PDFDocument.load((await exportChartDocument({...options,charts,format:"pdf"})).bytes);
    expect(flow.getPageCount()).toBe(1);expect(separate.getPageCount()).toBe(2);
    const many = await PDFDocument.load((await exportChartDocument({...options,charts:[...charts,...charts],format:"pdf",pagination:"flow"})).bytes);
    expect(many.getPageCount()).toBe(2);
    const word = await JSZip.loadAsync((await exportChartDocument({...options,charts,format:"docx",pagination:"flow"})).bytes);
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml).toContain("Quality");expect(xml).not.toContain("<w:pageBreakBefore/>");
  });
  it("creates a DOCX with a chart image and escaped source data", async () => {
    const result = await exportChartDocument({ ...options, format: "docx", includeData: true });
    const zip = await JSZip.loadAsync(result.bytes);
    expect(Object.keys(zip.files).some((name) => /^word\/media\/.*\.png$/.test(name))).toBe(true);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("A &amp; B"); expect(xml).toContain("Revenue"); expect(result.filename).toBe("Report.docx");
  });
  it("creates a readable PDF with chart and data appendix", async () => {
    const result = await exportChartDocument({ ...options, format: "pdf", includeData: true });
    const doc = await PDFDocument.load(result.bytes);
    expect(doc.getPageCount()).toBe(2); expect(doc.getTitle()).toBe("Report");
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
  });
  it("creates a real XLSX with drawings and numeric source cells", async () => {
    const result = await exportChartDocument({ ...options, format: "xlsx" });
    const zip = await JSZip.loadAsync(result.bytes);
    expect(zip.file("xl/media/image1.png")).not.toBeNull();
    expect(await zip.file("xl/worksheets/sheet2.xml")!.async("string")).toContain('<v>42</v>');
    expect(zip.file("xl/drawings/drawing1.xml")).not.toBeNull();
  }, 20000);
  it("rejects unsafe SVGs and ambiguous assets before creating documents", async () => {
    await expect(exportChartDocument({ ...options, format: "pdf", charts: [{ title: "x", svg: '<svg><image href="https://example.com/a.png"/></svg>' }] })).rejects.toThrow("self-contained");
    await expect(exportChartDocument({ ...options, format: "pdf", charts: [{ title: "x", svg, png: new Uint8Array([1]) }] })).rejects.toThrow("exactly one");
  });
  it("creates a multi-chart PPTX with editable narrative and embedded pictures", async () => {
    const result = await exportChartDocument({ format: "pptx", title: "Board Review", company: "Veylora", subtitle: "Operating review", charts: [
      { title: "Revenue", svg, caption: "Revenue context", insight: "Protect recurring revenue", source: "Management ledger" },
      { title: "Quality", svg: svg.replace("#0f766e", "#193855"), caption: "Quality context", source: "Test register" },
    ] });
    const zip = await JSZip.loadAsync(result.bytes);
    const slides = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
    expect(slides).toHaveLength(2);
    const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(xml).toContain("<p:pic>"); expect(xml).toContain("<a:t>Revenue</a:t>");
    expect(xml).toContain("Revenue context"); expect(xml).toContain("Protect recurring revenue"); expect(xml).toContain("Management ledger");
    expect(Object.keys(zip.files).filter(name => /^ppt\/media\/.*\.png$/.test(name))).toHaveLength(2);
    expect(Object.keys(zip.files).some(name => /^ppt\/charts\/chart\d+\.xml$/.test(name))).toBe(false);
    expect(xml).not.toContain("<c:chart");
    expect(result.mimeType).toBe("application/vnd.openxmlformats-officedocument.presentationml.presentation");
  }, 20000);
  it("continues long presentation narrative without dropping its final text", async () => {
    const result = await exportChartDocument({ format: "pptx", title: "Review", charts: [{ title: "Analysis", svg, insight: `${"Operating evidence supports targeted review. ".repeat(90)}FINAL_INSIGHT_MARKER`, source: `${"Evidence register. ".repeat(100)}FINAL_SOURCE_MARKER` }] });
    const zip = await JSZip.loadAsync(result.bytes);
    const slides = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
    expect(slides.length).toBeGreaterThan(2);
    const xml = (await Promise.all(slides.map(name => zip.file(name)!.async("string")))).join("\n");
    expect(xml).toContain("FINAL_INSIGHT_MARKER"); expect(xml).toContain("FINAL_SOURCE_MARKER");
  }, 20000);
  it("omits editorial data tables by default and preserves native chart metadata", async () => {
    const result = await exportChartDocument({ ...options, format: "docx", company: "Veylora", subtitle: "Operating review", charts: [{ ...options.charts[0], caption: "Operating context", insight: "Review the mix", source: "Source register" }] });
    const zip = await JSZip.loadAsync(result.bytes); const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).not.toContain("<w:tbl>"); expect(xml).not.toContain("A &amp; B");
    for (const value of ["Veylora", "Operating review", "Operating context", "Review the mix", "Source register"]) expect(xml).toContain(value);
    const pdf = await PDFDocument.load((await exportChartDocument({ ...options, format: "pdf" })).bytes);
    expect(pdf.getPageCount()).toBe(1);
    const extent = xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"/)!;
    expect(Number(extent[1]) / Number(extent[2])).toBe(2); // The PNG aspect ratio wins over default declared bounds.
  });
  it("bounds optional data appendices with an explicit omission note", async () => {
    const result = await exportChartDocument({ format: "docx", title: "Review", includeData: true, dataRowLimit: 2, charts: [{ title: "Data", svg, frame: { fields: [{ key: "record", label: "Record", type: "string" }], rows: [{ record: "ROW_ONE" }, { record: "ROW_TWO" }, { record: "ROW_THREE" }] } }] });
    const zip = await JSZip.loadAsync(result.bytes); const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("showing 2 of 3 rows"); expect(xml).toContain("ROW_TWO"); expect(xml).not.toContain("ROW_THREE");
    expect(xml).toContain("<w:tblHeader");
  });
  it("retains more than 100 source rows in XLSX by default", async () => {
    const result = await exportChartDocument({ format: "xlsx", title: "Review", charts: [{ title: "Data", svg, frame: { fields: [{ key: "value", label: "Value", type: "number" }], rows: Array.from({ length: 125 }, (_, value) => ({ value })) } }] });
    const zip = await JSZip.loadAsync(result.bytes); const xml = await zip.file("xl/worksheets/sheet2.xml")!.async("string");
    expect(xml).toContain('<row r="126"'); expect(xml).toContain("<v>124</v>");
  }, 20000);
  it("paginates long PDF narrative and rejects unsupported glyphs explicitly", async () => {
    const result = await exportChartDocument({ format: "pdf", title: "Review", charts: [{ title: "Analysis", svg, insight: "Full analytical discussion. ".repeat(800) }] });
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBeGreaterThan(2);
    await expect(exportChartDocument({ format: "pdf", title: "Review", charts: [{ title: "Resistance Ω", svg }] })).rejects.toThrow("pdfFont");
  });
  it("validates theme and data controls before composition", async () => {
    await expect(exportChartDocument({ ...options, format: "pptx", theme: { accent: "red;bad" } })).rejects.toThrow("RGB hex");
    await expect(exportChartDocument({ ...options, format: "docx", dataRowLimit: 0 })).rejects.toThrow("positive safe integer");
    await expect(exportChartDocument({ ...options, format: "pptx", charts: [{ title: "Chart", png: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) }] } as ChartDocumentOptions)).rejects.toThrow("valid PNG");
  });
});
