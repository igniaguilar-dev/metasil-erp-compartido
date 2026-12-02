
const msWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
const msErr = (frm, t, e) => { if (e.length) { frappe.msgprint({ title: t, indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } };
const msAviso = (a) => { if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 12); };
frappe.ui.form.on('Reporte Diario de Campo', {
  validate(frm) { const d = frm.doc; const e = [], a = [];
    let hh = 0; (d.personal || []).forEach((p) => { p.hh = flt(p.cantidad) * flt(p.horas); hh += p.hh; }); d.hh_total = hh;
    const nums = new Set((d.interferencias || []).map((i) => i.numero));
    (d.equipos || []).forEach((q) => { if (flt(q.horas_espera) > 0 && !nums.has(q.interferencia)) e.push('Equipo ' + (q.equipo || q.idx) + ': toda espera referencia una interferencia registrada (N°).'); });
    (d.interferencias || []).forEach((i) => { if (i.responsable === 'Cliente' && !i.documento_comunicacion) e.push('Interferencia ' + i.numero + ' atribuible al cliente: documento de comunicación el mismo día.'); if (i.responsable === 'Cliente' && i.genera_oc === 'Por decidir') a.push('Interferencia ' + i.numero + ': decidir si genera orden de cambio'); });
    (d.instrucciones || []).forEach((i) => { if (!i.documento && !i.confirmada) a.push('Instrucción sin documento: confirmarla por escrito en 24 h'); });
    (d.trabajos || []).forEach((t) => { if (t.estado_calidad === 'Liberado' && !t.protocolo) e.push('Trabajo «' + t.descripcion + '» liberado sin protocolo.'); });
    (d.eventos || []).forEach((v) => { if (!v.reportado) e.push('Evento SSOMA «' + v.descripcion + '»: se reporta el mismo día (indica la hora).'); });
    msErr(frm, 'Revisa el reporte diario', e); msAviso(a); }
});
