import { describe, expect, it, vi } from "vitest";
import { createAnimatedFlow3D } from "../echarts";
import { ENGINE_CAPABILITIES, loadPeer, requireBrowser, validateSize } from "../capabilities";
import { layoutDiagram } from "../elk";

describe("engine contracts", () => {
  it("makes GPU export limitations discoverable before a document is rendered", () => {
    expect(ENGINE_CAPABILITIES["echarts-gl"].exports).toEqual(["png"]);
    expect(ENGINE_CAPABILITIES["deck.gl"].webgl).toBe(true);
    expect(ENGINE_CAPABILITIES.elk.browser).toBe(false);
    expect(() => requireBrowser("d3")).toThrow("requires a browser DOM");
  });
  it("rejects invalid render dimensions", () => {
    expect(() => validateSize(0, 400)).toThrow();
    expect(() => validateSize(400, Number.NaN)).toThrow();
    expect(() => validateSize(640, 480)).not.toThrow();
  });
  it("keeps dependency errors actionable", async () => {
    await expect(loadPeer("missing-package", vi.fn().mockRejectedValue(new Error("not found")))).rejects.toThrow("Install its peer package(s)");
  });
  it("builds real lines3D options and validates coordinates", () => {
    const option = createAnimatedFlow3D([{ coords: [[0, 1, 2], [3, 4, 5]] }]);
    expect(option).toMatchObject({ globe: { shading: "color" }, series: [{ type: "lines3D", coordinateSystem: "globe", polyline: true, effect: { show: true } }] });
    expect(() => createAnimatedFlow3D([{ coords: [[0, 0, Number.NaN], [1, 1, 1]] }])).toThrow("finite");
  });
  it("runs actual ELK orthogonal layout without changing caller data", async () => {
    const graph = { id: "root", children: [{ id: "request", width: 100, height: 50 }, { id: "gate", width: 100, height: 50 }], edges: [{ id: "e", sources: ["request"], targets: ["gate"] }] };
    const before = JSON.stringify(graph);
    const result = await layoutDiagram(graph);
    expect(JSON.stringify(graph)).toBe(before);
    expect(result.children?.[1].x).toBeGreaterThan(result.children?.[0].x ?? 0);
    expect(result.edges?.[0]).toHaveProperty("sections");
  });
});
