# Chart documents for agents and products

`exportChartDocument()` creates genuine DOCX, PDF, XLSX and PPTX files in memory. Supply rendered chart assets together with editable titles, captions, implications and optional source notes. The chart visuals are embedded images; surrounding Word and PowerPoint text remains editable. This package does not create native Office chart objects.

Install only the optional format libraries you need:

```sh
pnpm add @aibyters/documents
pnpm add docx       # Word
pnpm add pdf-lib    # PDF
pnpm add exceljs    # Excel
pnpm add pptxgenjs  # PowerPoint

# Node SVG rasterization; unnecessary for PNG input:
pnpm add @resvg/resvg-js
```

```ts
import { exportChartDocument } from '@aibyters/documents';

const artifact = await exportChartDocument({
  format: 'pptx', // docx | pdf | xlsx | pptx
  title: 'Operating review',
  company: 'Veylora Energy Systems',
  subtitle: 'LTM ended 30 September 2026',
  theme: { ink: '#11283F', accent: '#007F82', fontFace: 'Arial' },
  charts: [{
    title: 'Revenue mix',
    png: renderedPngBytes, // or svg: selfContainedSvg
    caption: 'Hardware, monitoring software and lifecycle services.',
    insight: 'Review the recurring revenue attachment to the installed base.',
    source: 'Management revenue ledger; period defined above.',
    section: 'Revenue and earnings',
    frame: sourceDataFrame,
  }],
});
// { bytes: Uint8Array, mimeType: string, filename: string }
```

`DocumentChart` accepts `title`, exactly one `svg` or `png`, optional `width`/`height` rasterization bounds, `frame`, `section`, `caption`, `insight` and `source`. `ChartDocumentOptions` retains the original required `format`, `title` and `charts` fields and adds optional `company`, `subtitle`, `theme`, `includeData` and `dataRowLimit`. No network requests or file writes occur. Return the artifact bytes from your endpoint, save them with your host filesystem API, or use the MIME type in a browser download.

## Composition and pagination

- **Word:** A4 pages with consistent margins, native heading styles, page footers, aspect-preserving images and native narrative. Each chart starts a new page by default. Set `pagination: 'flow'` to place compact exhibits in normal document flow. Long prose continues naturally. Optional source-data appendices repeat table headers and split wide frames into six-column panels.
- **PDF:** A4 pages with measured text wrapping, native captions and sources, page numbers and continuation pages. `pagination: 'flow'` fits exhibits on available pages; the default `exhibit` gives each chart a new page. Heading and figure placement reserve narrative space; long prose is paginated instead of clipped. No title text is silently truncated.
- **PowerPoint:** widescreen 16:9, one chart per primary slide, editable title and narrative shapes, optional source footer and complete speaker notes. Long narrative/source text continues on additional detail slides. Images preserve the PNG’s intrinsic aspect ratio. `section` is retained in speaker notes. The optional subtitle is editable on the first slide.
- **Excel:** embedded chart pictures on chart sheets and typed source-data cells on separate data sheets. These remain ordinary editable spreadsheet values, not native chart series.

Colors in `theme.ink`, `accent`, `muted` and `background` accept six-digit RGB hex with an optional `#`. The default palette uses navy, teal, muted slate and white. These colors style the document; chart colors come from the supplied assets. `fontFace` applies to native Word/PowerPoint text; it does not embed a font. PDF uses Helvetica unless `pdfFont` is supplied.

## Source data is deliberate

DOCX, PDF and PPTX **omit data appendices by default**, even when a DataFrame accompanies a chart. This changes the previous automatic Word/PDF table behavior so normal reports do not grow into giant row listings. Existing function calls and required fields continue to work; add `includeData: true` to retain the former data-appendix behavior.

```ts
await exportChartDocument({
  format: 'docx', title: 'Review', charts,
  includeData: true, dataRowLimit: 100,
});
```

Editorial formats default to a 100-row limit per chart appendix. When rows are omitted, the document explicitly says how many of the supplied rows are shown. PowerPoint source-data appendices are editable text slides; PDF appendices are paginated text; Word appendices are native tables. XLSX includes **all supplied rows by default**; set `includeData: false` to omit data sheets or explicitly pass `dataRowLimit` to bound them with an omission note. Keep the original DataFrame for full evidence retention whenever using a bounded appendix.

## Assets and fonts

Supply `png: Uint8Array` for an export path that needs no DOM or rasterizer. The writer checks PNG headers and uses the image’s actual dimensions for layout, avoiding distortion from default declared bounds. `svg: string` is rasterized to PNG for consistent Office/PDF compatibility. SVG must be self-contained: no links, external resources, scripts, event handlers, CSS `url()` or `foreignObject`. Inline theme variables before export.

`svgToPng()` uses browser canvas or optional Node resvg. Inject `rasterizeSvg(svg,width,height)` for edge runtimes, custom fonts or a host renderer. The host should enforce its own request-size and execution limits for untrusted input.

For multilingual PDF narrative, install `@pdf-lib/fontkit` and pass `pdfFont: fontBytes` with a licensed TTF/OTF that covers every character. Missing glyphs reject explicitly; no fonts are fetched automatically. SVG chart labels use the fonts available to the rasterizer. Modern browsers and Node 18+ are supported; Office-native text layout can vary with the fonts installed by the recipient.

Implementation APIs: [PptxGenJS in-memory output](https://gitbrent.github.io/PptxGenJS/docs/usage-saving.html), [PptxGenJS images](https://gitbrent.github.io/PptxGenJS/docs/api-images.html), [docx Packer](https://docx.js.org/api/classes/index.Packer.html), [pdf-lib PDFDocument](https://pdf-lib.js.org/docs/api/classes/pdfdocument), [ExcelJS images](https://github.com/exceljs/exceljs#images), [resvg](https://github.com/thx/resvg-js).
