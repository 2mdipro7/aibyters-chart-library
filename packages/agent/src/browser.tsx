import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useEffect, useState } from "react";
import { SpecChart, ensureChartComponent } from "@aibyters/renderer";
import { ThemeProvider, defaultThemeRegistry, type ThemeRegistry } from "@aibyters/theme";
import { prepareVisualization, visualizationProps, type VisualizationRequest, type AgentAdapter, type AgentArtifact } from "./index";
import { validateStory, type VisualStory } from "./story";
export function AgentVisualization({ request, onSelect, plotHeight }: {
    request: VisualizationRequest;
    plotHeight?: number;
    onSelect?: (field: string, value: unknown, action: string) => void;
}) {
    const select = (datum: Record<string, unknown>) => { if (request.selection) {
        const enc = request.spec.encodings as Record<string, unknown>;
        const mapped = request.spec.kind === "heatmap" ? Object.keys(enc).find(k => enc[k] === request.selection!.field) : undefined;
        onSelect?.(request.selection.field, datum[mapped ?? request.selection.field], request.selection.action);
    } };
    return <div data-agent-visualization style={{ width: "100%", boxSizing: "border-box", padding: 20 }}>
    <SpecChart spec={request.spec} frame={request.frame} chartProps={{ ...visualizationProps(request), ...(request.selection ? { onBarClick: select, onCellClick: select } : {}), height: plotHeight ?? Math.max(160, request.height - 150 - (request.annotations?.length ?? 0) * 45), animate: false, isAnimationActive: false }}/>
    {request.annotations?.map(a => <div key={a.label} style={{ borderLeft: "3px solid var(--vi-color-accent-500,#007f82)", padding: "6px 12px", marginTop: 10, fontSize: 14 }}><strong>{a.label}</strong> — {a.text}</div>)}
    {request.source && <p style={{ fontSize: 12, color: "var(--vi-color-text-secondary)", marginBottom: 0 }}>Source: {request.source}</p>}
  </div>;
}
async function deadline<T>(work: Promise<T>, ms: number): Promise<T> { let timer: ReturnType<typeof setTimeout>; try {
    return await Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error("Chart readiness timed out; check assets and dimensions.")), ms); })]);
}
finally {
    clearTimeout(timer!);
} }
async function ready(container: HTMLElement) {
    const control = new AbortController();
    try {
        await deadline((async () => {
            await document.fonts?.ready;
            await Promise.all([...container.querySelectorAll("img")].map(img => img.decode().catch(() => { throw Error("A chart image failed to load; export cancelled."); })));
            let stable = 0, last = "";
            while (stable < 3 || container.querySelector('[data-chart-pending="true"],[data-render-state="settling"],[data-render-state="rendering"]') || (container.querySelector(".rsm-geographies") && !container.querySelector(".rsm-geography"))) {
                if (control.signal.aborted)
                    throw Error("Readiness cancelled");
                await new Promise<void>(r => requestAnimationFrame(() => r()));
                const state = `${container.scrollWidth}:${container.scrollHeight}:${container.querySelectorAll("svg *,canvas").length}`;
                stable = state === last ? stable + 1 : 0;
                last = state;
            }
            if (container.querySelector('[role="alert"]'))
                throw Error(container.querySelector('[role="alert"]')!.textContent ?? "Chart failed");
            if (container.querySelector('[data-chart-pending="true"]'))
                throw Error("Chart has not settled.");
        })(), 15000);
    }
    finally {
        control.abort();
    }
}
export function createBrowserAdapter(registry: ThemeRegistry = defaultThemeRegistry, options: {
    pdfFont?: Uint8Array;
    maxConcurrent?: number;
} = {}): AgentAdapter {
    let active = 0;
    const render: AgentAdapter["render"] = async (input, format) => {
        if (typeof document === "undefined")
            throw Error("Browser adapter requires a DOM. On servers inject a headless-browser adapter.");
        if (active >= (options.maxConcurrent ?? 1))
            throw Error("Export in progress; wait before starting another capture.");
        active++;
        let container: HTMLDivElement | undefined;
        let root: ReturnType<typeof createRoot> | undefined;
        let capturing: Promise<string> | undefined;
        try {
            const { request, plan } = prepareVisualization(input);
            registry.resolve(request.theme, { clientId: request.client, workspaceId: request.workspace });
            await deadline(ensureChartComponent(plan.component), 15000);
            container = document.createElement("div");
            container.style.cssText = `position:fixed;left:-20000px;top:0;width:${request.width}px;height:${request.height}px;background:white;`;
            document.body.appendChild(container);
            root = createRoot(container);
            let plotHeight = Math.max(160, request.height - 150 - (request.annotations?.length ?? 0) * 45);
            const draw = () => flushSync(() => root!.render(<ThemeProvider themeId={request.theme} registry={registry} scope={{ clientId: request.client, workspaceId: request.workspace }} style={{ width: request.width, minHeight: request.height }}><AgentVisualization request={request} plotHeight={plotHeight}/></ThemeProvider>));
            draw();
            await ready(container);
            for (let attempt = 0; attempt < 2 && container.scrollHeight > container.clientHeight + 4 && plotHeight > 160; attempt++) {
                plotHeight = Math.max(160, plotHeight - (container.scrollHeight - container.clientHeight) - 12);
                draw();
                await ready(container);
            }
            if (container.scrollHeight > container.clientHeight + 4 || container.scrollWidth > container.clientWidth + 4)
                throw Error(`Chart content exceeds export dimensions (${container.scrollWidth}×${container.scrollHeight} in ${request.width}×${request.height}); increase height or reduce density.`);
            const { toPng, toSvg } = await import("html-to-image");
            capturing = (format === "png" ? toPng : toSvg)(container, { width: request.width, height: request.height, pixelRatio: request.pixelRatio, skipFonts: true, filter: node => !(node instanceof HTMLElement && (node.classList.contains("vi-export-button") || node.getAttribute("data-export-exclude") === "true")), style: { position: "static", left: "auto", top: "auto", margin: "0" } });
            const url = await deadline(capturing, 20000);
            capturing = undefined;
            const response = await fetch(url);
            return { bytes: new Uint8Array(await response.arrayBuffer()), mimeType: format === "png" ? "image/png" : "image/svg+xml", filename: `chart.${format}` };
        }
        finally {
            const cleanup = () => { root?.unmount(); container?.remove(); active--; };
            if (capturing)
                capturing.then(cleanup, cleanup);
            else
                cleanup();
        }
    };
    return { render,
        async document(request, format): Promise<AgentArtifact> { const { exportChartDocument } = await import("@aibyters/documents"); const asset = await render(request, "png"); return exportChartDocument({ format, pdfFont: options.pdfFont, title: request.spec.title, charts: [{ title: request.spec.title, png: asset.bytes, frame: request.frame, width: request.width, height: request.height, source: request.source }] }); },
        async story(input, format): Promise<AgentArtifact> { const story = validateStory(input); const { exportChartDocument } = await import("@aibyters/documents"); const charts = []; let retainedBytes = 0; for (const scene of story.scenes)
            for (const v of scene.visualizations) {
                const asset = await render(v, "png");
                retainedBytes += asset.bytes.byteLength;
                if (retainedBytes > 64 * 1024 * 1024)
                    throw Error("Story images exceed 64 MiB; reduce resolution or split the export.");
                charts.push({ title: scene.headline, png: asset.bytes, width: v.width, height: v.height, frame: v.frame, caption: scene.narrative, insight: scene.action ? `${scene.action.owner}: ${scene.action.nextStep}` : scene.evidence, source: v.source, section: scene.id });
            } return exportChartDocument({ format, pdfFont: options.pdfFont, title: story.title, subtitle: story.subtitle, charts }); }
    };
}
/** Embeddable scene player. Hosts retain ownership of filters and source navigation. */
export function StoryPlayer({ story, onSceneChange, onSelect }: {
    story: VisualStory;
    onSceneChange?: (id: string) => void;
    onSelect?: (field: string, value: unknown, action: string) => void;
}) {
    const [index, setIndex] = useState(0);
    const scene = story.scenes[Math.min(index, story.scenes.length - 1)];
    useEffect(() => { setIndex(0); }, [story.id]);
    return <section aria-label={story.title} className="aibyters-story"><style>{`.aibyters-story{font-family:Arial,sans-serif}.aibyters-story nav{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}.aibyters-story button{border:1px solid #93aaa8;background:transparent;color:inherit;padding:12px 18px;border-radius:30px;cursor:pointer}.aibyters-story button[aria-current=true]{background:#007f82;color:white}.aibyters-story article{animation:scene-in .45s ease-out}.aibyters-story h2{font-size:clamp(26px,4vw,48px);letter-spacing:-1.2px;margin:16px 0}.aibyters-story .evidence{padding:20px;border-left:3px solid #007f82;background:#edf5f3;color:#11283f;margin:20px 0}@keyframes scene-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.aibyters-story article{animation:none}}`}</style>
    <nav aria-label="Story scenes">{story.scenes.map((s, i) => <button key={s.id} aria-current={i === index} onClick={() => { setIndex(i); onSceneChange?.(s.id); }}>{String(i + 1).padStart(2, "0")} / {s.id.replace(/-/g, " ")}</button>)}</nav>
    <article key={scene.id}><h2>{scene.headline}</h2><p style={{ fontSize: 18, lineHeight: 1.6, maxWidth: 860 }}>{scene.narrative}</p>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,440px),1fr))", gap: 24 }}>{scene.visualizations.map((v, i) => <ThemeProvider key={i} themeId={v.theme} scope={{ clientId: v.client, workspaceId: v.workspace }} style={{ borderRadius: 16, overflow: "hidden" }}><AgentVisualization request={v} onSelect={onSelect}/></ThemeProvider>)}</div>
    {scene.evidence && <details className="evidence"><summary>Review the evidence</summary><p>{scene.evidence}</p></details>}
    {scene.action && <aside className="evidence"><strong>{scene.action.owner}</strong><p>{scene.action.nextStep}</p></aside>}</article>
  </section>;
}
