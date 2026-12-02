
const msWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
const msErr = (frm, t, e) => { if (e.length) { frappe.msgprint({ title: t, indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } };
const msAviso = (a) => { if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 12); };
frappe.ui.form.on('Reporte Semanal OT', {
  validate(frm) { const d = frm.doc; const e = [], a = [];
    const ej = (d.actividades || []).filter((x) => x.semana !== 'Siguiente');
    ej.forEach((x) => { x.cumplida = flt(x.ejecutado) >= flt(x.programado) && flt(x.programado) > 0 ? 1 : 0; if (!x.cumplida && flt(x.programado) > 0 && !x.causa) e.push('«' + x.actividad + '» no se cumplió: elige la causa.'); });
    const prog = ej.filter((x) => flt(x.programado) > 0).length; d.ppc = prog ? Math.round(ej.filter((x) => x.cumplida).length / prog * 10000) / 100 : 0;
    if (d.semaforo && d.semaforo !== 'VERDE' && (!d.causa || !d.accion || !d.responsable_accion || !d.fecha_accion)) e.push('Semáforo ' + d.semaforo + ': causa, acción, responsable y fecha son obligatorios.');
    if (d.limite_emision && d.fecha_emision > d.limite_emision) a.push('Emitido después del primer día útil tras el corte');
    (d.actividades || []).filter((x) => x.semana === 'Siguiente' && x.restriccion).forEach((x) => a.push('«' + x.actividad + '» está ligada a la restricción ' + x.restriccion + ': verifica que esté liberada'));
    msErr(frm, 'Revisa el reporte semanal', e); msAviso(a); }
});
