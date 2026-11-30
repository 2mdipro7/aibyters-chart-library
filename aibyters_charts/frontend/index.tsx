// Frappe-specific distribution: one React runtime for charts and full dashboard examples.
export * from '../../packages/embed/src/index';
import { createRoot, type Root } from 'react-dom/client';
import { ThemeProvider } from '@aibyters/theme';
import DashboardShowcase, { isShowcaseView, SHOWCASE_VIEWS, type DashboardShowcaseProps } from '../../apps/playground/src/pages/DashboardShowcase';
import DashboardBuilder, { type DashboardBuilderProps } from './DashboardBuilder';
import {SpecChart} from '../../packages/renderer/src/SpecChart';
import {isValidChartSpec,isValidDataFrame} from '@aibyters/spec';
import {panelChartProps} from './panel-chart-props';
import type {Panel,Result} from './dashboard-types';

export function dashboardViews() { return [...SHOWCASE_VIEWS]; }

const dashboards = new WeakMap<HTMLElement, Root>();

export function mountDashboard(element: HTMLElement, options: DashboardShowcaseProps) {
  if (!isShowcaseView(options.view)) {
    throw new Error('Choose a view from the dashboard collection.');
  }
  let root = dashboards.get(element);
  if (!root) {
    root = createRoot(element);
    dashboards.set(element, root);
  }
  root.render(
    <ThemeProvider theme="dark" unstyled>
      <DashboardShowcase {...options} embedded />
    </ThemeProvider>,
  );
}

export function unmountDashboard(element: HTMLElement) {
  dashboards.get(element)?.unmount();
  dashboards.delete(element);
}

const builders = new WeakMap<HTMLElement, Root>();
export function mountDashboardBuilder(element: HTMLElement, options: DashboardBuilderProps = {}) {
  let root = builders.get(element);
  if (!root) { root = createRoot(element); builders.set(element, root); }
  root.render(<DashboardBuilder {...options} />);
}
export function unmountDashboardBuilder(element: HTMLElement) {
  builders.get(element)?.unmount();
  builders.delete(element);
}

/** Capture the same chart presentation used in Desk from an authorized snapshot.
 * Hosts own authentication and snapshot validation. This function fetches no data.
 */
export function renderSnapshotPanel(element:HTMLElement,options:{panel:Panel;result:Result;theme:'dark'|'light';height?:number;fontSize?:number;onPlan?:(plan:any)=>void}){
  if(!isValidChartSpec(options.result.spec)||!isValidDataFrame(options.result.frame)||options.panel.kind!==options.result.spec.kind)
    throw new Error('Snapshot chart specification and frame must match');
  if(!['dark','light'].includes(options.theme))throw new Error('Unsupported snapshot theme');
  const height=options.height??options.panel.height-70;
  if(!Number.isFinite(height)||height<100||height>2000)throw new Error('Invalid snapshot capture height');
  if(options.fontSize!==undefined&&(!Number.isFinite(options.fontSize)||options.fontSize<10||options.fontSize>32))throw new Error('Invalid snapshot font size');
  let root=dashboards.get(element);
  if(!root){root=createRoot(element);dashboards.set(element,root);}
  root.render(<ThemeProvider theme={options.theme} unstyled><SpecChart spec={options.result.spec} frame={options.result.frame}
    onPlan={options.onPlan} chartProps={{...panelChartProps(options.panel,height),...(options.fontSize===undefined?{}:{fontSize:options.fontSize})}}/></ThemeProvider>);
}
