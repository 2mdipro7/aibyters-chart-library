frappe.pages['aibyters-charts'].on_page_load = function (wrapper) {
  const page = frappe.ui.make_app_page({parent: wrapper, title: __('AI Byters Charts'), single_column: true});
  page.set_secondary_action(__('Dashboard examples'), () => frappe.set_route('aibyters-dashboards'));
  page.add_inner_button(__('Dashboard Builder'), () => frappe.set_route('aibyters-dashboard-builder'));
  frappe.require(['/assets/aibyters_charts/css/studio.css', '/assets/aibyters_charts/js/studio.js'], () => {
    wrapper.aibyters_studio = new window.AIBytersStudio(page);
  });
};
frappe.pages['aibyters-charts'].on_page_show = function (wrapper) {
  wrapper.aibyters_studio?.refresh();
};
