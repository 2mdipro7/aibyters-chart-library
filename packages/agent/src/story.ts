import { z } from "zod";
import { prepareVisualization, type VisualizationRequest } from "./index";
const SceneSchema = z.object({ id: z.string().min(1).max(80), headline: z.string().min(1).max(160), narrative: z.string().max(2000), evidence: z.string().max(2000).optional(), action: z.object({ owner: z.string().max(100), nextStep: z.string().max(1000) }).strict().optional(), visualizations: z.array(z.unknown()).min(1).max(4) }).strict();
export const VisualStorySchema = z.object({ version: z.literal(1), id: z.string().min(1).max(80), title: z.string().min(1).max(200), subtitle: z.string().max(1000).optional(), theme: z.string().default("pn"), format: z.enum(["docx", "pdf", "xlsx", "pptx"]).default("pdf"), scenes: z.array(SceneSchema).min(1).max(12) }).strict();
type Parsed = z.infer<typeof VisualStorySchema>;
export type VisualStory = Omit<Parsed, "scenes"> & {
    scenes: (Omit<Parsed["scenes"][number], "visualizations"> & {
        visualizations: VisualizationRequest[];
    })[];
};
export function validateStory(input: unknown): VisualStory {
    const parsed = VisualStorySchema.parse(input);
    if (new Set(parsed.scenes.map(s => s.id)).size !== parsed.scenes.length)
        throw Error("Scene IDs must be unique.");
    const scenes = parsed.scenes.map(s => ({ ...s, visualizations: s.visualizations.map(v => prepareVisualization({ ...v as object, theme: (v as {
                theme?: string;
            })?.theme ?? parsed.theme }).request) }));
    if (scenes.flatMap(s => s.visualizations).reduce((n, v) => n + v.frame.rows.length, 0) > 30000)
        throw Error("Story exceeds 30000 total rows; aggregate before export.");
    if (scenes.flatMap(s => s.visualizations).reduce((n, v) => n + v.width * v.height * v.pixelRatio ** 2, 0) > 32000000)
        throw Error("Story exceeds 32 million total pixels; reduce export size or split the story.");
    return { ...parsed, scenes };
}
export function storyWarnings(story: VisualStory) { return story.scenes.flatMap(s => s.visualizations.flatMap(v => prepareVisualization(v).plan.warnings.map(w => `${s.id}: ${w}`))); }
/** Filters shared fields in all views; always apply to the original story to avoid cumulative loss. */
export function filterStory(input: unknown, field: string, value: string | number | boolean | null): VisualStory {
    const story = validateStory(input);
    return { ...story, scenes: story.scenes.map(s => ({ ...s, visualizations: s.visualizations.map(v => v.frame.fields.some(f => f.key === field) ? { ...v, frame: { ...v.frame, rows: v.frame.rows.filter(r => r[field] === value) } } : v) })) };
}
export function patchStory(input: unknown, sceneId: string, patch: unknown): VisualStory {
    const story = validateStory(input);
    if (!story.scenes.some(s => s.id === sceneId))
        throw Error("Unknown scene ID.");
    const changes = SceneSchema.omit({ id: true }).partial().strict().parse(patch);
    return validateStory({ ...story, scenes: story.scenes.map(s => s.id === sceneId ? { ...s, ...changes } : s) });
}
