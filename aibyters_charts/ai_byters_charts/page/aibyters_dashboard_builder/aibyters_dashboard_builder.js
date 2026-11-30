/* Native Desk host: React owns the editor, Frappe owns routes and authentication. */
(() => {
  const route = 'aibyters-dashboard-builder';
  let loading;
  const assets = () => {
    if (!loading) loading = new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(Error(__('Dashboard builder assets could not load. Run bench build and reload.'))), 20000);
      frappe.require([
        '/assets/aibyters_charts/vendor/aibyters-theme.css',
        '/assets/aibyters_charts/vendor/aibyters-charts.css',
        '/assets/aibyters_charts/vendor/aibyters-charts.js',
      ]).then(() => {
        clearTimeout(deadline);
        if (!window.AIBytersCharts?.mountDashboardBuilder) reject(Error(__('Dashboard builder assets are outdated. Run bench build and reload.')));
        else resolve();
      }).catch(error => { clearTimeout(deadline); reject(error); });
    }).catch(error => { loading = null; throw error; });
    return loading;
  };
  frappe.pages[route].on_page_load = wrapper => {
    wrapper.classList.add('ab-builder-page');
    const page = frappe.ui.make_app_page({parent: wrapper, title: __('Dashboard Builder'), single_column: true});
    const host = document.createElement('div');
    host.className = 'ab-builder-host'; page.main.append(host);
    let generation = 0, dirty = false, lastRoute = [route], active = false, restoring = false;
    const beforeUnload = event => { if (active && dirty) { event.preventDefault(); event.returnValue = ''; } };
    const confirmLeave = () => !dirty || window.confirm(__('You have unsaved dashboard changes. Leave without saving?'));
    page.set_secondary_action(__('Dashboard examples'), () => {
      if (!confirmLeave()) return;
      dirty = false; frappe.set_route('aibyters-dashboards');
    });
    wrapper.aibyters_builder = {
      async show() {
        const current = frappe.get_route();
        if (current[0] !== route) return;
        const ticket = ++generation;
        active = true; window.addEventListener('beforeunload', beforeUnload);
        if (restoring) { restoring = false; return; }
        if (dirty && current.join('/') !== lastRoute.join('/') && !confirmLeave()) {
          restoring = true; frappe.set_route(...lastRoute); return;
        }
        lastRoute = [...current];
        if (!host.querySelector('[data-dashboard-builder]')) host.textContent = __('Loading dashboard builder…');
        host.setAttribute('aria-busy', 'true');
        try {
          await assets();
          if (ticket !== generation || frappe.get_route()[0] !== route) return;
          window.AIBytersCharts.mountDashboardBuilder(host, {
            name: current[1] && current[1] !== 'new' ? current[1] : undefined,
            template: current[1] === 'new' ? current[2] : undefined,
            examplesHref: '/app/aibyters-dashboards',
            onDirtyChange: value => { dirty = value; },
            onSaved: name => { dirty = false; frappe.set_route(route, name); },
            onNew: template => { dirty = false; frappe.set_route(...(template ? [route, 'new', template] : [route])); },
          });
        } catch (error) {
          if (ticket === generation) host.textContent = error.message || __('Unable to open dashboard builder.');
        } finally { if (ticket === generation) host.removeAttribute('aria-busy'); }
      },
      hide() {
        generation += 1;
        if (dirty && !confirmLeave()) { restoring = true; frappe.set_route(...lastRoute); return; }
        active = false; dirty = false; window.removeEventListener('beforeunload', beforeUnload);
        window.AIBytersCharts?.unmountDashboardBuilder(host);
        host.replaceChildren(); host.removeAttribute('aria-busy');
      },
    };
    $(wrapper).on('hide', () => wrapper.aibyters_builder.hide());
  };
  frappe.pages[route].on_page_show = wrapper => wrapper.aibyters_builder?.show();
})();
