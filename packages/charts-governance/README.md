# Governance visuals

Install `@aibyters/charts-governance` with React and the library theme stylesheet. This package exports `PolicyDiagram`, `EnforcementFlow`, `PolicyGateSankey`, `RoiWaterfall`, `RenewalsCalendar`, and `GovernanceScorecard`.

```tsx
import { EnforcementFlow, RenewalsCalendar } from "@aibyters/charts-governance";

<EnforcementFlow title="Policy enforcement" edges={[
  { source: "Request", target: "Policy check" },
  { source: "Policy check", target: "Allow", label: "Pass" },
  { source: "Policy check", target: "Escalate", label: "Review" },
]} />;

<RenewalsCalendar title="Renewals" month="2026-11" events={[
  { date: "2026-11-12", name: "Client workspace", status: "Review due" },
]} />;
```

The agent renderer accepts these same visuals as JSON `ChartSpec` kinds. A flow uses one data row per edge and column names in `encodings.source`, `encodings.target`, and optionally `encodings.label`. Sankeys also require `encodings.value` with strictly positive edge weights. `roi_waterfall` uses `encodings.x` for step names and `encodings.y` for signed changes. The underlying waterfall calculates the cumulative total.

Calendar encodings are `date`, `name`, and optional `status`. Dates must be calendar dates in `YYYY-MM-DD`; `presentation.month` is `YYYY-MM`. The default month comes from the first valid event, making saved outputs deterministic. Invalid dates are omitted with renderer warnings.

Scorecard encodings are `name`, `value`, `target`, and optional `status`. Targets must be positive. The meter assumes higher values represent progress and clamps its visual fill to 0–100%; the actual value stays visible, including overachievement. Use a supplied status for business interpretation.

The built-in diagrams use deterministic topological SVG layout and accept directed acyclic graphs. Cycles fall back to a table with a diagnostic in the agent renderer. For layout-heavy or cyclic diagrams, use the optional `@aibyters/engines` ELK adapter. SVG diagrams, HTML calendars, and scorecards can be captured by the document export package. PN signature charts inherit the selected theme's CSS variables; no unverified client logo or brand colors are embedded in the components.

## Rendering budgets and typography

Policy diagrams reject more than 500 nodes or 2,000 edges with an actionable alert. Graph ranking and rank grouping use O(V + E) work. PolicyDiagram, EnforcementFlow, RenewalsCalendar and GovernanceScorecard accept fontSize for print-scale labels; omitting it preserves their existing typography.
