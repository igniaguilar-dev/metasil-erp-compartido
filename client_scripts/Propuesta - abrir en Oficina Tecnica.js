frappe.ui.form.on('Propuesta', {
  onload(frm) {
    // Oficina Técnica trabaja en su propia pantalla; el formulario queda para el administrador
    if (frappe.user.has_role('System Manager')) return;
    try { sessionStorage.setItem('ot_open', JSON.stringify(frm.is_new() ? { nueva: 1 } : { name: frm.doc.name })); } catch (e) { }
    frappe.set_route('Workspaces', 'Oficina Tecnica');
  }
});
