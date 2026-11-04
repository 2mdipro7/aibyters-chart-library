import { z } from "zod";
import { ChartSpecSchema, DataFrameSchema, type ChartSpec, type DataFrame } from "@aibyters/spec";
import { CATALOG, catalogVersion, planChart, CHART_EXAMPLES } from "@aibyters/renderer/planner";
const Color = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Use a hexadecimal color");
export const VisualizationStyleSchema = z.object({
    colors: z.array(Color).min(1).max(24).optional(),
    legend: z.union([z.boolean(), z.object({ position: z.enum(["top", "bottom", "left", "right", "none"]).optional(), interactive: z.boolean().optional(), maxRows: z.number().int().min(1).max(6).optional(), align: z.enum(["start", "center", "end"]).optional() }).strict()]).optional(),
    dataLabels: z.union([z.boolean(), z.object({ mode: z.enum(["auto", "always", "never"]).optional(), fontSize: z.number().min(8).max(48).optional(), minMarkSize: z.number().min(0).max(100).optional() }).strict()]).optional(),
    variant: z.enum(["card", "plain"]).optional(), hideTitle: z.boolean().optional(), ariaLabel: z.string().max(1000).optional(),
}).strict();
export const NumberFormatSchema = z.object({
    style: z.enum(["decimal", "currency", "percent", "percentPoints"]).default("decimal"), currency: z.string().regex(/^[A-Z]{3}$/).optional(),
    locale: z.string().max(40).default("en-US"), decimals: z.number().int().min(0).max(8).default(1), compact: z.boolean().default(false),
}).strict();
export const ExportFormatSchema = z.enum(["svg", "png", "docx", "pdf", "xlsx", "pptx"]);
export const VisualizationRequestSchema = z.object({
    spec: ChartSpecSchema, frame: DataFrameSchema,
    width: z.number().int().min(200).max(4096).default(1000), height: z.number().int().min(150).max(4096).default(600),
    fontSize: z.number().min(8).max(64).optional(), theme: z.string().min(1).max(128).default("pn"),
    workspace: z.string().max(128).optional(), client: z.string().max(128).optional(),
    format: ExportFormatSchema.default("svg"), pixelRatio: z.number().min(1).max(3).default(2),
    style: VisualizationStyleSchema.optional(), numberFormat: NumberFormatSchema.optional(),
    annotations: z.array(z.object({ label: z.string().min(1).max(100), text: z.string().min(1).max(600) }).strict()).max(6).optional(),
    source: z.string().max(1000).optional(),
    selection: z.object({ field: z.string().min(1), action: z.enum(["filter", "inspect"]) }).strict().optional(),
}).strict();
export type VisualizationRequest = z.infer<typeof VisualizationRequestSchema>;
const WireRequestSchema = VisualizationRequestSchema.extend({ frame: DataFrameSchema.extend({ rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))) }) });
export type AssetFormat = "svg" | "png";
export type OfficeFormat = "docx" | "pdf" | "xlsx" | "pptx";
export interface AgentArtifact {
    bytes: Uint8Array;
    mimeType: string;
    filename: string;
}
export interface AgentAdapter {
    render: (request: VisualizationRequest, format: AssetFormat) => Promise<AgentArtifact>;
    document?: (request: VisualizationRequest, format: OfficeFormat) => Promise<AgentArtifact>;
    story?: (story: import("./story").VisualStory, format: OfficeFormat) => Promise<AgentArtifact>;
}
export const RESOURCE_LIMITS = Object.freeze({ rows: 10000, fields: 100, cells: 200000, heatmapCells: 2500, graphNodes: 200, graphEdges: 500, pixels: 16000000 });
export function validateVisualization(input: unknown): VisualizationRequest {
    const v = VisualizationRequestSchema.parse(input);
    const { rows, fields } = v.frame;
    if (rows.length > RESOURCE_LIMITS.rows)
        throw Error("Use at most 10000 rows per visualization; aggregate larger datasets first.");
    if (fields.length > RESOURCE_LIMITS.fields || rows.reduce((n, r) => n + Object.keys(r).length, 0) > RESOURCE_LIMITS.cells)
        throw Error("Data exceeds the field/cell budget; select only relevant columns.");
    if (v.width * v.height * v.pixelRatio ** 2 > RESOURCE_LIMITS.pixels)
        throw Error("Export exceeds 16 million pixels; reduce dimensions or pixelRatio.");
    const map = new Map(fields.map(f => [f.key, f]));
    if (map.size !== fields.length)
        throw Error("DataFrame field keys must be unique.");
    const entry = CATALOG.find(e => e.kind === v.spec.kind);
    if (!entry)
        throw Error(`Unsupported agent chart kind: ${v.spec.kind}`);
    const enc = v.spec.encodings as Record<string, unknown>;
    for (const [role, def] of Object.entries(entry.encodings)) {
        const encoded = enc[role];
        if (encoded === undefined && def.optional)
            continue;
        for (const key of Array.isArray(encoded) ? encoded : [encoded]) {
            if (typeof key !== "string" || !map.has(key))
                throw Error(`Encoding '${role}' references unknown field '${String(key)}'.`);
            if (def.type === "measure" && map.get(key)?.type !== "number")
                throw Error(`Encoding '${role}' requires a numeric field: ${key}.`);
            if (def.type === "measure" && rows.some(r => r[key] != null && (typeof r[key] !== "number" || !Number.isFinite(r[key]))))
                throw Error(`Measure '${key}' contains nonnumeric values; send numbers or null.`);
        }
    }
    if (v.spec.kind === "heatmap") {
        const x = new Set(rows.map(r => String(r[String(enc.x)]))), y = new Set(rows.map(r => String(r[String(enc.y)])));
        if (x.size * y.size > RESOURCE_LIMITS.heatmapCells)
            throw Error("Heatmap exceeds 2500 cells; aggregate categories before rendering.");
    }
    if (["sankey", "policy_gate_sankey", "policy_diagram", "enforcement_flow", "network"].includes(v.spec.kind)) {
        const nodes = new Set(rows.flatMap(r => [String(r[String(enc.source)]), String(r[String(enc.target)])]));
        if (rows.length > RESOURCE_LIMITS.graphEdges || nodes.size > RESOURCE_LIMITS.graphNodes)
            throw Error("Graph exceeds 200 nodes / 500 edges; filter or aggregate first.");
    }
    if (v.selection) {
        if (!["bar", "heatmap"].includes(v.spec.kind))
            throw Error("Selection actions currently support bar and heatmap; use host controls for other kinds.");
        if (!map.has(v.selection.field))
            throw Error("Selection field is not in the DataFrame.");
    }
    if (v.numberFormat) {
        if (v.numberFormat.style === "currency" && !v.numberFormat.currency)
            throw Error("Currency formatting requires a three-letter currency code.");
        new Intl.NumberFormat(v.numberFormat.locale, { style: v.numberFormat.style === "percentPoints" ? "decimal" : v.numberFormat.style, currency: v.numberFormat.currency });
    }
    return v;
}
export function visualizationProps(v: VisualizationRequest): Record<string, unknown> {
    const props: Record<string, unknown> = { ...v.style, fontSize: v.fontSize };
    if (["bubble_map", "connection_map"].includes(v.spec.kind) && v.style?.colors?.length) props.color = v.style.colors[0];
    if (v.numberFormat) {
        const f = v.numberFormat;
        const formatter = new Intl.NumberFormat(f.locale, { style: f.style === "percentPoints" ? "decimal" : f.style, currency: f.currency, notation: f.compact ? "compact" : "standard", minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals });
        props.valueFormatter = (n: number) => formatter.format(n) + (f.style === "percentPoints" ? "%" : "");
    }
    return props;
}
export function prepareVisualization(input: unknown) {
    const request = validateVisualization(input), plan = planChart(request.spec as ChartSpec, request.frame as DataFrame);
    const entry = CATALOG.find(e => e.kind === request.spec.kind)!;
    if (entry.maxRows && request.frame.rows.length > entry.maxRows)
        plan.warnings.push(`Display density: ${request.frame.rows.length} rows exceeds recommended ${entry.maxRows}; filter or aggregate. Data has not been dropped.`);
    if (entry.rows === "one" && request.frame.rows.length !== 1)
        throw Error("This visualization requires exactly one row.");
    return { request, plan: { ...plan, props: { ...plan.props, ...visualizationProps(request) } } };
}
export function getAgentManifest(options: {
    kind?: string;
    compact?: boolean;
} = {}) {
    const catalog = CATALOG.filter(e => !options.kind || e.kind === options.kind);
    const schema = WireRequestSchema;
    const inputSchema = options.compact ? undefined : z.toJSONSchema(schema);
    if (options.kind && inputSchema) {
        const spec = (inputSchema.properties as any)?.spec;
        if (spec?.oneOf)
            spec.oneOf = spec.oneOf.filter((x: any) => x.properties?.kind?.const === options.kind);
        if (spec?.anyOf)
            spec.anyOf = spec.anyOf.filter((x: any) => x.properties?.kind?.const === options.kind);
    }
    // Full schema is shared with runtime validation. Compact discovery avoids schema token overhead.
    return { version: catalogVersion, instructions: "Discover a kind, map fields, validate and inspect warnings, preview, then export. Unsupported options are errors. Use style for shared controls and spec.presentation for kind-specific controls.", catalog, ...(options.kind && CHART_EXAMPLES[options.kind] ? { example: CHART_EXAMPLES[options.kind] } : {}),
        ...(options.compact ? {} : { inputSchema }), limits: RESOURCE_LIMITS,
        tools: [{ name: "visualization_validate", method: "POST", path: "/validate" }, { name: "visualization_render", method: "POST", path: "/render" }, { name: "visualization_patch", method: "POST", path: "/patch" }, { name: "visualization_recommend", method: "POST", path: "/recommend" }, { name: "story_validate", method: "POST", path: "/stories/validate" }, { name: "story_export", method: "POST", path: "/stories/export" }, { name: "story_patch", method: "POST", path: "/stories/patch" }] };
}
export function patchVisualization(input: unknown, patch: unknown) {
    const original = validateVisualization(input);
    const changes = VisualizationRequestSchema.partial().strict().parse(patch);
    return validateVisualization({ ...original, ...changes, style: changes.style ? { ...original.style, ...changes.style } : original.style });
}
const RecommendSchema = z.object({ intent: z.enum(["trend", "compare", "distribution", "flow", "geography", "relationship", "summary"]), limit: z.number().int().min(1).max(10).default(3) }).strict();
export function recommendVisualizations(input: unknown) { const { intent, limit } = RecommendSchema.parse(input); const kinds: Record<string, string[]> = { trend: ["line", "forecast", "area"], compare: ["bar", "dumbbell", "ranked_bar"], distribution: ["violin", "histogram", "box_plot"], flow: ["sankey", "policy_diagram"], geography: ["bubble_map", "choropleth", "connection_map"], relationship: ["scatter", "heatmap", "network"], summary: ["metric", "governance_scorecard", "table"] }; return CATALOG.filter(e => kinds[intent].includes(e.kind)).slice(0, limit); }
export interface HandlerOptions {
    adapter?: AgentAdapter;
    basePath?: string;
    maxBodyBytes?: number;
    maxConcurrentRenders?: number;
    authorize?: (request: Request) => boolean | Promise<boolean>;
}
const json = (body: unknown, status = 200) => Response.json(body, { status });
export function createVisualizationHandler(options: HandlerOptions = {}) {
    const base = (options.basePath ?? "/visualizations").replace(/\/$/, "");
    let active = 0;
    return async (request: Request): Promise<Response> => {
        if (options.authorize && !await options.authorize(request))
            return json({ error: "Unauthorized" }, 401);
        const url = new URL(request.url);
        if (!url.pathname.startsWith(`${base}/`))
            return json({ error: "Not found" }, 404);
        const route = url.pathname.slice(base.length);
        if (request.method === "GET" && route === "/stories/schema") {
            const { VisualStorySchema } = await import("./story");
            const schema = z.toJSONSchema(VisualStorySchema);
            ((schema.properties as any).scenes.items.properties.visualizations).items = z.toJSONSchema(WireRequestSchema);
            return json(schema);
        }
        if (request.method === "GET" && route === "/catalog")
            return json(getAgentManifest({ kind: url.searchParams.get("kind") ?? undefined, compact: url.searchParams.get("compact") === "true" }));
        if (!["/validate", "/render", "/patch", "/recommend", "/stories/validate", "/stories/export", "/stories/patch"].includes(route))
            return json({ error: "Not found" }, 404);
        if (request.method !== "POST")
            return new Response(null, { status: 405, headers: { Allow: "POST" } });
        if (!request.headers.get("content-type")?.includes("application/json"))
            return json({ error: "Use application/json" }, 415);
        const reader = request.body?.getReader();
        if (!reader)
            return json({ error: "JSON body required" }, 400);
        let raw = "", size = 0, occupied = false;
        const decoder = new TextDecoder();
        try {
            for (;;) {
                const chunk = await reader.read();
                if (chunk.done)
                    break;
                size += chunk.value.byteLength;
                if (size > (options.maxBodyBytes ?? 2 * 1024 * 1024)) {
                    await reader.cancel();
                    return json({ error: "Request too large" }, 413);
                }
                raw += decoder.decode(chunk.value, { stream: true });
            }
            raw += decoder.decode();
            const input = JSON.parse(raw);
            if (route === "/stories/patch") {
                const { patchStory } = await import("./story");
                return json({ story: patchStory(input.story, input.sceneId, input.patch) });
            }
            if (route === "/recommend")
                return json({ recommendations: recommendVisualizations(input) });
            if (route === "/patch")
                return json({ request: patchVisualization(input.request, input.patch) });
            let validated: VisualizationRequest | undefined;
            let story: import("./story").VisualStory | undefined;
            let format: VisualizationRequest["format"];
            if (route.startsWith("/stories/")) {
                const api = await import("./story");
                story = api.validateStory(input);
                format = story.format;
                if (route === "/stories/validate")
                    return json({ valid: true, story, warnings: api.storyWarnings(story) });
                if (!options.adapter?.story)
                    return json({ error: "Configure a story document adapter on the host." }, 501);
            }
            else {
                const result = prepareVisualization(input);
                validated = result.request;
                format = validated.format;
                if (route === "/validate")
                    return json({ valid: true, component: result.plan.component, warnings: result.plan.warnings, request: validated });
                if (!options.adapter || (!["svg", "png"].includes(format) && !options.adapter.document))
                    return json({ error: `Configure a ${format} rendering adapter on the host.` }, 501);
            }
            if (request.signal.aborted)
                return json({ error: "Request cancelled" }, 408);
            if (active >= (options.maxConcurrentRenders ?? 2))
                return json({ error: "Renderer busy; retry after the current export finishes." }, 429);
            active++;
            occupied = true;
            const artifact = story ? await options.adapter!.story!(story, story.format) : format === "svg" || format === "png" ? await options.adapter!.render(validated!, format) : await options.adapter!.document!(validated!, format as OfficeFormat);
            return new Response(new Uint8Array(artifact.bytes), { headers: { "Content-Type": artifact.mimeType, "Content-Disposition": `attachment; filename="${artifact.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`, "Cache-Control": "no-store" } });
        }
        catch (error) {
            if (error instanceof z.ZodError)
                return json({ error: "Invalid visualization", issues: error.issues, repair: "Use the published schema; place supported style controls under style." }, 400);
            if (error instanceof SyntaxError)
                return json({ error: "Invalid JSON" }, 400);
            return json({ error: error instanceof Error ? error.message : "Visualization failed" }, 422);
        }
        finally {
            if (occupied)
                active--;
            reader.releaseLock();
        }
    };
}
export { VisualStorySchema, validateStory, filterStory, patchStory, storyWarnings } from "./story";
export type { VisualStory } from "./story";
export { createVisualizationClient } from "./client";
export { createMarginStory } from "./examples/margin-story";
