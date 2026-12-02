// METASIL · Liquidación de la orden (MS-PMO-PR-01-F-05) · 2026-11-17
function lqCalc(frm) {
  const d = frm.doc; const e = [], a = [];
  d.costo_real = flt(d.costo_ejecutado) + flt(d.provision_garantia); d.resultado_real = flt(d.venta_real) - d.costo_real - flt(d.absorcion_real);
  d.margen_real = flt(d.venta_real) ? Math.round(d.resultado_real / flt(d.venta_real) * 10000) / 100 : 0;
  (d.partidas || []).forEach((p) => { p.desvio = flt(p.vigente) - flt(p.real); p.exige_explicacion = Math.abs(p.desvio) > 1000 && (!flt(p.vigente) || Math.abs(p.desvio) > 0.05 * Math.abs(flt(p.vigente))) ? 1 : 0; if (p.exige_explicacion) p.corrige_costeo = 1; if (p.exige_explicacion && String(p.explicacion || '').trim().length < 20) e.push('Partida ' + p.partida + ': el desvío (' + p.desvio.toFixed(2) + ') exige explicación de al menos 20 caracteres.'); });
  if (flt(d.costo_contable)) { d.conciliacion_pct = Math.round((flt(d.costo_ejecutado) - flt(d.costo_contable)) / flt(d.costo_contable) * 10000) / 100; if (Math.abs(d.conciliacion_pct) > 0.5 && !d.explicacion_conciliacion) e.push('La diferencia con la contabilidad pasa 0,5 %: explícala.'); }
  const sumV = (d.hijas || []).reduce((s, h) => s + flt(h.valor_asignado), 0), sumC = (d.hijas || []).reduce((s, h) => s + flt(h.costo_real), 0), sumR = (d.hijas || []).reduce((s, h) => s + flt(h.resultado), 0);
  const g5 = (d.partidas || []).filter((p) => String(p.partida).charAt(0) === '5').reduce((s, p) => s + flt(p.real), 0);
  if ((d.hijas || []).length) { d.diferencia_g5 = g5 - sumV; d.consolidado_costo = d.costo_real - g5 + sumC; d.consolidado_resultado = d.resultado_real + sumR; if (Math.abs(d.diferencia_g5) > 1) e.push('El grupo 5 real de la madre no iguala la suma del valor asignado de las hijas (diferencia ' + d.diferencia_g5.toFixed(2) + ').'); (d.hijas || []).forEach((h) => { if (!h.liquidacion) e.push('La hija ' + h.ot_hija + ' no está liquidada (las hijas se liquidan antes que la madre).'); }); }
  if (flt(d.fondo_garantia) > 0 && !d.fondo_devolucion) e.push('Fondo de garantía sin fecha de devolución.');
  if (flt(d.margen_real) / 100 < flt(d.utilidad_minima) / 100) a.push('Margen real bajo la utilidad mínima de la línea: va al informe de cierre');
  if (flt(d.por_cobrar) > 0) a.push('Hay saldo por cobrar: Adm. y Finanzas sigue la cobranza');
  d.controles = e.concat(a).join('\n'); frm.refresh_fields(); return { e: e, a: a };
}
frappe.ui.form.on('Liquidacion OT', { refresh(frm) { if (frm.doc.docstatus === 0) lqCalc(frm); }, provision_garantia: lqCalc, costo_contable: lqCalc, fondo_garantia: lqCalc,
  validate(frm) { const r = lqCalc(frm); if (r.a.length) frappe.show_alert({ message: r.a.join(' · '), indicator: 'orange' }, 8); },
  before_submit(frm) { const r = lqCalc(frm); const d = frm.doc; const e = r.e.slice();
    if (d.estado !== 'Aprobada (GG)' || !d.fecha_aprobacion_gg) e.push('La aprueba la Gerencia General: estado «Aprobada (GG)» con fecha.');
    (d.requisitos || []).forEach((q) => { if (q.cumple !== 'Cumple' && q.cumple !== 'No aplica') e.push('Requisito pendiente: ' + q.requisito); });
    if (e.length) { frappe.msgprint({ title: 'No se puede aprobar la liquidación', indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } },
  async on_submit(frm) { const d = frm.doc;
    for (const p of (d.partidas || []).filter((x) => x.corrige_costeo)) { try { await frappe.db.insert({ doctype: 'Desvio de Costeo', ot: d.ot, liquidacion: d.name, partida: p.partida, desvio: p.desvio, causa: p.explicacion || '' }); } catch (x) {} }
    await frappe.db.set_value('Project', d.ot, 'metasil_estado_pmo', 'Cerrada');
    frappe.show_alert({ message: 'OT cerrada en el tablero. Los desvíos que corrigen el costeo pasaron a Oficina Técnica (F-08).', indicator: 'green' }, 10); } });
frappe.ui.form.on('Liquidacion Partida', { real: (frm) => lqCalc(frm), explicacion: (frm) => lqCalc(frm) });
