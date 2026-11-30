import React, { useEffect, useState } from 'react';
import { ComboChart, BarChart, DonutChart, FunnelChart, LineChart } from '@aibyters/charts-bi';
import { HeatmapChart } from '@aibyters/charts-ds';
import { ConnectionMap } from '@aibyters/charts-geo';
import './DashboardShowcase.css';
import AdvancedShowcases from './AdvancedShowcases';

const palette = ['#54d9b0', '#5bbbd0', '#a992e8', '#e8b86d'];
const revenue = [
  { month: 'Jan', Revenue: 12.2, 'Gross profit': 4.3 }, { month: 'Feb', Revenue: 12.8, 'Gross profit': 4.6 },
  { month: 'Mar', Revenue: 13.1, 'Gross profit': 4.8 }, { month: 'Apr', Revenue: 13.8, 'Gross profit': 5.1 },
  { month: 'May', Revenue: 14.4, 'Gross profit': 5.4 }, { month: 'Jun', Revenue: 15.2, 'Gross profit': 5.8 },
  { month: 'Jul', Revenue: 15.7, 'Gross profit': 6.1 }, { month: 'Aug', Revenue: 16.4, 'Gross profit': 6.4 },
  { month: 'Sep', Revenue: 17.2, 'Gross profit': 6.8 }, { month: 'Oct', Revenue: 17.9, 'Gross profit': 7.2 },
  { month: 'Nov', Revenue: 18.6, 'Gross profit': 7.6 }, { month: 'Dec', Revenue: 19.4, 'Gross profit': 8.0 },
];
const regions = [{ region: 'North America', Revenue: 68.2 }, { region: 'Europe', Revenue: 52.8 }, { region: 'Asia Pacific', Revenue: 43.6 }, { region: 'Other', Revenue: 22.1 }];
const mix = [{ name: 'Renewables', value: 79.0 }, { name: 'Grid services', value: 48.0 }, { name: 'Storage', value: 35.5 }, { name: 'Advisory', value: 24.2 }];
const pipeline = [{ stage: 'Qualified', value: 86 }, { stage: 'Discovery', value: 62 }, { stage: 'Proposal', value: 41 }, { stage: 'Negotiation', value: 24 }];
const points = [
  { name: 'Los Angeles', coordinates: [-118.24, 34.05] as [number, number] }, { name: 'Chicago', coordinates: [-87.63, 41.88] as [number, number] },
  { name: 'London', coordinates: [-0.12, 51.51] as [number, number] }, { name: 'Dubai', coordinates: [55.27, 25.2] as [number, number] },
  { name: 'Singapore', coordinates: [103.82, 1.35] as [number, number] }, { name: 'Tokyo', coordinates: [139.69, 35.68] as [number, number] },
  { name: 'Sydney', coordinates: [151.21, -33.87] as [number, number] },
];
const connections = [{ from: 0, to: 1, value: 130 }, { from: 1, to: 2, value: 150 }, { from: 2, to: 3, value: 120 }, { from: 3, to: 4, value: 160 }, { from: 4, to: 5, value: 120 }, { from: 4, to: 6, value: 90 }, { from: 0, to: 5, value: 70 }];
const heat = ['Americas', 'Europe', 'Middle East', 'Asia Pacific'].flatMap((y, i) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x, j) => ({ x, y, value: [[97, 96, 98, 97, 95, 94], [96, 97, 97, 98, 96, 95], [94, 95, 96, 95, 97, 94], [95, 96, 94, 97, 98, 96]][i][j] })));
const service = [{ week: 'W1', 'On time': 95.2, Target: 96 }, { week: 'W2', 'On time': 95.8, Target: 96 }, { week: 'W3', 'On time': 96.1, Target: 96 }, { week: 'W4', 'On time': 95.7, Target: 96 }, { week: 'W5', 'On time': 96.5, Target: 96 }, { week: 'W6', 'On time': 96.8, Target: 96 }, { week: 'W7', 'On time': 96.4, Target: 96 }, { week: 'W8', 'On time': 97.2, Target: 96 }];
const capacity = [{ hub: 'Chicago', Utilization: 86 }, { hub: 'London', Utilization: 78 }, { hub: 'Dubai', Utilization: 72 }, { hub: 'Singapore', Utilization: 83 }];
const money = (n: number) => `$${n}m`;
const percent = (n: number) => `${n}%`;
const common = { variant: 'plain' as const, hideTitle: true, animate: false, fontSize: 11 };

export const SHOWCASE_VIEWS = ['executive', 'operations', 'research', 'risk', 'quality'] as const;
export type ShowcaseView = typeof SHOWCASE_VIEWS[number];
export function isShowcaseView(value: unknown): value is ShowcaseView { return typeof value === 'string' && (SHOWCASE_VIEWS as readonly string[]).includes(value); }
const labels: Record<ShowcaseView, { tab: string; heading: string; company: string; description: string; section: string }> = {
  executive: { tab: 'Executive', heading: 'EXECUTIVE OVERVIEW', company: 'Asterion Energy', description: 'A clearer view of growth, across every horizon.', section: 'PERFORMANCE AT A GLANCE' },
  operations: { tab: 'Operations', heading: 'OPERATIONS OVERVIEW', company: 'Helix Logistics', description: 'A connected view of the network in motion.', section: 'NETWORK AT A GLANCE' },
  research: { tab: 'Research', heading: 'EXPERIMENT SCREENING', company: 'Northstar Materials', description: 'Explore formulation results and find promising candidates.', section: 'SCREENING AT A GLANCE' },
  risk: { tab: 'Risk', heading: 'ENTERPRISE RISK', company: 'Meridian Group', description: 'A clear view of exposure and mitigation progress.', section: 'RISK AT A GLANCE' },
  quality: { tab: 'Quality', heading: 'PROCESS QUALITY', company: 'Arcwell Manufacturing', description: 'Track process variation and prioritize quality improvements.', section: 'QUALITY AT A GLANCE' },
};
export interface DashboardShowcaseProps {
  view?: ShowcaseView;
  onViewChange?: (view: ShowcaseView) => void;
  homeHref?: string;
  embedded?: boolean;
}
function currentView(): ShowcaseView {
  if (typeof window === 'undefined') return 'executive';
  const value = new URLSearchParams(window.location.hash.split('?')[1] || '').get('view');
  return isShowcaseView(value) ? value : 'executive';
}
function Panel({ title, subtitle, badge, className = '', children }: { title: string; subtitle: string; badge?: string; className?: string; children: React.ReactNode }) {
  return <section className={`showcase-panel ${className}`}><div className="showcase-panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{badge && <span className="showcase-badge">{badge}</span>}</div>{children}</section>;
}
function Kpis({ items }: { items: Array<{ label: string; value: string; change: string; note: string }> }) {
  return <div className="showcase-kpis">{items.map(item => <div className="showcase-kpi" key={item.label}><span>{item.label}</span><strong>{item.value}</strong><div><b>{item.change}</b><small>{item.note}</small></div></div>)}</div>;
}
export default function DashboardShowcase({ view: controlledView, onViewChange, homeHref = '#/', embedded = false }: DashboardShowcaseProps = {}) {
  const [standaloneView, setStandaloneView] = useState<ShowcaseView>(() => controlledView ?? currentView());
  useEffect(() => {
    if (controlledView !== undefined) return;
    const update = () => setStandaloneView(currentView());
    update();
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [controlledView]);
  const view = controlledView ?? standaloneView;
  const changeView = (next: ShowcaseView) => {
    if (controlledView === undefined) window.location.hash = `/showcase?view=${next}`;
    onViewChange?.(next);
  };
  const executive = view === 'executive';
  return <div className={`showcase${embedded ? ' showcase--embedded' : ''}`} data-showcase={view}><div className="showcase-shell">
    <div className="showcase-top"><a href={homeHref} className="showcase-brand"><span className="showcase-logo">✳</span><strong>AI BYTERS</strong><i /> <span>DASHBOARD COLLECTION</span></a><span className={`showcase-top-note${embedded || (view !== 'executive' && view !== 'operations') ? ' showcase-example' : ''}`}>{embedded || (view !== 'executive' && view !== 'operations') ? 'Example data · FY 2025' : 'A closer look at your business'}</span></div>
    <div className="showcase-intro"><div><div className="showcase-eyebrow"><span /> {labels[view].heading} <em> /  2025</em></div><h1>{labels[view].company}</h1><p>{labels[view].description}</p></div><div className="showcase-view-switch" role="group" aria-label="Choose dashboard">{SHOWCASE_VIEWS.map(option => <button key={option} type="button" data-view={option} aria-pressed={view === option} onClick={() => changeView(option)}>{labels[option].tab}</button>)}</div></div>
    <div className="showcase-section-label"><span>{labels[view].section}</span><span>JAN — DEC 2025</span></div>
    {executive ? <><Kpis items={[{ label: 'Total revenue', value: '$186.7m', change: '↑ 18.4%', note: 'vs. prior year' }, { label: 'Gross margin', value: '38.6%', change: '↑ 2.8 pts', note: 'vs. prior year' }, { label: 'Active customers', value: '1,284', change: '↑ 12.6%', note: 'vs. prior year' }, { label: 'Opportunity pipeline', value: '$86.0m', change: '↑ 9.2%', note: 'vs. prior year' }]} />
      <div className="showcase-grid"><Panel className="showcase-main" title="Revenue trajectory" subtitle="Revenue and gross margin · monthly" badge="FY 2025"><ComboChart {...common} title="Revenue and gross margin" data={revenue.map(row => ({ ...row, 'Gross margin': Math.round(row['Gross profit'] / row.Revenue * 1000) / 10 }))} index="month" barCategories={['Revenue']} lineCategories={['Gross margin']} secondaryAxis secondaryFormatter={percent} colors={palette} height={230} valueFormatter={money} legend={{ align: 'start' }} /></Panel>
      <Panel className="showcase-side" title="Revenue by region" subtitle="Contribution by market · USD"><BarChart {...common} title="Revenue by region" data={regions} index="region" categories={['Revenue']} colors={[palette[0]]} height={230} legend={false} valueFormatter={money} /></Panel>
      <Panel title="Revenue mix" subtitle="Share of annual revenue"><DonutChart {...common} title="Revenue mix" data={mix} dataKey="value" nameKey="name" colors={palette} height={210} centerLabel="Revenue" centerValue="100%" legend={{ align: 'start' }} valueFormatter={money} /></Panel>
      <Panel className="showcase-wide" title="Opportunity pipeline" subtitle="Qualified cohort progressing through stages · USD"><FunnelChart {...common} title="Opportunity pipeline" data={pipeline} dataKey="value" nameKey="stage" colors={palette} height={210} showConversion={false} valueFormatter={money} /></Panel></div></> : view === 'operations' ? <><Kpis items={[{ label: 'Shipments delivered', value: '2.48m', change: '↑ 14.2%', note: 'vs. prior year' }, { label: 'On-time delivery', value: '97.2%', change: '↑ 1.6 pts', note: 'vs. prior year' }, { label: 'Key hub utilization', value: '79.8%', change: '↑ 3.1 pts', note: 'vs. prior year' }, { label: 'Active hubs', value: '42', change: '↑ 4 hubs', note: 'vs. prior year' }]} />
      <div className="showcase-grid"><Panel className="showcase-main showcase-map" title="Connected network" subtitle="Key routes across the global hub network" badge="GLOBAL"><ConnectionMap title="Global logistics connections" points={points} connections={connections} color="#54d9b0" /></Panel>
      <Panel className="showcase-side" title="Fulfillment by region" subtitle="On-time delivery by day · %"><HeatmapChart {...common} title="Fulfillment by region" data={heat} colorScale={{ min: '#142d32', max: '#54d9b0' }} domain={[90, 100]} height={270} valueFormatter={percent} /></Panel>
      <Panel className="showcase-wide" title="Service trend" subtitle="Recent 8 weeks · on-time delivery against target"><LineChart {...common} title="Service trend" data={service} index="week" categories={['On time', 'Target']} colors={[palette[0], palette[2]]} height={200} yDomain={[90, 100]} valueFormatter={percent} legend={{ align: 'start' }} showDots={false} /></Panel>
      <Panel title="Hub capacity" subtitle="Utilization across key hubs"><BarChart {...common} title="Hub capacity" data={capacity} index="hub" categories={['Utilization']} colors={[palette[1]]} height={200} legend={false} valueFormatter={percent} /></Panel></div></> : <AdvancedShowcases view={view} />}
    <footer className="showcase-footer"><span>AI BYTERS <b> / </b> DASHBOARD COLLECTION</span><span>DESIGNED FOR CLEARER DECISIONS</span></footer>
  </div></div>;
}
