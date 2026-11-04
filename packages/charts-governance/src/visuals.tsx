import { useId, type CSSProperties } from "react";
import { WidgetCard } from "@aibyters/layout";
import { SankeyChart, WaterfallChart, type SankeyChartProps, type WaterfallChartProps } from "@aibyters/charts-bi";
import { isCalendarDate, rankGraph, type DiagramEdge } from "./model";

interface CardProps { title: string; description?: string; className?: string; fontSize?: number }
const ink = "var(--vi-color-text-primary, #17233b)";
const muted = "var(--vi-color-text-secondary, #5c6b80)";
const accent = "var(--vi-color-chart-0, #5465d9)";
const border = "var(--vi-color-surface-border, #dce2eb)";
const panel: CSSProperties = { color: ink, fontFamily: "var(--vi-font-body, sans-serif)" };

export interface PolicyDiagramProps extends CardProps { edges: DiagramEdge[]; height?: number }
/** A deterministic, static SVG baseline; optional ELK adapters can supply complex interactive layouts. */
export function PolicyDiagram({ title, description, className, edges, fontSize, height: displayHeight }: PolicyDiagramProps) {
  const marker = `arrow-${useId().replace(/:/g, "")}`;
  const tooLarge = edges.length > 2_000 || new Set(edges.flatMap(edge => [edge.source, edge.target])).size > 500;
  if (tooLarge) return <WidgetCard title={title} description={description} className={className}><p role="alert">Policy diagram exceeds the 500 node or 2,000 edge SVG limit. Aggregate stages before rendering.</p></WidgetCard>;
  const ranks = rankGraph(edges);
  const groups = new Map<number, string[]>();
  for (const [id, rank] of ranks ?? []) { const ids = groups.get(rank); if (ids) ids.push(id); else groups.set(rank, [id]); }
  const width = Math.max(360, groups.size * 240);
  const height = Math.max(180, ...[...groups.values()].map((ids) => ids.length * 108 + 40));
  const positions = new Map<string, { x: number; y: number }>();
  for (const [rank, ids] of groups) ids.forEach((id, i) => positions.set(id, { x: rank * 240 + 20, y: i * 108 + 30 }));
  return <WidgetCard title={title} description={description} className={className}>
    {!ranks ? <p role="alert">The diagram contains a cycle. Use an acyclic workflow or an ELK layout adapter.</p> : !edges.length ? <p>No workflow edges.</p> : <div style={{ overflowX: "auto", ...panel, fontSize }}>
      <svg role="img" aria-label={title} viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: displayHeight, display: "block" }}>
        <title>{title}</title><desc>{description ?? edges.map((e) => `${e.source} to ${e.target}${e.label ? `: ${e.label}` : ""}`).join("; ")}</desc>
        <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8" fill={accent} /></marker></defs>
        {edges.map((e, i) => { const a = positions.get(e.source)!; const b = positions.get(e.target)!; const x = a.x + 180; const y = a.y + 28; return <g key={i}><path d={`M${x},${y} C${x + 30},${y} ${b.x - 30},${b.y + 28} ${b.x - 6},${b.y + 28}`} fill="none" stroke={accent} strokeWidth="2" markerEnd={`url(#${marker})`} /><title>{e.label ?? `${e.source} to ${e.target}`}</title>{e.label && <text x={(x + b.x) / 2} y={(y + b.y + 28) / 2 - 8} textAnchor="middle" fontSize={fontSize ?? 10} fill={muted}>{e.label.length > 15 ? `${e.label.slice(0, 14)}…` : e.label}</text>}</g>; })}
        {[...positions].map(([id, p]) => <g key={id}><rect x={p.x} y={p.y} width="180" height="56" rx="10" fill="var(--vi-color-surface-card, #fff)" stroke={border} strokeWidth="2" /><rect x={p.x} y={p.y} width="5" height="56" rx="2" fill={accent} /><text x={p.x + 90} y={p.y + 32} textAnchor="middle" fill={ink} fontSize={fontSize ?? 13}>{id.length > 22 ? `${id.slice(0, 21)}…` : id}<title>{id}</title></text></g>)}
      </svg>
    </div>}
  </WidgetCard>;
}

export function EnforcementFlow(props: PolicyDiagramProps) { return <PolicyDiagram {...props} description={props.description ?? "Policy evaluation → decision → enforcement or escalation"} />; }
export function PolicyGateSankey(props: SankeyChartProps) {
  const targets = new Set(props.links.map((l) => l.target));
  const incoming = props.links.filter((l) => !targets.has(l.source)).reduce((sum, l) => sum + l.value, 0);
  const format = props.valueFormatter ?? ((v: number) => v.toLocaleString());
  return <SankeyChart {...props} animate={props.animate ?? false} nodePadding={props.nodePadding ?? 32} description={props.description ?? "Volumes passing through policy decisions and enforcement gates"} footer={props.footer ?? <span>{format(incoming)} entering · {props.nodes.length} policy stages · {props.links.length} paths</span>} />;
}
/** Rows are signed changes, not precomputed cumulative totals. */
export function RoiWaterfall(props: WaterfallChartProps) {
  const hasTotal = props.data[props.data.length - 1]?.isTotal === true;
  const data = hasTotal || !props.data.length ? props.data : [...props.data.map((d) => ({ ...d, isTotal: d.isTotal ?? false })), { name: "Net benefit", value: props.data.reduce((sum, d) => sum + d.value, 0), isTotal: true }];
  return <WaterfallChart {...props} data={data} animate={props.animate ?? false} connectors={props.connectors ?? true} dataLabels={props.dataLabels ?? true} description={props.description ?? "Investment and benefit changes, followed by the net financial outcome"} />;
}

export interface RenewalEvent { date: string; name: string; status?: string }
export interface RenewalsCalendarProps extends CardProps { events: RenewalEvent[]; month?: string }
export function RenewalsCalendar({ title, description, className, events, month, fontSize }: RenewalsCalendarProps) {
  const valid = events.filter((e) => isCalendarDate(e.date));
  const selected = month ?? valid[0]?.date.slice(0, 7);
  if (!selected || !/^\d{4}-(0[1-9]|1[0-2])$/.test(selected)) return <WidgetCard title={title} description={description} className={className}><p>No dated renewals. Supply ISO dates and optionally a YYYY-MM month.</p></WidgetCard>;
  const first = new Date(`${selected}-01T00:00:00Z`);
  const last = new Date(first); last.setUTCMonth(last.getUTCMonth() + 1); last.setUTCDate(0);
  const offset = (first.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: Math.ceil((offset + last.getUTCDate()) / 7) * 7 }, (_, i) => i - offset + 1);
  return <WidgetCard title={title} description={description} className={className}>
    <div style={{ ...panel, fontSize }}><p style={{ fontWeight: 700 }}>{selected} · {valid.filter((e) => e.date.startsWith(selected)).length} renewals</p>
      <div role="table" aria-label={`${title}: ${selected}`} style={{ overflowX: "auto" }}>
        <div role="row" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div role="columnheader" key={day} style={{ padding: 8, color: muted }}>{day}</div>)}</div>
        {Array.from({ length: cells.length / 7 }, (_, week) => <div role="row" key={week} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>{cells.slice(week * 7, week * 7 + 7).map((day) => { const active = day > 0 && day <= last.getUTCDate(); const date = `${selected}-${String(day).padStart(2, "0")}`; const dayEvents = valid.filter((e) => e.date === date); return <div role="cell" key={day} style={{ minHeight: 64, padding: 5, border: `1px solid ${border}`, minWidth: 0 }}>{active && <><time dateTime={date} style={{ color: muted }}>{day}</time>{dayEvents.slice(0, 2).map((e, i) => <div key={i} title={`${e.name}${e.status ? `: ${e.status}` : ""}`} style={{ marginTop: 4, fontSize: fontSize ?? 11, borderLeft: `3px solid ${accent}`, paddingLeft: 4, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{e.name}{e.status && <span style={{ color: muted }}> · {e.status}</span>}</div>)}{dayEvents.length > 2 && <small title={dayEvents.slice(2).map((e) => e.name).join(", ")} style={{ color: muted }}>+{dayEvents.length - 2} more</small>}</>}</div>; })}</div>)}
      </div>
    </div>
  </WidgetCard>;
}

export interface GovernanceMetric { name: string; value: number; target: number; status?: string }
export interface GovernanceScorecardProps extends CardProps { metrics: GovernanceMetric[]; valueFormatter?: (value: number) => string }
export function GovernanceScorecard({ title, description, className, metrics, fontSize, valueFormatter = (n) => n.toLocaleString() }: GovernanceScorecardProps) {
  return <WidgetCard title={title} description={description} className={className}><div style={{ ...panel, fontSize, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}>
    {!metrics.length && <p>No governance metrics.</p>}{metrics.map((m, i) => { const progress = m.target > 0 ? Math.max(0, Math.min(100, m.value / m.target * 100)) : 0; return <div key={i} style={{ border: `1px solid ${border}`, padding: 16, borderRadius: 10 }}><div style={{ color: muted }}>{m.name}</div><strong style={{ display: "block", fontSize: fontSize ? fontSize * 2 : 28, margin: "10px 0" }}>{valueFormatter(m.value)}</strong><div style={{ color: muted, fontSize: fontSize ?? 12 }}>Target {valueFormatter(m.target)}</div><div role="meter" aria-label={m.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={`${valueFormatter(m.value)} of ${valueFormatter(m.target)}`} style={{ margin: "10px 0", height: 6, background: border, borderRadius: 3 }}><div style={{ width: `${progress}%`, height: "100%", background: accent, borderRadius: 3 }} /></div><span style={{ fontSize: fontSize ?? 12 }}>{m.status ?? (m.value >= m.target ? "Target met" : "Below target")}</span></div>; })}
  </div></WidgetCard>;
}
