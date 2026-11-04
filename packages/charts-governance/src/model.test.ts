import { describe, expect, it } from "vitest";
import { isCalendarDate, rankGraph } from "./model";

describe("governance layout model", () => {
  it("places every DAG edge forward, including joins and disconnected components", () => {
    const edges = [{ source: "A", target: "B" }, { source: "A", target: "C" }, { source: "B", target: "D" }, { source: "C", target: "D" }, { source: "X", target: "Y" }];
    const ranks = rankGraph(edges)!;
    expect([...ranks.keys()].sort()).toEqual(["A", "B", "C", "D", "X", "Y"]);
    for (const e of edges) expect(ranks.get(e.target)).toBeGreaterThan(ranks.get(e.source)!);
  });
  it("rejects a self-loop and a cycle with an acyclic prefix", () => {
    expect(rankGraph([{ source: "A", target: "A" }])).toBeNull();
    expect(rankGraph([{ source: "A", target: "B" }, { source: "B", target: "C" }, { source: "C", target: "B" }])).toBeNull();
  });
  it("validates dates without rollover or timezone conversion", () => {
    expect(isCalendarDate("2028-02-29")).toBe(true);
    for (const date of ["2027-02-29", "2026-04-31", "2026-13-01", "2026-11-03T00:00:00Z", "invalid"]) expect(isCalendarDate(date)).toBe(false);
  });
});
