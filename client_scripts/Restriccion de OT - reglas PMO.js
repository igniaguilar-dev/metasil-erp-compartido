
const msWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
const msErr = (frm, t, e) => { if (e.length) { frappe.msgprint({ title: t, indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } };
const msAviso = (a) => { if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 12); };
frappe.ui.form.on('Restriccion de OT', {
  onload(frm) { frm.__vig = frm.doc.comprometida_vigente; frm.toggle_enable('comprometida_original', frm.is_new()); },
  refresh(frm) { frm.toggle_enable('comprometida_original', frm.is_new()); },
  validate(frm) { const d = frm.doc; const e = [];
    if (!d.comprometida_vigente) d.comprometida_vigente = d.comprometida_original;
    if (!frm.is_new() && frm.__vig && d.comprometida_vigente !== frm.__vig) d.veces_reprogramada = (d.veces_reprogramada || 0) + 1;
    if (d.comprometida_vigente !== d.comprometida_original && !d.veces_reprogramada) d.veces_reprogramada = 1;
    if (d.parte === 'Cliente' && !d.fecha_liberacion && d.comprometida_vigente && d.comprometida_vigente < frappe.datetime.get_today() && !d.comunicacion_escrita) e.push('Restricción del cliente vencida: la comunicación escrita al cliente es obligatoria.');
    msErr(frm, 'Revisa la restricción', e); },
  after_save(frm) { frm.__vig = frm.doc.comprometida_vigente; }
});
