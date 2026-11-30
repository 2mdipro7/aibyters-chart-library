import React, { useState } from 'react';
import { BarChart, DonutChart, ParetoChart, RiskMatrixChart } from '@aibyters/charts-bi';
import { BoxPlotChart, ControlChart, HistogramChart, ViolinChart, VolcanoPlot, type VolcanoPlotDataPoint } from '@aibyters/charts-ds';

const colors = ['#54d9b0', '#5bbbd0', '#a992e8', '#e8b86d'];
const chart = { variant: 'plain' as const, hideTitle: true, animate: false, fontSize: 11 };
const fmt = (n: number) => n.toFixed(1);
function Panel({ title, subtitle, children, wide = false, extra = '' }: { title: string; subtitle: string; children: React.ReactNode; wide?: boolean; extra?: string }) {
  return <section className={`showcase-panel ${wide ? 'showcase-wide' : ''} ${extra}`}><div className="showcase-panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div></div>{children}</section>;
}
function Metrics({ items }: { items: Array<[string, string, string]> }) {
  return <div className="showcase-kpis">{items.map(([label, value, note]) => <div className="showcase-kpi" key={label}><span>{label}</span><strong>{value}</strong><div><small>{note}</small></div></div>)}</div>;
}
const candidates: VolcanoPlotDataPoint[] = Array.from({ length: 32 }, (_, i) => ({ id: `M${String(i + 1).padStart(2, '0')}`, name: `Material ${String(i + 1).padStart(2, '0')}`, x: Math.round((((i * 17) % 53) / 10 - 2.6) * 10) / 10, y: Math.round((0.35 + ((i * 23) % 36) / 10) * 100) / 100 }));
const pThreshold = 1.3;
const up = candidates.filter(d => d.y >= pThreshold && d.x >= 1).length;
const down = candidates.filter(d => d.y >= pThreshold && d.x <= -1).length;
const experiment = [
  { label: 'Baseline', values: [48, 50, 51, 52, 52, 53, 54, 55, 56, 57, 58, 60] },
  { label: 'Blend A', values: [55, 57, 58, 59, 61, 62, 63, 64, 65, 66, 68, 69] },
  { label: 'Blend B', values: [50, 52, 54, 55, 56, 57, 58, 60, 61, 62, 63, 65] },
];
const means = experiment.map(g => ({ group: g.label, Strength: g.values.reduce((a, b) => a + b, 0) / g.values.length }));
const risks = [
  { id: 'A', name: 'Supplier disruption', likelihood: 4 as const, impact: 5 as const, mitigation: 65 },
  { id: 'B', name: 'Cyber incident', likelihood: 3 as const, impact: 5 as const, mitigation: 78 },
  { id: 'C', name: 'Capacity shortfall', likelihood: 3 as const, impact: 4 as const, mitigation: 54 },
  { id: 'D', name: 'Regulatory change', likelihood: 2 as const, impact: 4 as const, mitigation: 82 },
  { id: 'E', name: 'Equipment failure', likelihood: 2 as const, impact: 3 as const, mitigation: 73 },
];
const exposure = risks.map(r => ({ risk: r.id, Score: r.likelihood * r.impact }));
const high = exposure.filter(r => r.Score >= 15).length;
const medium = exposure.filter(r => r.Score >= 8 && r.Score < 15).length;
const riskMix = [{ name: 'High', value: high }, { name: 'Medium', value: medium }, { name: 'Low', value: risks.length - high - medium }];
const measurements = [10.01, 10.03, 9.98, 10.02, 10.04, 10.00, 9.97, 10.01, 10.02, 10.07, 10.03, 9.99, 9.96, 10.00, 9.98, 10.01, 9.94, 9.97, 10.00, 10.02, 10.04, 10.01, 9.99, 10.03];
const mean = measurements.reduce((a, b) => a + b, 0) / measurements.length;
const lcl = 9.95, ucl = 10.05;
const outside = measurements.filter(n => n < lcl || n > ucl).length;
const batches = measurements.map((value, i) => ({ batch: String(i + 1), value }));
const shifts = ['Shift A', 'Shift B', 'Shift C'].map((label, i) => ({ label, values: measurements.slice(i * 8, i * 8 + 8) }));
const defects = [{ name: 'Surface', value: 18 }, { name: 'Alignment', value: 12 }, { name: 'Seal', value: 7 }, { name: 'Other', value: 3 }];

export default function AdvancedShowcases({ view }: { view: 'research' | 'risk' | 'quality' }) {
  const [selected, setSelected] = useState<VolcanoPlotDataPoint | null>(null);
  if (view === 'research') return <>
    <Metrics items={[[ 'Materials screened', String(candidates.length), 'Compared with baseline' ], [ 'Higher response', String(up), 'Threshold-qualified' ], [ 'Lower response', String(down), 'Threshold-qualified' ], [ 'Follow-up tests', String(experiment.reduce((n, g) => n + g.values.length, 0)), '12 each: baseline + two blends' ]]} />
    <div className="showcase-grid"><Panel wide title="Candidate screening" subtitle="Right = higher response; higher = stronger evidence · |log₂ change| ≥ 1, −log₁₀ adjusted p ≥ 1.3"><VolcanoPlot {...chart} title="Candidate screening" data={candidates} xAxisLabel="Effect vs baseline (log₂)" yAxisLabel="−log₁₀ adj. p" pThreshold={pThreshold} fcThreshold={1} colors={{ up: '#54d9b0', down: '#5bbbd0', ns: '#718b8b' }} seriesLabels={{ up: 'Higher', down: 'Lower', ns: 'Other' }} height={230} onPointClick={setSelected} /><div className="showcase-selection" aria-live="polite">{selected ? `${selected.name} · log₂ fold change ${selected.x.toFixed(1)} · adjusted p ${Math.pow(10, -selected.y).toPrecision(2)}` : 'Select a point to inspect its effect against baseline and adjusted p-value.'}</div></Panel>
    <Panel title="Strength distribution" subtitle="Follow-up tests · 12 per formulation · MPa"><ViolinChart {...chart} title="Strength distribution" data={experiment} colorByGroup colors={colors} height={230} valueFormatter={fmt} /></Panel>
    <Panel title="Average strength" subtitle="Mean by formulation · MPa"><BarChart {...chart} title="Average strength" data={means} index="group" categories={['Strength']} colors={[colors[0]]} height={210} legend={false} valueFormatter={fmt} /></Panel>
    <Panel wide title="Sample distribution" subtitle="Follow-up tests · baseline + two blends · MPa"><HistogramChart {...chart} title="Sample distribution" data={experiment.flatMap(g => g.values)} bins={8} color={colors[1]} height={210} binFormatter={fmt} /></Panel></div></>;
  if (view === 'risk') return <>
    <Metrics items={[[ 'Risks assessed', String(risks.length), 'Likelihood × impact' ], [ 'High exposure', String(high), 'Score ≥ 15' ], [ 'Medium exposure', String(medium), 'Score 8–14' ], [ 'Mean mitigation', `${Math.round(risks.reduce((n, r) => n + r.mitigation, 0) / risks.length)}%`, 'Across assessed risks' ]]} />
    <div className="showcase-grid"><Panel wide extra="showcase-risk-matrix" title="Risk landscape" subtitle="Likelihood × impact · 1–5 scale; high ≥ 15"><RiskMatrixChart title="Risk landscape" data={risks} /></Panel>
    <Panel title="Exposure scores" subtitle="Likelihood × impact · maximum 25"><BarChart {...chart} title="Exposure scores" data={exposure} index="risk" categories={['Score']} colors={['#e8b86d']} height={260} legend={false} /></Panel>
    <Panel wide title="Mitigation progress" subtitle="Completion by risk · %"><BarChart {...chart} title="Mitigation progress" data={risks.map(r => ({ risk: `${r.id} · ${r.name}`, Progress: r.mitigation }))} index="risk" categories={['Progress']} colors={[colors[0]]} height={210} legend={false} valueFormatter={n => `${n}%`} /></Panel>
    <Panel title="Exposure mix" subtitle="Count by severity band"><DonutChart {...chart} title="Exposure mix" data={riskMix} dataKey="value" nameKey="name" colors={['#e38179', '#e8b86d', '#54d9b0']} centerLabel="Risks" centerValue={String(risks.length)} height={210} /></Panel></div></>;
  return <>
    <Metrics items={[[ 'Batches measured', String(measurements.length), 'One reading per batch' ], [ 'Mean thickness', `${mean.toFixed(3)} mm`, 'All 24 batches' ], [ 'Outside limits', String(outside), 'Below 9.95 or above 10.05 mm' ], [ 'Defects logged', String(defects.reduce((n, d) => n + d.value, 0)), 'Same review period' ]]} />
    <div className="showcase-grid"><Panel wide title="Process control" subtitle="Thickness by batch · mm; control limits 9.95–10.05"><ControlChart {...chart} title="Process control" data={batches} index="batch" valueKey="value" mean={mean} lcl={lcl} ucl={ucl} colors={[colors[0]]} height={230} valueFormatter={n => n.toFixed(3)} /></Panel>
    <Panel title="Thickness distribution" subtitle="All batch readings · mm"><HistogramChart {...chart} title="Thickness distribution" data={measurements} bins={7} color={colors[1]} height={230} binFormatter={n => n.toFixed(2)} /></Panel>
    <Panel title="Shift distribution" subtitle="Eight batches per shift · mm"><BoxPlotChart {...chart} title="Shift distribution" data={shifts} colorByGroup colors={colors} height={210} valueFormatter={n => n.toFixed(2)} /></Panel>
    <Panel wide title="Defect breakdown" subtitle="Recorded defects by category · count"><ParetoChart {...chart} title="Defect breakdown" data={defects} colors={[colors[0], colors[3]]} height={210} barLabel="Defects" /></Panel></div></>;
}
