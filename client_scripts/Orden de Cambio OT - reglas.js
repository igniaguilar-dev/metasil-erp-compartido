// Orden de cambio: la línea base solo cambia con orden de cambio aceptada por el cliente y autorizada por Gerencia General; queda una versión nueva y la anterior no se borra (MS-PMO-PR-03 §6.4)
async function oc_base(frm) {
  const d = frm.doc; if (!d.ot || d.docstatus !== 0) return;
  const m = await frappe.db.get_list('Presupuesto META', { filters: [['ot', '=', d.ot], ['docstatus', '=', 1]], fields: ['name', 'version'], order_by: 'version desc', limit: 1 });
  frm.set_value('meta_base', m.length ? m[0].name : null);
}
function oc_total(frm) { frm.set_value('total_variacion', (frm.doc.lineas || []).reduce((t, x) => t + (x.monto || 0), 0)); }
frappe.ui.form.on('Orden de Cambio OT', {
  setup(frm) {
    frm.set_query('item_ot', 'lineas', () => ({ filters: { ot: frm.doc.ot || '' } }));
  },
  refresh(frm) {
    if (frm.doc.docstatus === 0) { oc_base(frm); frm.set_intro('Al autorizarla Gerencia General (Validar), se crea una versión nueva del Presupuesto META con estas variaciones. La versión anterior se conserva.', 'blue'); }
    if (frm.doc.meta_nueva) frm.add_custom_button('Ver META nueva versión', () => frappe.set_route('Form', 'Presupuesto META', frm.doc.meta_nueva));
  },
  ot(frm) { oc_base(frm); },
  validate(frm) {
    oc_total(frm);
    if (!(frm.doc.lineas || []).length) frappe.throw('Indica en qué partidas y fases cambia la línea base.');
    if (!frm.doc.meta_base) frappe.throw('La OT no tiene Presupuesto META aprobado.');
  },
  before_submit(frm) {
    if (!(frappe.user.has_role('Gerencia General') || frappe.user.has_role('System Manager'))) frappe.throw('La orden de cambio la autoriza Gerencia General.');
    frm.doc.autorizado_por = frappe.session.user_fullname || frappe.session.user;
  },
  async on_submit(frm) {
    const d = frm.doc;
    try {
      const b = (await frappe.call('frappe.client.get', { doctype: 'Presupuesto META', name: d.meta_base })).message;
      const L = (b.lineas || []).map((l) => ({ item_ot: l.item_ot, fase: l.fase, partida: l.partida, descripcion: l.descripcion, moneda: l.moneda, monto_meta: l.monto_meta }));
      (d.lineas || []).forEach((x) => {
        const k = L.find((l) => (l.item_ot || '') === (x.item_ot || '') && l.fase === x.fase && l.partida === x.partida);
        if (k) k.monto_meta = Math.round(((k.monto_meta || 0) + (x.monto || 0)) * 100) / 100;
        else L.push({ item_ot: x.item_ot || null, fase: x.fase, partida: x.partida, descripcion: (x.descripcion || 'Orden de cambio ' + d.numero_cliente).slice(0, 140), moneda: b.moneda, monto_meta: x.monto });
      });
      const nueva = { doctype: 'Presupuesto META', naming_series: b.naming_series, ot: b.ot, ot_codigo: b.ot_codigo, cliente: b.cliente, propuesta: b.propuesta, cotizacion: b.cotizacion, moneda: b.moneda, version: (b.version || 1) + 1, fecha: frappe.datetime.get_today(), lineas: L };
      const ins = (await frappe.call('frappe.client.insert', { doc: nueva })).message;
      const sub = (await frappe.call('frappe.client.submit', { doc: ins })).message;
      await frappe.call('frappe.client.set_value', { doctype: 'Orden de Cambio OT', name: d.name, fieldname: 'meta_nueva', value: sub.name });
      await frappe.call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Project', reference_name: d.ot, content: 'Orden de cambio ' + d.name + ' (cliente: ' + d.numero_cliente + ') autorizada. Línea base: ' + d.meta_base + ' → ' + sub.name + ' (v' + sub.version + '), variación ' + format_currency(d.total_variacion) + '.' } });
      frappe.msgprint({ title: 'Línea base actualizada', indicator: 'green', message: 'Se creó ' + sub.name + ' (versión ' + sub.version + '). ' + d.meta_base + ' se conserva como versión anterior.' });
      frm.reload_doc();
    } catch (e) { frappe.msgprint('La orden se autorizó, pero no se pudo crear la nueva versión del META: ' + (e.message || e) + '. Avísale al administrador.'); }
  }
});
frappe.ui.form.on('Orden de Cambio Linea', { monto(frm) { oc_total(frm); }, lineas_remove(frm) { oc_total(frm); } });
 
