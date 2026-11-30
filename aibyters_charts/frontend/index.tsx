// Frappe-specific distribution: one React runtime for charts and full dashboard examples.
export * from '../../packages/embed/src/index';
import { createRoot, type Root } from 'react-dom/client';
import { ThemeProvider } from '@aibyters/theme';
import DashboardShowcase, { isShowcaseView, SHOWCASE_VIEWS, type DashboardShowcaseProps } from '../../apps/playground/src/pages/DashboardShowcase';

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
