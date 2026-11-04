import { useState } from 'react';
import { CHART_EXAMPLES } from '@aibyters/renderer/planner';
import { prepareVisualization } from '@aibyters/agent';
import { createBrowserAdapter } from '@aibyters/agent/browser';
export default function AgentCoverage() {
    const [results, setResults] = useState<unknown[]>([]), [status, setStatus] = useState('Ready'), [busy, setBusy] = useState(false);
    async function run() { setBusy(true); const out: unknown[] = []; const adapter = createBrowserAdapter(); for (const [kind, example] of Object.entries(CHART_EXAMPLES)) {
        setStatus(`Rendering ${kind}`);
        try {
            const p = prepareVisualization({ ...example, width: 1100, height: 1000, fontSize: 18, pixelRatio: 1 });
            const t = performance.now();
            const image = await adapter.render(p.request, 'png');
            out.push({ kind, component: p.plan.component, bytes: image.bytes.length, ms: Math.round(performance.now() - t), passed: image.bytes.length > 2000 });
        }
        catch (e) {
            out.push({ kind, passed: false, error: e instanceof Error ? e.message : String(e) });
        }
        setResults([...out]);
    } setStatus('Complete'); setBusy(false); }
    return <section><h1>Agent render coverage</h1><p>Every published example is validated and captured with the public browser adapter. This checks actual renderability, not visual design quality.</p><button disabled={busy} onClick={run}>Run coverage</button><p role="status">{status}</p><pre id="coverage-results">{JSON.stringify(results, null, 2)}</pre></section>;
}
