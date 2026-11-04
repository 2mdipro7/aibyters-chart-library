import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GovernanceScorecard, PolicyDiagram, RenewalsCalendar } from "./visuals";

describe("exportable governance visuals", () => {
  it("renders leap day renewals in the chosen month without a browser clock", () => {
    const markup = renderToStaticMarkup(<RenewalsCalendar title="Client renewals" month="2028-02" events={[{ name: "Workspace A", date: "2028-02-29" }, { name: "Other month", date: "2028-03-01" }]} />);
    expect(markup).toContain('dateTime="2028-02-29"');
    expect(markup).toContain("Workspace A");
    expect(markup).not.toContain("Other month");
    expect(markup).toContain("1 renewals");
  });

  it("exposes the full workflow text alongside static SVG geometry", () => {
    const markup = renderToStaticMarkup(<PolicyDiagram title="Enforcement" edges={[{ source: "A policy name long enough to be shortened", target: "Escalate", label: "Review required" }]} />);
    expect(markup).toContain('role="img"');
    expect(markup).toContain("A policy name long enough to be shortened");
    expect(markup).toContain("Review required");
    expect(markup).toContain("marker-end=");
    expect(markup).not.toContain("NaN");
  });

  it("preserves overachievement while clamping the visual meter", () => {
    const markup = renderToStaticMarkup(<GovernanceScorecard title="Governance" metrics={[{ name: "Coverage", value: 120, target: 100 }]} />);
    expect(markup).toContain('aria-valuenow="100"');
    expect(markup).toContain('aria-valuetext="120 of 100"');
    expect(markup).toContain("Target met");
  });
});

it('honors explicit font size on governance SVG labels and HTML text',()=>{
 const policy=renderToStaticMarkup(<PolicyDiagram title="Flow" fontSize={20} edges={[{source:'A',target:'B',label:'Gate'}]}/>);
 expect(policy.match(/font-size="20"/g)?.length).toBe(3);
 const score=renderToStaticMarkup(<GovernanceScorecard title="Score" fontSize={20} metrics={[{name:'Coverage',value:10,target:20}]}/>);
 expect(score).toContain('font-size:20px');
});
it('bounds policy graph size before producing paths',()=>{
 const markup=renderToStaticMarkup(<PolicyDiagram title="Oversized" edges={Array.from({length:501},(_,i)=>({source:'Root',target:String(i)}))}/>);
 expect(markup).toContain('500 node');expect(markup).not.toContain('marker-end=');
});
