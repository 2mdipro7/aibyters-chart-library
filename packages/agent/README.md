# Agent API and visual stories

AI Byters accepts declarative JSON without an AI-provider dependency. Use the same request in React, the Fetch-compatible HTTP handler, or the fetch SDK. Packages are local workspace packages until packed/published by the host; this repository does not publish them automatically.

## Quick start

```ts
import { createVisualizationClient } from '@aibyters/agent';
const charts = createVisualizationClient({ baseUrl: '/visualizations' });
const choices = await charts.recommend('distribution');
const capability = await charts.catalog('violin');
const input = {
  spec: { kind: 'violin', title: 'Production cycle distribution',
    encodings: { group: 'line', value: 'hours' },
    presentation: { showMedian: true } },
  frame: {
    fields: [{ key: 'line', label: 'Line', type: 'string' },
             { key: 'hours', label: 'Hours', type: 'number' }],
    rows: [{ line: 'A', hours: 8 }, { line: 'A', hours: 9 },
           { line: 'B', hours: 10 }, { line: 'B', hours: 12 }],
  },
  style: { colors: ['#007f82', '#c68445'], legend: false },
  width: 1100, height: 650, fontSize: 18, format: 'png',
};
const checked = await charts.validate(input); // inspect checked.warnings
const image = await charts.render(input); // Blob
const revised = await charts.patch(input, { style: { legend: { position: 'bottom' } } });
```

Discovery lists what each kind supports. Native component-specific controls live in `spec.presentation`; common controls live in `style`. Do not send arbitrary component props, code, callback strings or CSS. Unknown request/style/spec keys are rejected. Not all native component features apply to all kinds: consult each kind's schema. `style.colors` and numeric label formatting apply to components consuming those standard props; maps and specialized cards have their own presentation controls and semantic color behavior.

`numberFormat` supports decimal, currency, percent (fraction input), percentPoints (e.g. 42 becomes 42%), locale, decimals and compact notation. Currency requires a three-letter currency code. DataFrame field formats remain useful for mixed-unit charts. `annotations` are labeled explanatory callouts below the chart, not geometric point annotations; point/threshold guides use supported kind-specific presentation fields. `source` supplies a visible source note.

Bar and heatmap requests can specify `selection: { field, action: 'filter' | 'inspect' }`. The browser component emits the selected field/value through the host's `onSelect`; the host applies authorized filters or evidence navigation. No user-supplied callback code is executed. Other kinds retain their native host APIs.

## HTTP and SDK

```ts
import { createVisualizationHandler } from '@aibyters/agent';
export const handle = createVisualizationHandler({
  adapter: yourRenderer,
  authorize: request => verifySession(request),
  maxConcurrentRenders: 2,
});
```

| Route | Purpose |
|---|---|
| GET /visualizations/catalog?compact=true | Small catalog without full input schema |
| GET /visualizations/catalog?kind=volcano | Selected capability and filtered request schema |
| POST /visualizations/recommend | Intent-based suggestions: trend, compare, distribution, flow, geography, relationship, summary |
| POST /visualizations/validate | Validated normalized request, selected component, warnings |
| POST /visualizations/patch | `{request, patch}`; immutable top-level patch with shallow style merge |
| POST /visualizations/render | Request including format; binary artifact |
| GET /visualizations/stories/schema | Versioned story schema including visualization requests |
| POST /visualizations/stories/validate | Validate all scenes and return warnings |
| POST /visualizations/stories/patch | `{story, sceneId, patch}`; immutable validated scene revision |
| POST /visualizations/stories/export | Story including office format; composed document |

`format` is part of the canonical request schema: svg, png, docx, pdf, xlsx, pptx. The SDK accepts an authenticated `fetch` override. A host supplies authentication, tenant authorization and persistence. Theme client/workspace IDs are selectors, not authorization credentials.

After building, `node packages/agent/examples/server.mjs` starts a loopback Node endpoint. Discovery and validation work immediately; configure `VISUALIZATION_ADAPTER` to an ESM module exporting your host renderer to enable exports. The browser adapter requires a DOM and cannot run directly in Node. A server may use a managed browser pool or trusted rendering service; without the appropriate adapter rendering returns 501.

## Browser capture

```tsx
import '@aibyters/theme/styles.css';
import { createBrowserAdapter, AgentVisualization } from '@aibyters/agent/browser';
import { validateVisualization } from '@aibyters/agent';
const request = validateVisualization(input);
const adapter = createBrowserAdapter();
const artifact = await adapter.document!(request, 'pptx');
// artifact: {bytes, mimeType, filename}
<AgentVisualization request={request} onSelect={(field, value, action) => { /* host action */ }} />
```

The browser preloads optional chart components, waits for fonts/images/stable geometry and graph readiness, detects whole-container overflow, and captures without mount animations. Capture has deadlines and one active export per adapter by default. Hosts must still inspect dense legends, internal scroll regions and semantic omissions: a viewport capture is not automatic pagination of every possible native chart. Remote map geometry/tiles need permitted network access and attribution. CSP/CORS/font policies remain those of the host.

SVG capture uses HTML foreignObject to preserve cards and HTML legends. Use PNG for Office portability; engine-native D3/ECharts SVG is available separately for geometry-only vector output. Office outputs contain chart images; editable titles/captions and Excel source cells are not editable native Office chart objects. PPTX requires the optional pptxgenjs peer; install document peers for the formats you use. The documents package describes source-data appendix controls.

## Visual stories

```tsx
import { createMarginStory, patchStory } from '@aibyters/agent';
import { StoryPlayer, createBrowserAdapter } from '@aibyters/agent/browser';
const story = createMarginStory('EMEA');
const revised = patchStory(story, 'the-response', { headline: 'An accountable recovery plan' });
<StoryPlayer story={revised} onSelect={(field, value) => { /* update shared scope */ }} />
const pdf = await createBrowserAdapter().story!(revised, 'pdf');
```

Story v1 has an ID, title, subtitle, theme, format and scenes. Each scene contains headline, narrative, one to four visualization requests, optional evidence and a named action owner/next step. `patchStory` validates immutable scene changes. `filterStory` can filter a shared field across views; use it on the original dataset, and recompute aggregate summaries in your host rather than retaining stale headline values. The example `createMarginStory(region)` recomputes every aggregate and bridge from the same regional inputs.

The playground `#/ai/story` demonstrates region selection (including clicking a bar), four scene transitions, evidence disclosure, brand switching, JSON inspection and DOCX/PDF/PPTX/XLSX export through the public handler. Motion respects reduced-motion preferences. Story export preserves narrative and chart evidence in static compositions. This first player does not implement narrated video, a camera-timeline editor or native editable Office plots.

## Resource budgets and correctness

- 10,000 rows, 100 declared fields, 200,000 actual row cells per request.
- Heatmap: 2,500 category-product cells through the agent contract.
- Edge-based agent graphs: 200 nodes / 500 edges.
- Export: 16 million physical pixels; configurable pixelRatio 1–3, default 2.
- Story: at most 12 scenes, 4 charts per scene, 30,000 total rows, 32 million aggregate pixels, 64 MiB retained image bytes.
- HTTP body: default 2 MiB. Concurrent renders: default 2, rejected with 429 when busy.
- Catalog maxRows is readability guidance, reported as a warning without silent truncation. Structural/render budgets are hard errors.

Native charts also enforce their own structural budgets. Measure planning, painting, interaction and export separately. `scripts/benchmark-native-layout.mjs` provides a repeatable graph-layout preparation benchmark. Tests cover schema/catalog alignment, option forwarding, sparse heatmap growth, export concurrency, story bridge reconciliation and actual document container contents.

Optional ECharts/GL, deck.gl, D3 and ELK adapters remain typed host APIs. The agent contract exposes native chart kinds; arbitrary engine option trees and executable draw callbacks are not accepted. Hosts can implement additional trusted adapters without placing GPU dependencies in the core request schema.
