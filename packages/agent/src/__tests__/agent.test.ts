import { describe, expect, it } from "vitest";
import { createVisualizationHandler, getAgentManifest, prepareVisualization } from "../index";

const example = {
  spec: { kind: "bar", title: "Revenue", encodings: { y: "name", x: "value" } },
  frame: { fields: [{ key: "name", label: "Name", type: "string" }, { key: "value", label: "Revenue", type: "number" }], rows: [{ name: "A", value: 10 }] },
};
const post = (path: string, input: unknown) => new Request(`https://host/visualizations/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });

describe("agent API", () => {
  it("exports a model-readable schema and plans a validated chart", () => {
    expect(getAgentManifest().inputSchema?.type).toBe("object");
    expect(prepareVisualization(example).plan.component).toBe("BarChart");
    expect(prepareVisualization({ ...example, fontSize: 20 }).request.fontSize).toBe(20);
    expect(() => prepareVisualization({ ...example, fontSize: 1000 })).toThrow();
    expect(() => prepareVisualization({ ...example, spec: { ...example.spec, encodings: { y: "missing", x: "value" } } })).toThrow("unknown field");
  });
  it("validates numeric roles and duplicate field declarations", () => {
    expect(() => prepareVisualization({ ...example, spec: { ...example.spec, encodings: { y: "name", x: "name" } } })).toThrow("numeric");
    expect(() => prepareVisualization({ ...example, frame: { ...example.frame, fields: [...example.frame.fields, example.frame.fields[0]] } })).toThrow("unique");
    expect(() => prepareVisualization({ ...example, frame: { ...example.frame, rows: [{ name: "A", value: "ten" }] } })).toThrow("nonnumeric");
  });
  it("serves discovery and validation with no rendering runtime", async () => {
    const handler = createVisualizationHandler();
    expect((await handler(new Request("https://host/visualizations/catalog"))).status).toBe(200);
    const response = await handler(post("validate", example));
    expect(await response.json()).toMatchObject({ valid: true, component: "BarChart" });
    expect((await handler(post("render", example))).status).toBe(501);
  });
  it("returns real adapter bytes and invokes host authorization", async () => {
    const handler = createVisualizationHandler({ adapter: { render: async () => ({ bytes: new TextEncoder().encode("<svg/>"), mimeType: "image/svg+xml", filename: "chart.svg" }) } });
    const response = await handler(post("render", example));
    expect(await response.text()).toBe("<svg/>");
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    const denied = createVisualizationHandler({ authorize: () => false });
    expect((await denied(post("render", example))).status).toBe(401);
  });
  it("rejects oversized bodies, malformed JSON and unsupported methods", async () => {
    expect((await createVisualizationHandler({ maxBodyBytes: 2 })(post("validate", example))).status).toBe(413);
    const handler = createVisualizationHandler();
    expect((await handler(new Request("https://host/visualizations/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" }))).status).toBe(400);
    expect((await handler(new Request("https://host/visualizations/render"))).status).toBe(405);
  });
});
