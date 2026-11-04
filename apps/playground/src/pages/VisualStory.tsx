import { useMemo, useState } from "react";
import { createVisualizationHandler, patchStory, createMarginStory, type OfficeFormat } from "@aibyters/agent";
import { createBrowserAdapter, StoryPlayer } from "@aibyters/agent/browser";
import './VisualStory.css';
export default function VisualStoryPage() {
    const [region, setRegion] = useState('All regions'), [tone, setTone] = useState('pn'), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
    const story = useMemo(() => { const s = createMarginStory(region); return { ...s, theme: tone, scenes: s.scenes.map(scene => ({ ...scene, visualizations: scene.visualizations.map(v => ({ ...v, theme: tone })) })) }; }, [region, tone]);
    const handler = useMemo(() => createVisualizationHandler({ adapter: createBrowserAdapter() }), []);
    async function exportStory(format: OfficeFormat) { setBusy(true); setStatus(`Composing ${format.toUpperCase()}…`); try {
        const response = await handler(new Request('https://local/visualizations/stories/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...story, format }) }));
        if (!response.ok)
            throw Error((await response.json()).error);
        const url = URL.createObjectURL(await response.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = `Asterion_Margin_Recovery.${format}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(`${format.toUpperCase()} ready — ${region}`);
    }
    catch (e) {
        setStatus(e instanceof Error ? e.message : 'Export failed');
    }
    finally {
        setBusy(false);
    } }
    return <div className="story-stage"><header className="story-mast"><div><span className="story-eyebrow">PNOS / OPERATING INTELLIGENCE</span><h1>The margin<br /><em>recovery brief.</em></h1><p>Asterion Energy · Q3 2026</p></div><div className="story-seal">AE<span>OPERATING<br />REVIEW</span></div></header>
 <div className="story-toolbar"><label>Operating region<select value={region} onChange={e => setRegion(e.target.value)}>{['All regions', 'Americas', 'EMEA', 'APAC'].map(x => <option key={x}>{x}</option>)}</select></label><label>Appearance<select value={tone} onChange={e => setTone(e.target.value)}><option value="pn">PN editorial</option><option value="dark">Dark briefing</option></select></label><div className="story-export">{(['docx', 'pdf', 'pptx', 'xlsx'] as const).map(f => <button key={f} disabled={busy} onClick={() => exportStory(f)}>{f.toUpperCase()}</button>)}</div></div>
 <p role="status" className="story-status">{status || 'Choose a region. Follow the signal, the drivers, and the operating response.'}</p>
 <StoryPlayer story={story} onSelect={(field, value) => { if (field === "region" && typeof value === "string")
        setRegion(value); }}/><details className="story-contract"><summary>Agent request & customization</summary><p>This JSON is validated and exported through the public handler. Edit a scene using patchStory, or update a chart with patchVisualization.</p><pre>{JSON.stringify(story, null, 2)}</pre><button onClick={() => { const updated = patchStory(story, 'the-response', { headline: 'An accountable recovery plan' }); setStatus(`Validated scene revision: ${updated.scenes[3].headline}`); }}>Test a scene revision</button></details>
 </div>;
}
