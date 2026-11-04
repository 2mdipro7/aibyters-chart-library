import { describe, expect, it } from "vitest";
import { mountD3 } from "../d3";

describe("D3 custom visual lifecycle", () => {
  it("updates without duplicate marks, serializes SVG, and cleans up", async () => {
    const host = document.createElement("div");
    let cleanups = 0;
    const chart = await mountD3(host, [1, 2], (svg, values) => {
      svg.selectAll("circle").data(values).join("circle").attr("cx", (n) => n * 10).attr("cy", 20).attr("r", 4);
      return () => { cleanups++; };
    }, { width: 320, height: 200, title: "Custom visual" });
    expect(host.querySelectorAll("circle")).toHaveLength(2);
    chart.update([3]);
    expect(host.querySelectorAll("circle")).toHaveLength(1);
    expect(chart.exportSvg()).toContain("Custom visual");
    chart.dispose();
    chart.dispose();
    expect(host.children).toHaveLength(0);
    expect(cleanups).toBe(2);
    expect(() => chart.update([4])).toThrow("disposed");
  });
});
