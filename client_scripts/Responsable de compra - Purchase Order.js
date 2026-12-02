// METASIL · Responsable de la compra (2026-11-16)
// Regla: solo un comprador (usuario con «Es comprador» y rol de compras) crea órdenes de compra,
// y el responsable es siempre quien la crea. El campo no se puede cambiar.
frappe.ui.form.on('Purchase Order', {
  onload(frm) { if (frm.is_new()) metasilResp(frm, false); },
  refresh(frm) { if (frm.is_new()) metasilResp(frm, true); },
  validate(frm) { if (frm.is_new()) return metasilResp(frm, true, true); }
});
async function metasilResp(frm, avisar, bloquear) {
  const r = await frappe.db.get_value('User', frappe.session.user, 'metasil_es_comprador');
  const ok = !!(r && r.message && r.message.metasil_es_comprador);
  if (!ok) {
    const msg = 'Solo los compradores pueden crear órdenes de compra. Tu usuario no está marcado como comprador; pide a Logística que la genere o que te habilite.';
    if (bloquear) { frappe.validated = false; frappe.throw({ title: 'No puedes crear órdenes de compra', message: msg }); }
    if (avisar && !frm.__metasilAviso) { frm.__metasilAviso = 1; frm.dashboard.set_headline_alert('<div class="text-danger">' + msg + '</div>'); }
    return;
  }
  if (frm.doc.metasil_responsable !== frappe.session.user) return frm.set_value('metasil_responsable', frappe.session.user);
}
