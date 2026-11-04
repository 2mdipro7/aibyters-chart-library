import { describe, expect, it } from "vitest";
import { parseChartSpec, type ChartSpec, type DataFrame } from "@aibyters/spec";
import { planChart } from "../plan";

function frame(rows: DataFrame["rows"]): DataFrame {
  return { fields: Object.keys(rows[0] ?? {}).map((key) => ({ key, label: key, type: typeof rows[0][key] === "number" ? "number" : "string" })), rows };
}

describe("agent governance visual plans", () => {
  it("maps repeated node names into indexed edges without losing weights", () => {
    const spec = parseChartSpec({ kind: "policy_gate_sankey", title: "Policy gates", encodings: { source: "from", target: "to", value: "count" } });
    const plan = planChart(spec, frame([{ from: "Review", to: "Allow", count: 80 }, { from: "Review", to: "Block", count: 20 }]));
    expect(plan.component).toBe("PolicyGateSankey");
    expect(plan.props.nodes).toEqual([{ name: "Review" }, { name: "Allow" }, { name: "Block" }]);
    expect(plan.props.links).toEqual([{ source: 0, target: 1, value: 80 }, { source: 0, target: 2, value: 20 }]);
    expect(plan.warnings).toEqual([]);
  });

  it.each(["sankey", "policy_gate_sankey", "policy_diagram", "enforcement_flow"] as const)("%s rejects cycles with a readable fallback", (kind) => {
    const spec = { kind, title: "Cyclic", encodings: { source: "from", target: "to", value: "count" } } as ChartSpec;
    const plan = planChart(spec, frame([{ from: "A", to: "B", count: 10 }, { from: "B", to: "A", count: 10 }]));
    expect(plan.component).toBe("DataTable");
    expect(plan.warnings.join()).toMatch(/cycle/);
  });

  it("does not hand nonpositive weights to Recharts Sankey", () => {
    const spec = parseChartSpec({ kind: "sankey", title: "Flow", encodings: { source: "from", target: "to", value: "count" } });
    const plan = planChart(spec, frame([{ from: "A", to: "B", count: -2 }]));
    expect(plan.component).toBe("DataTable");
    expect(plan.warnings.join()).toMatch(/positive/);
  });

  it("rejects rolled-over dates and keeps renewal dates stable", () => {
    const spec = parseChartSpec({ kind: "renewals_calendar", title: "Renewals", encodings: { date: "when", name: "client" }, presentation: { month: "2028-02" } });
    const plan = planChart(spec, frame([{ when: "2028-02-29", client: "Valid leap day" }, { when: "2027-02-29", client: "Invalid date" }]));
    expect(plan.props.events).toEqual([{ date: "2028-02-29", name: "Valid leap day" }]);
    expect(plan.props.month).toBe("2028-02");
    expect(plan.warnings.join()).toMatch(/Invalid renewal dates/);
  });

  it("validates the selected month before rendering", () => {
    expect(() => parseChartSpec({ kind: "renewals_calendar", title: "Renewals", encodings: { date: "date", name: "name" }, presentation: { month: "2026-13" } })).toThrow();
  });

  it("keeps signed ROI changes instead of cumulating them twice", () => {
    const plan = planChart({ kind: "roi_waterfall", title: "ROI", encodings: { x: "step", y: "amount" } }, frame([{ step: "Investment", amount: -250 }, { step: "Savings", amount: 900 }]));
    expect(plan.component).toBe("RoiWaterfall");
    expect(plan.props.data).toEqual([{ name: "Investment", value: -250 }, { name: "Savings", value: 900 }]);
  });

  it("checks targets and reports missing heatmap fields", () => {
    const scorecard = planChart({ kind: "governance_scorecard", title: "Governance", encodings: { name: "name", value: "value", target: "target" } }, frame([{ name: "Coverage", value: 10, target: 0 }]));
    expect(scorecard.component).toBe("DataTable");
    expect(scorecard.warnings.join()).toMatch(/greater than zero/);
    const heatmap = planChart({ kind: "heatmap", title: "Risk", encodings: { x: "team", y: "policy", value: "count" } }, frame([{ team: "Ops", count: 10 }]));
    expect(heatmap.component).toBe("DataTable");
    expect(heatmap.warnings.join()).toMatch(/policy/);
  });
});
