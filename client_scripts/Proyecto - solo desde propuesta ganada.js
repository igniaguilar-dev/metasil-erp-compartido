// Una OT (Proyecto) solo nace cuando Comercial registra la propuesta como ganada y la envía a Proyectos.
frappe.ui.form.on('Project', {
  onload(frm) {
    if (frm.is_new() && !frm.doc.metasil_propuesta) {
      frappe.msgprint({ title: __('Las OT nacen en Comercial'), indicator: 'orange', message: __('Una OT se crea sola cuando Comercial registra la propuesta como ganada y la envía a Proyectos. No se crea a mano.') });
    }
  },
  validate(frm) {
    if (!frm.is_new()) return;
    if (!frm.doc.metasil_propuesta) frappe.throw(__('Una OT solo se crea desde una propuesta ganada en Comercial.'));
    return frappe.db.get_value('Propuesta', frm.doc.metasil_propuesta, 'estado_comercial').then((r) => {
      if (((r && r.message) || {}).estado_comercial !== 'Ganada') frappe.throw(__('La propuesta {0} no está ganada. La OT se crea cuando Comercial la registra como ganada.', [frm.doc.metasil_propuesta]));
    });
  },
});
