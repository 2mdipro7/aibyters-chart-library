// Frappe-specific distribution: one React runtime for charts and full dashboard examples.
export * from '../../packages/embed/src/index';
import { createRoot, type Root } from 'react-dom/client';
import { ThemeProvider } from '@aibyters/theme';
import DashboardShowcase, { type DashboardShowcaseProps } from '../../apps/playground/src/pages/DashboardShowcase';

const dashboards = new WeakMap<HTMLElement, Root>();

export function mountDashboard(element: HTMLElement, options: DashboardShowcaseProps) {
  if (options.view !== 'executive' && options.view !== 'operations') {
    throw new Error('Choose an executive or operations dashboard.');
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
