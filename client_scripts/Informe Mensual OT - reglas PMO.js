
const msWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
const msErr = (frm, t, e) => { if (e.length) { frappe.msgprint({ title: t, indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } };
const msAviso = (a) => { if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 12); };
frappe.ui.form.on('Informe Mensual OT', {
  validate(frm) { const d = frm.doc; const e = [], a = [];
    (d.fases || []).forEach((x) => { if ((x.semaforo === 'ROJO' || x.semaforo === 'AMARILLO') && (String(x.analisis || '').trim().length < 20 || !x.responsable)) e.push('Fase ' + x.fase + ' en ' + x.semaforo + ': análisis (mínimo 20 caracteres) y responsable.'); });
    if (d.semaforo === 'ROJO' && !d.plan_recuperacion) e.push('Orden en rojo: indica el plan de recuperación.');
    const um = 6; if ((d.semaforo === 'ROJO' || flt(d.margen) < um || flt(d.cont_consumida) >= 50) && !(d.decisiones || []).length) e.push('Orden en rojo, margen bajo el mínimo o contingencia consumida ≥ 50 %: pide al menos una decisión a Gerencia General.');
    if (d.limite_emision && d.fecha_emision > d.limite_emision) a.push('Emitido después de 7 días útiles del fin de mes');
    msErr(frm, 'Revisa el informe mensual', e); msAviso(a); }
});
