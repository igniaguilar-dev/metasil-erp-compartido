// METASIL · Parte diario de equipo (MS-PMO-PR-02-F-04) · 2026-11-17
// Operación y Espera llevan OT y fase y se cargan a la OT (partida 6.01): Operación = horas × tarifa seca; Espera = horas × tarifa × fracción de espera.
// Mantenimiento, Avería y Sin uso no llevan OT. Validaciones del formato: horómetro, operador, fase de la línea, espera ≤ jornada.
const PE_JORNADA = 8;
frappe.ui.form.on('Parte de Equipo', {
  setup(frm) {
    frm.set_query('equipo', () => ({ filters: [['item_group', 'like', '60%']] }));
    frm.set_query('fase', 'tramos', (doc, cdt, cdn) => { const r = locals[cdt][cdn]; return { filters: r.__sigla ? [['name', 'like', r.__sigla + '-%']] : [] }; });
  },
  equipo(frm) { if (!frm.doc.equipo) return; frappe.db.get_value('Item', frm.doc.equipo, ['item_name', 'metasil_familia_tarifario', 'metasil_tarifa_equipo']).then((r) => { const v = r.message || {}; frm.set_value('equipo_nombre', v.item_name); frm.set_value('familia', v.metasil_familia_tarifario || ''); frm.set_value('tarifa_hora', v.metasil_tarifa_equipo || 0); peCalc(frm); }); },
  operador(frm) { if (frm.doc.operador) frappe.db.get_value('Employee', frm.doc.operador, 'employee_name').then((r) => frm.set_value('operador_nombre', (r.message || {}).employee_name || '')); },
  tarifa_hora: peCalc, fraccion_espera: peCalc,
  validate(frm) { return peValidar(frm); }
});
frappe.ui.form.on('Tramo de Equipo', {
  hora_inicio: (frm, cdt, cdn) => peCalc(frm), hora_fin: (frm, cdt, cdn) => peCalc(frm), condicion: (frm, cdt, cdn) => { const r = locals[cdt][cdn]; if (['Mantenimiento', 'Avería', 'Sin uso'].indexOf(r.condicion) >= 0) { frappe.model.set_value(cdt, cdn, 'ot', ''); frappe.model.set_value(cdt, cdn, 'fase', ''); } peCalc(frm); },
  ot: (frm, cdt, cdn) => { const r = locals[cdt][cdn]; if (r.ot) frappe.db.get_value('Project', r.ot, 'metasil_linea').then((x) => { r.__sigla = String((x.message || {}).metasil_linea || '').split('-')[0]; }); },
  tramos_remove: (frm) => peCalc(frm)
});
function peHoras(a, b) { if (!a || !b) return 0; const t = (s) => { const p = String(s).split(':'); return (+p[0] || 0) + (+p[1] || 0) / 60 + (+p[2] || 0) / 3600; }; let h = t(b) - t(a); if (h < 0) h += 24; return Math.round(h * 100) / 100; }
function peCalc(frm) {
  const tar = flt(frm.doc.tarifa_hora), fe = flt(frm.doc.fraccion_espera || 0.5); let op = 0, es = 0, mt = 0, tot = 0;
  (frm.doc.tramos || []).forEach((r) => { r.horas = peHoras(r.hora_inicio, r.hora_fin); r.costo_soles = r.condicion === 'Operación' ? r.horas * tar : r.condicion === 'Espera' ? r.horas * tar * fe : 0; if (r.condicion === 'Operación') op += r.horas; else if (r.condicion === 'Espera') es += r.horas; else if (r.condicion === 'Mantenimiento' || r.condicion === 'Avería') mt += r.horas; tot += r.costo_soles; });
  frm.doc.horas_operacion = op; frm.doc.horas_espera = es; frm.doc.horas_mantenimiento = mt; frm.doc.total_cargo = Math.round(tot * 100) / 100;
  frm.refresh_fields();
}
async function peValidar(frm) {
  peCalc(frm); const d = frm.doc; const err = [];
  if (flt(d.horometro_fin) && flt(d.horometro_fin) < flt(d.horometro_inicio)) err.push('El horómetro final es menor que el inicial.');
  if (flt(d.horometro_fin) || flt(d.horometro_inicio)) { const dh = flt(d.horometro_fin) - flt(d.horometro_inicio); if (Math.abs(dh - flt(d.horas_operacion)) > 0.5) err.push('La diferencia del horómetro (' + dh.toFixed(2) + ' h) no cuadra con las horas de operación (' + flt(d.horas_operacion).toFixed(2) + ' h). Tolerancia 0,5 h.'); }
  if (flt(d.horas_operacion) > 0 && !d.operador) err.push('La operación exige el operador.');
  if (flt(d.horas_espera) > PE_JORNADA) err.push('La espera del día (' + flt(d.horas_espera) + ' h) supera la jornada de ' + PE_JORNADA + ' h.');
  const tot = (d.tramos || []).reduce((s, r) => s + flt(r.horas), 0); if (tot > 24) err.push('Los tramos suman más de 24 h.');
  const lin = {};
  for (const r of (d.tramos || [])) {
    const n = 'Tramo ' + r.idx;
    if (r.condicion === 'Operación' || r.condicion === 'Espera') {
      if (!r.ot || !r.fase) { err.push(n + ': ' + r.condicion + ' lleva OT y fase.'); continue; }
      if (!lin[r.ot]) { const x = await frappe.db.get_value('Project', r.ot, 'metasil_linea'); lin[r.ot] = String((x.message || {}).metasil_linea || '').split('-')[0]; }
      if (lin[r.ot] && String(r.fase).indexOf(lin[r.ot] + '-') !== 0) err.push(n + ': la fase ' + r.fase + ' no es de la línea ' + lin[r.ot] + ' de la OT.');
    } else if (r.ot || r.fase) err.push(n + ': ' + r.condicion + ' no lleva OT ni fase (no se carga a la orden).');
  }
  if (err.length) { frappe.msgprint({ title: 'Revisa el parte de equipo', indicator: 'red', message: err.join('<br>') }); frappe.validated = false; }
}
