import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountECharts } from "../echarts";

const mocks = vi.hoisted(() => ({
  chart: { setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn(), getDataURL: vi.fn(() => "data:image/svg+xml;base64,abc") },
  existing: vi.fn(),
}));
vi.mock("echarts", () => ({ init: () => mocks.chart, getInstanceByDom: mocks.existing }));

describe("ECharts lifecycle", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.existing.mockReturnValue(undefined); });
  it("replaces options, validates export renderer, and disposes once", async () => {
    const chart = await mountECharts(document.createElement("div"), { series: [] }, { width: 400, height: 240 });
    chart.update({ series: [{ type: "bar", data: [1, 2] }] });
    expect(mocks.chart.setOption).toHaveBeenLastCalledWith({ series: [{ type: "bar", data: [1, 2] }] }, { notMerge: true });
    expect(chart.exportImage()).toContain("svg");
    expect(() => chart.exportImage("png")).toThrow("Rasterize");
    chart.resize(500, 300);
    expect(mocks.chart.resize).toHaveBeenCalledWith({ width: 500, height: 300 });
    chart.dispose(); chart.dispose();
    expect(mocks.chart.dispose).toHaveBeenCalledTimes(1);
    expect(() => chart.update({})).toThrow("disposed");
  });
  it("does not take ownership of an existing chart", async () => {
    mocks.existing.mockReturnValue({});
    await expect(mountECharts(document.createElement("div"), {}, { width: 400, height: 240 })).rejects.toThrow("already contains");
    expect(mocks.chart.dispose).not.toHaveBeenCalled();
  });
  it("disposes partial initialization if native rendering fails", async () => {
    mocks.chart.setOption.mockImplementationOnce(() => { throw new Error("invalid series"); });
    await expect(mountECharts(document.createElement("div"), {}, { width: 400, height: 240 })).rejects.toThrow("invalid series");
    expect(mocks.chart.dispose).toHaveBeenCalledOnce();
  });
});
