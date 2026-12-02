
const msWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
const msErr = (frm, t, e) => { if (e.length) { frappe.msgprint({ title: t, indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } };
const msAviso = (a) => { if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 12); };
frappe.ui.form.on('Plan de Recuperacion OT', {
  async validate(frm) { const d = frm.doc; const e = [], a = [];
    const ac = d.acciones || []; const ah = ac.reduce((s, x) => s + flt(x.ahorro), 0), co = ac.reduce((s, x) => s + flt(x.costo), 0), cc = ac.filter((x) => x.con_contingencia).reduce((s, x) => s + flt(x.costo), 0);
    d.eac_con_acciones = flt(d.eac) - ah + co; d.resultado_con_acciones = flt(d.resultado) + ah - co; d.contingencia_usada = cc;
    const vv = flt(d.venta_vigente); d.margen_con_acciones = vv ? Math.round(d.resultado_con_acciones / vv * 10000) / 100 : 0;
    let um = 0.06; try { const pj = (await frappe.db.get_value('Project', d.ot, 'metasil_propuesta')).message || {}; if (pj.metasil_propuesta) um = flt(((await frappe.db.get_value('Propuesta', pj.metasil_propuesta, 'utilidad_min')).message || {}).utilidad_min) / 100 || um; } catch (x) {}
    d.decide = cc > 0 || d.margen_con_acciones / 100 < um ? 'Gerencia General' : 'Gerencia o jefatura de la línea, con la PMO (informa a GG)';
    (d.causas || []).forEach((c, i) => { if (/^(mayor consumo|ajuste)$/i.test(String(c.por_que || '').trim())) e.push('Causa ' + (i + 1) + ': «' + c.por_que + '» no es una causa; explica por qué pasó.'); if (!ac.some((x) => cint(x.causa_n) === i + 1)) e.push('Causa ' + (i + 1) + ' sin acción.'); });
    ac.forEach((x) => { if (!flt(x.ahorro) && !cint(x.dias)) e.push('Acción «' + x.accion + '»: sin ahorro ni días no es acción.'); if (x.inicio && x.compromiso && x.inicio > x.compromiso) e.push('Acción «' + x.accion + '»: inicio posterior al compromiso.'); });
    if (flt(d.reclamo_monto) > 0 && !d.reclamo_oc) e.push('El reclamo con monto exige el N° de orden de cambio.');
    if (!(d.causas || []).length) e.push('Registra al menos una causa.');
    if (d.limite_presentacion && d.fecha_presentacion > d.limite_presentacion) a.push('Presentado después de 5 días del corte');
    msErr(frm, 'Revisa el plan de recuperación', e); msAviso(a); }
});
