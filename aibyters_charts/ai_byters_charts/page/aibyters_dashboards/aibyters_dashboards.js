/* Full dashboard examples mounted within Desk; Frappe retains navigation and access. */
(() => {
  const route = 'aibyters-dashboards';
  let loading;
  const assets = () => {
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const deadline = setTimeout(() => reject(new Error(__('Dashboard assets could not load. Reload the page or ask an administrator to run bench build.'))), 20000);
        frappe.require([
          '/assets/aibyters_charts/vendor/aibyters-theme.css',
          '/assets/aibyters_charts/vendor/aibyters-charts.css',
          '/assets/aibyters_charts/vendor/aibyters-charts.js',
        ]).then(() => {
          clearTimeout(deadline);
          if (!window.AIBytersCharts?.mountDashboard || !window.AIBytersCharts?.dashboardViews) {
            reject(new Error(__('Dashboard assets are missing or outdated. Run bench build and reload.')));
          } else resolve();
        }).catch(error => { clearTimeout(deadline); reject(error); });
      }).catch(error => { loading = null; throw error; });
    }
    return loading;
  };

  frappe.pages[route].on_page_load = function (wrapper) {
    wrapper.classList.add('ab-dashboard-page');
    const page = frappe.ui.make_app_page({ parent: wrapper, title: __('AI Byters Dashboards'), single_column: true });
    page.set_secondary_action(__('Chart Studio'), () => frappe.set_route('aibyters-charts'));
    const host = document.createElement('div');
    host.className = 'ab-dashboard-host';
    page.main.append(host);
    let generation = 0;
    wrapper.aibyters_dashboard = {
      async show() {
        const ticket = ++generation;
        const current = frappe.get_route();
        if (current[0] !== route) return;
        const view = current[1] || 'executive';
        page.clear_inner_toolbar();
        page.add_inner_button(__('Build with my data'), () => {
          const template = window.AIBytersCharts?.dashboardViews().includes(view) ? view : 'executive';
          frappe.set_route('aibyters-dashboard-builder', 'new', template);
        });
        page.add_inner_button(__('My dashboards'), () => frappe.set_route('aibyters-dashboard-builder'));
        if (!host.querySelector('[data-showcase]')) host.textContent = __('Loading dashboard…');
        host.setAttribute('aria-busy', 'true');
        try {
          await assets();
          if (ticket !== generation || frappe.get_route()[0] !== route) return;
          if (!window.AIBytersCharts.dashboardViews().includes(view)) {
            window.AIBytersCharts.unmountDashboard(host);
            host.textContent = __('Dashboard not found. Choose a view from the dashboard collection.');
            page.add_inner_button(__('Dashboard collection'), () => frappe.set_route(route));
            return;
          }
          // React owns the host contents after its first mount; later views update that root.
          window.AIBytersCharts.mountDashboard(host, {
            view,
            homeHref: '/app/aibyters-charts',
            onViewChange: next => frappe.set_route(route, next),
          });
        } catch (error) {
          if (ticket === generation) host.textContent = error.message || __('Unable to load dashboard.');
        } finally {
          if (ticket === generation) host.removeAttribute('aria-busy');
        }
      },
      hide() {
        generation += 1;
        window.AIBytersCharts?.unmountDashboard(host);
        host.replaceChildren();
        host.removeAttribute('aria-busy');
      },
    };
    $(wrapper).on('hide', () => wrapper.aibyters_dashboard.hide());
  };
  frappe.pages[route].on_page_show = wrapper => wrapper.aibyters_dashboard?.show();
})();
