import { base64, dataNote, fitImage } from "./composition";
import type { PreparedDocument } from "./types";

export async function writeXlsx(options: PreparedDocument): Promise<Uint8Array> {
  const module = await import("exceljs"); const ExcelJS = module.default ?? module;
  const workbook = new ExcelJS.Workbook(); workbook.creator = "AI Byters"; workbook.title = options.title;
  for (const [index, chart] of options.charts.entries()) {
    const sheet = workbook.addWorksheet(`Chart ${index + 1}`);
    sheet.addRow([chart.title]);
    for (const value of [chart.caption, chart.insight, chart.source ? `Source: ${chart.source}` : undefined]) if (value) sheet.addRow([value]);
    const start = sheet.rowCount + 1;
    const image = fitImage(chart.width, chart.height, 960, 540);
    sheet.addImage(workbook.addImage({ base64: base64(chart.png), extension: "png" }), { tl: { col: 0, row: start }, ext: { width: image.width, height: image.height } });
    if (options.includeData && chart.frame) {
      const data = workbook.addWorksheet(`Data ${index + 1}`);
      data.addRow(chart.frame.fields.map(field => field.label));
      // XLSX is the data format: preserve all supplied rows unless the caller explicitly sets a cap.
      const limit = options.dataRowLimit;
      for (const row of chart.frame.rows.slice(0, limit)) data.addRow(chart.frame.fields.map(field => row[field.key]));
      data.getRow(1).font = { bold: true }; data.views = [{ state: "frozen", ySplit: 1 }];
      if (chart.frame.rows.length > limit) {
        const note = workbook.addWorksheet(`Data note ${index + 1}`); note.addRow([dataNote(chart.frame, limit)]);
      }
    }
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
