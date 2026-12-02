// METASIL · Condición de pago en la orden de compra (2026-11-16)
// Propone la condición habitual del proveedor y la enlaza a la condición de pago del ERP (vencimientos).
frappe.ui.form.on('Purchase Order', {
  onload(frm) { if (frm.is_new() && frm.doc.supplier && !frm.doc.metasil_condicion_pago) metasilCondProveedor(frm); },
  supplier(frm) { metasilCondProveedor(frm); },
  metasil_condicion_pago(frm) { metasilCondSync(frm); },
  payment_terms_template(frm) { setTimeout(() => { const v = frm.doc.metasil_condicion_pago; if (v && v.indexOf('Otro') !== 0 && !frm.doc.payment_terms_template) metasilCondSync(frm); }, 300); },
  validate(frm) { return metasilCondSync(frm); }
});
function metasilCondProveedor(frm) {
  if (!frm.doc.supplier) return;
  frappe.db.get_value('Supplier', frm.doc.supplier, 'metasil_condicion_pago').then((r) => {
    const v = r && r.message && r.message.metasil_condicion_pago;
    if (v && v !== frm.doc.metasil_condicion_pago) frm.set_value('metasil_condicion_pago', v);
    else setTimeout(() => metasilCondSync(frm), 1200);
  });
  setTimeout(() => metasilCondSync(frm), 1500);
}
function metasilCondSync(frm) {
  const v = frm.doc.metasil_condicion_pago;
  if (!v || v.indexOf('Otro') === 0) { return frm.doc.payment_terms_template ? frm.set_value('payment_terms_template', '') : Promise.resolve(); }
  if (frm.doc.payment_terms_template === v) return Promise.resolve();
  return frappe.db.exists('Payment Terms Template', v).then((ok) => { if (ok && frm.doc.payment_terms_template !== v) return frm.set_value('payment_terms_template', v); });
}
