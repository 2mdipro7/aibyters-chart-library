/** Fetch SDK. Supply an authenticated fetch implementation; no provider or model dependency. */
export function createVisualizationClient(options: {
    baseUrl: string;
    fetch?: typeof fetch;
}) {
    const send = async (path: string, input?: unknown) => { const response = await (options.fetch ?? fetch)(`${options.baseUrl.replace(/\/$/, "")}${path}`, input === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }); if (!response.ok) {
        const body = await response.json().catch(() => ({ error: response.statusText }));
        throw Error(`${response.status}: ${body.error ?? response.statusText}${body.issues ? ` ${JSON.stringify(body.issues)}` : ""}`);
    } return response; };
    return { catalog: async (kind?: string) => (await send(`/catalog?compact=${kind ? "false" : "true"}${kind ? `&kind=${encodeURIComponent(kind)}` : ""}`)).json(), validate: async (input: unknown) => (await send("/validate", input)).json(), render: async (input: unknown) => (await send("/render", input)).blob(), patch: async (request: unknown, patch: unknown) => (await send("/patch", { request, patch })).json(), recommend: async (intent: string) => (await send("/recommend", { intent })).json(), validateStory: async (input: unknown) => (await send("/stories/validate", input)).json(), patchStory: async (story: unknown, sceneId: string, patch: unknown) => (await send("/stories/patch", { story, sceneId, patch })).json(), exportStory: async (input: unknown) => (await send("/stories/export", input)).blob() };
}
