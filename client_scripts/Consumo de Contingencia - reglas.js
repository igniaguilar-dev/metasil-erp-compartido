// Consumo de contingencia: se autoriza contra desviación documentada y se registra en la partida donde ocurrió (MS-GG-PO-13 §8)
async function cont_disponible(frm) {
  const d = frm.doc; if (!d.ot) return;
  const c = ((await frappe.db.get_value('Project', d.ot, ['metasil_contingencia', 'metasil_tipo_ot'])).message) || {};
  const prev = await frappe.db.get_list('Consumo de Contingencia', { filters: [['ot', '=', d.ot], ['docstatus', '=', 1], ['name', '!=', d.name || '']], fields: ['monto'], limit: 0 });
  const usado = prev.reduce((t, x) => t + (x.monto || 0), 0);
  if (d.docstatus === 0) { frm.set_value('contingencia', c.metasil_contingencia || 0); frm.set_value('disponible_antes', (c.metasil_contingencia || 0) - usado); }
  return c;
}
frappe.ui.form.on('Consumo de Contingencia', {
  setup(frm) {
    frm.set_query('ot', () => ({ filters: { metasil_tipo_ot: 'Madre' } }));
    frm.set_query('ot_hija', () => ({ filters: { metasil_ot_madre: frm.doc.ot || '' } }));
  },
  refresh(frm) {
    if (frm.doc.docstatus === 0) { cont_disponible(frm); frm.set_intro('La contingencia vive solo en la OT madre. Se consume contra una desviación documentada y el monto pasa a la partida de control y fase donde ocurrió.', 'blue'); }
    frm.toggle_reqd('ot_hija', frm.doc.tipo === 'Ampliación de encargo a OT hija');
  },
  ot(frm) { cont_disponible(frm); },
  tipo(frm) { frm.toggle_reqd('ot_hija', frm.doc.tipo === 'Ampliación de encargo a OT hija'); },
  async validate(frm) {
    const d = frm.doc; const c = await cont_disponible(frm);
    if (c && c.metasil_tipo_ot !== 'Madre') frappe.throw('La contingencia vive solo en la OT madre (MS-PMO-PR-03 §7.3). Elige la OT madre.');
    if (!(d.monto > 0)) frappe.throw('El monto debe ser mayor que cero.');
    if (d.monto > (d.disponible_antes || 0) + 0.005) frappe.throw('El monto pasa la contingencia disponible (' + format_currency(d.disponible_antes || 0) + ').');
    if (d.tipo === 'Ampliación de encargo a OT hija' && !d.ot_hija) frappe.throw('Indica a qué OT hija se le amplía el encargo.');
  },
  before_submit(frm) { frm.doc.autorizado_por = frappe.session.user_fullname || frappe.session.user; },
  async on_submit(frm) {
    const d = frm.doc;
    try { await frappe.call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Project', reference_name: d.ot, content: 'Consumo de contingencia ' + d.name + ': ' + format_currency(d.monto) + ' a ' + d.partida_control + ' · fase ' + d.fase + (d.ot_hija ? ' (ampliación de encargo a ' + d.ot_hija + ')' : '') + '. ' + d.desviacion } }); } catch (e) { console.error(e); }
  }
});
 
