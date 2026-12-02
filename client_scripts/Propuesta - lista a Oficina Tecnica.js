frappe.listview_settings['Propuesta'] = Object.assign(frappe.listview_settings['Propuesta'] || {}, {
  onload() { if (!frappe.user.has_role('System Manager')) frappe.set_route('Workspaces', 'Oficina Tecnica'); }
});
