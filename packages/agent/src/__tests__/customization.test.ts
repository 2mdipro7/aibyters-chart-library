import { describe, it, expect } from 'vitest';
import { validateVisualization, prepareVisualization, patchVisualization, getAgentManifest, createVisualizationHandler, visualizationProps, validateStory, patchStory } from '../index';
import { createMarginStory } from '../examples/margin-story';
const example = { spec: { kind: 'bar', title: 'Revenue', encodings: { y: 'name', x: 'value' } }, frame: { fields: [{ key: 'name', label: 'Name', type: 'string' }, { key: 'value', label: 'Value', type: 'number' }], rows: [{ name: 'A', value: 42 }] } };
const post = (path: string, input: unknown) => new Request(`https://host/visualizations/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
describe('agent customization and budgets', () => {
    it('publishes all formats and rejects unsupported top-level controls', () => { expect(JSON.stringify(getAgentManifest().inputSchema)).toContain('pptx'); expect(() => validateVisualization({ ...example, colors: ['#fff'] })).toThrow(); expect(() => validateVisualization({ ...example, style: { madeUp: true } })).toThrow(); });
    it('preserves validated styles through planning and formats percent points', () => { const v = prepareVisualization({ ...example, style: { legend: false, colors: ['#007f82'] }, numberFormat: { style: 'percentPoints', decimals: 1 } }); expect(v.plan.props.legend).toBe(false); expect(v.plan.props.colors).toEqual(['#007f82']); expect((visualizationProps(v.request).valueFormatter as Function)(42)).toBe('42.0%'); });
    it('patches immutably and warns on dense charts without dropping data', () => { const a = validateVisualization(example), b = patchVisualization(a, { style: { legend: false } }); expect(a.style).toBeUndefined(); expect(b.style?.legend).toBe(false); const p = prepareVisualization({ ...example, frame: { ...example.frame, rows: Array.from({ length: 100 }, (_, i) => ({ name: String(i), value: i })) } }); expect(p.plan.warnings.join(' ')).toContain('density'); expect(p.request.frame.rows).toHaveLength(100); });
    it('bounds heatmap cells and raster pixels independently of row count', () => { expect(() => validateVisualization({ ...example, width: 4096, height: 4096 })).toThrow('pixels'); expect(() => validateVisualization({ spec: { kind: 'heatmap', title: 'Sparse', encodings: { x: 'x', y: 'y', value: 'v' } }, frame: { fields: [{ key: 'x', label: 'X', type: 'string' }, { key: 'y', label: 'Y', type: 'string' }, { key: 'v', label: 'Value', type: 'number' }], rows: Array.from({ length: 51 }, (_, i) => ({ x: String(i), y: String(i), v: i })) } })).toThrow('2500'); });
    it('limits concurrent rendering and releases capacity on failure', async () => { let release!: () => void; const handler = createVisualizationHandler({ maxConcurrentRenders: 1, adapter: { render: async () => { await new Promise<void>(r => { release = r; }); throw Error('capture failed'); } } }); const first = handler(post('render', example)); while (!release)
        await new Promise(r => setTimeout(r, 1)); expect((await handler(post('render', example))).status).toBe(429); release(); expect((await first).status).toBe(422); });
});
describe('story API', () => {
    it('reconciles regional and group bridges and supports immutable revision', () => { for (const region of ['All regions', 'Americas', 'EMEA', 'APAC']) {
        const s = createMarginStory(region);
        expect(validateStory(s).scenes).toHaveLength(4);
        const rows = s.scenes[1].visualizations[0].frame.rows;
        const sum = rows.slice(0, -1).reduce((n, r) => n + Number(r.value), 0);
        expect(sum).toBeCloseTo(Number(rows[rows.length - 1].value), 8);
        const patch = patchStory(s, 'the-signal', { headline: 'Revised' });
        expect(patch.scenes[0].headline).toBe('Revised');
        expect(s.scenes[0].headline).not.toBe('Revised');
    } });
    it('validates and exports through the public HTTP handler', async () => { let scenes = 0; const handler = createVisualizationHandler({ adapter: { render: async () => { throw Error('unexpected'); }, story: async (s, f) => { scenes = s.scenes.length; return { bytes: new Uint8Array([80, 75]), mimeType: 'application/octet-stream', filename: `story.${f}` }; } } }); expect((await handler(post('stories/validate', createMarginStory()))).status).toBe(200); const response = await handler(post('stories/export', { ...createMarginStory(), format: 'pptx' })); expect(response.status).toBe(200); expect(scenes).toBe(4); expect(response.headers.get('content-disposition')).toContain('.pptx'); });
});
