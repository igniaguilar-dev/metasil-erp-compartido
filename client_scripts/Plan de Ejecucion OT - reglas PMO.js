
const msWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
const msErr = (frm, t, e) => { if (e.length) { frappe.msgprint({ title: t, indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } };
const msAviso = (a) => { if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 12); };
frappe.ui.form.on('Plan de Ejecucion OT', {
  refresh(frm) { if (frm.doc.estado !== 'Validado por PMO' && !frm.is_new()) frm.add_custom_button('Validar plan (PMO)', async () => { await frm.set_value('estado', 'Validado por PMO'); await frm.set_value('fecha_validacion', frappe.datetime.get_today()); await frm.set_value('validado_por', frappe.session.user); await frm.save(); }); },
  fecha_apertura(frm) { if (frm.doc.fecha_apertura) frm.set_value('fecha_limite_validacion', msWorkday(frm.doc.fecha_apertura, 10)); },
  validate(frm) { const d = frm.doc; const e = [], a = []; const hoy = frappe.datetime.get_today();
    if (d.fecha_apertura) d.fecha_limite_validacion = msWorkday(d.fecha_apertura, 10);
    (d.procura || []).forEach((p) => { if (p.fecha_requerida && p.plazo_entrega) p.limite_oc = frappe.datetime.add_days(p.fecha_requerida, -cint(p.plazo_entrega)); if (p.limite_oc && p.limite_oc < hoy && d.estado !== 'Validado por PMO') e.push('Procura «' + p.descripcion + '»: el límite de OC (' + p.limite_oc + ') ya pasó.'); });
    const roles = new Set((d.directorio || []).map((x) => x.rol)); ['Responsable de la orden', 'Calidad corporativa', 'SSOMA corporativo', 'Analista de la PMO', 'Interlocutor del cliente'].forEach((r) => { if (!roles.has(r)) e.push('Directorio: falta «' + r + '».'); });
    if (!(d.hitos || []).some((h) => h.tipo === 'Contractual' || h.tipo === 'De pago')) e.push('Hitos: al menos uno contractual o de pago.');
    (d.documentos || []).forEach((x) => { if (x.aplica === 'Sí') { if (!x.fecha_requerida || !x.fecha_comprometida || !x.responsable) e.push('Documento «' + x.documento + '»: fecha requerida, comprometida y responsable.'); else if (x.fecha_comprometida > x.fecha_requerida) e.push('Documento «' + x.documento + '»: la fecha comprometida pasa la requerida.'); } else if (x.aplica === 'No aplica' && !x.justificacion) a.push('Documento «' + x.documento + '» no aplica: escribe la justificación'); });
    if (d.estado === 'Validado por PMO' && d.fecha_validacion && d.fecha_limite_validacion && d.fecha_validacion > d.fecha_limite_validacion) a.push('Validado después de 10 días útiles de la apertura');
    d.controles = e.concat(a).join('\n');
    if (d.estado === 'Validado por PMO') msErr(frm, 'El plan no se puede validar', e); else msAviso(e.concat(a)); }
});
