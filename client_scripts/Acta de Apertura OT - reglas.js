// MS-PMO-PR-03 §5: acta de apertura de la orden de trabajo (F-01)
frappe.ui.form.on('Acta de Apertura OT', {
  refresh(frm) {
    const hija = frm.doc.tipo === 'Hija';
    frm.toggle_display(['contingencia', 'encargos'], !hija);
    frm.toggle_display(['valor_asignado', 'aceptado_jefatura', 'aceptado_por'], hija);
    if (frm.doc.docstatus === 0) frm.set_intro('Al firmar (Validar) el acta, la línea base queda congelada, la OT pasa a «Recibida por PMO» con su fecha de inicio y recién se puede pedir material.', 'blue');
    else if (frm.doc.docstatus === 1) frm.set_intro('Acta firmada: la línea base de esta OT quedó congelada en este acto.', 'green');
  },
  tipo(frm) { frm.trigger('refresh'); },
  aceptado_jefatura(frm) { if (frm.doc.aceptado_jefatura && !frm.doc.aceptado_por) frm.set_value('aceptado_por', frappe.session.user_fullname || frappe.session.user); },
  async validate(frm) {
    const d = frm.doc;
    if (d.tipo === 'Hija' && !d.aceptado_jefatura) frappe.throw('La jefatura de la línea ejecutora debe aceptar el valor asignado (MS-PMO-PR-03 §5.1). Sin esa aceptación el valor sería una cifra impuesta.');
    if (d.tipo !== 'Hija' && (d.encargos || []).some((e) => e.ejecucion === 'Compra externa' && !e.motivo)) frappe.throw('Si un encargo se compra afuera, registra el motivo de la decisión.');
    if (d.fecha_inicio && d.fecha_reunion && d.fecha_inicio < d.fecha_reunion) frappe.throw('La fecha de inicio no puede ser anterior a la reunión de apertura.');
    const otras = await frappe.db.get_list('Acta de Apertura OT', { filters: [['ot', '=', d.ot], ['docstatus', '=', 1], ['name', '!=', d.name || '']], fields: ['name'] });
    if (otras.length) frappe.throw('La OT ya tiene un acta firmada: ' + otras[0].name + '.');
  },
  async on_submit(frm) {
    const d = frm.doc;
    try {
      await frappe.call('frappe.client.set_value', { doctype: 'Project', name: d.ot, fieldname: Object.assign({ metasil_estado_pmo: 'Recibida por PMO', expected_start_date: d.fecha_inicio, metasil_acta: d.name }, d.tipo !== 'Hija' ? { metasil_contingencia: d.contingencia || 0 } : {}) });
      await frappe.call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Project', reference_name: d.ot, content: 'Acta de apertura ' + d.name + ' firmada. Inicio: ' + frappe.datetime.str_to_user(d.fecha_inicio) + '. Responsable: ' + d.responsable + '.' } });
      frappe.show_alert({ message: 'Acta firmada: la OT quedó recibida en Proyectos.', indicator: 'green' }, 6);
    } catch (e) { frappe.msgprint('El acta se firmó, pero no se pudo actualizar la OT: ' + (e.message || e) + '. Avísale al administrador.'); }
  }
});
 
