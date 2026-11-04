# Optional visualization engines

`@aibyters/engines` is a framework-independent, opt-in companion. It never imports engine runtimes until an adapter is called. Install only the engines you use in the host product:

For minimal TypeScript installations, import a dedicated subpath (`@aibyters/engines/elk`, `/echarts`, `/deck`, `/d3`, or `/capabilities`) so declaration resolution only needs that engine's peers. The root entry provides the complete API.

```sh
pnpm add @aibyters/engines
pnpm add echarts@^5.6 echarts-gl@^2.0.9 # 3D/animated flows
pnpm add @deck.gl/core@^9.1 @deck.gl/layers@^9.1 # spatial layers
pnpm add d3@^7.9 # custom SVG
pnpm add elkjs@^0.11 # diagram layout
```

This adapter pairs ECharts GL 2.x with ECharts 5.x. Keep those supported peer ranges when installing. Every optional runtime is external in the built package, so a core chart installation does not acquire GPU engines. The TypeScript public declarations reference engine types; TypeScript consumers should install corresponding engines they use (`@types/d3` for D3).

```ts
import { mountECharts, createAnimatedFlow3D, layoutDiagram } from '@aibyters/engines';

const chart = await mountECharts(container, createAnimatedFlow3D([
  { coords: [[0, 0, 0], [10, 20, 5], [20, 25, 10]] }
]), { gl: true, width: 800, height: 500 });
// Call after the scene finishes drawing; WebGL is a raster output.
const pngDataUrl = chart.exportImage('png');
chart.resize(600, 400);
chart.dispose();

const layout = await layoutDiagram({
  id: 'policy',
  children: [{ id: 'request', width: 140, height: 60 }, { id: 'gate', width: 140, height: 60 }],
  edges: [{ id: 'approval', sources: ['request'], targets: ['gate'] }]
});
// Draw children at their returned x/y and edges from their returned sections.
```

For deck.gl, `createSpatialLayers({points, arcs, geojson})` returns real scatterplot, arc, and GeoJSON layers. Pass them to `mountDeck(canvas, {initialViewState: {longitude: 90.4, latitude: 23.8, zoom: 5}, controller: true, layers})`. The host owns its canvas and optional basemap. After `onAfterRender`, `exportImage()` returns a PNG of those layers; it does not capture an independently rendered basemap. `update()` calls Deck's `setProps`, and `dispose()` calls `finalize`.

`mountD3(host, data, (svg, data, d3) => { ... }, {width, height, title})` creates an accessible SVG, calls a trusted host draw function, and exposes `update`, `exportSvg`, and `dispose`. The draw function may return a cleanup function for timers/listeners; it runs before updates and on disposal. Use `text()` for data labels, and never execute model-generated JavaScript or insert untrusted SVG/HTML.

`layoutDiagram` uses real ELK layered layout with orthogonal edge routing in Node or browsers. It clones input and uses an independent in-process layout instance for each request. Large interactive graphs should use a host-managed ELK Web Worker; this convenience API uses the bundled in-process engine and can occupy the main thread.

For agent tools, expose `ENGINE_CAPABILITIES` alongside the chart catalog. ECharts/deck/D3 drawing requires a browser DOM; ECharts GL and deck require WebGL. Supply an explicit 2D SVG fallback for GPU-only visualizations when producing Word, PDF or Excel documents. No adapter silently converts GPU scenes into editable document charts. ECharts SVG and D3 SVG preserve vector geometry; WebGL PNG captures the current view and animation frame, and must be captured after render completion. External images must satisfy browser CORS rules for raster export.

Verified API references: [ECharts imports](https://echarts.apache.org/handbook/en/basics/import/), [ECharts GL compatibility and registration](https://github.com/ecomfe/echarts-gl), [Deck lifecycle](https://deck.gl/docs/api-reference/core/deck), [D3 selections](https://d3js.org/d3-selection), [elkjs API](https://github.com/kieler/elkjs).

Development verification: run `pnpm test` at the workspace root for the ELK, D3, and lifecycle tests. After building this package, `pnpm --filter @aibyters/engines test:browser` exercises native ECharts SVG mount, update, resize, export, and disposal in headless Chrome. Set `CHROME_PATH` when Chrome is installed outside its Windows default location. GPU scene rendering still requires a WebGL browser check on target hardware.
