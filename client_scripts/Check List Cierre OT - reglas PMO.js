// METASIL · Check list de cierre (MS-PMO-PR-01-F-09) · 2026-11-17
const CL_NIV = { 'Básico': 1, 'Estándar': 2, 'Completo': 3 };
function clAplica(r, d) { const a = String(r.aplica_a || ''); const lin = a.indexOf('Todas') === 0 || a.split(/[\s·]+/).indexOf(d.linea) >= 0; const niv = (CL_NIV[d.nivel] || 1) >= (CL_NIV[r.nivel_minimo] || 1); const ext = a.indexOf('solo venta externa') < 0 || d.venta === 'EXTERNA'; const mad = a.indexOf('solo madre') < 0 || d.tipo === 'Madre'; return lin && niv && ext && mad; }
function clCalc(frm) { const d = frm.doc; const e = [], a = []; const tomos = {}; let sem = 'VERDE';
  (d.items || []).forEach((r) => { r.aplica_calc = clAplica(r, d) ? 1 : 0; const ap = r.decision === 'Sí' ? true : r.decision === 'No' ? false : !!r.aplica_calc;
    if (r.aplica_calc && r.decision === 'No') { if (String(r.justificacion || '').trim().length < 10) e.push('Ítem ' + r.numero + ': no aplica con justificación de al menos 10 caracteres.'); if (r.prioridad === 'Crítica') a.push('Ítem crítico ' + r.numero + ' marcado como no aplica: aviso a la Gerencia General'); }
    if (r.completo && (!r.fecha || !r.ubicacion)) e.push('Ítem ' + r.numero + ': completo exige fecha y ubicación en el expediente.');
    if (r.fecha && d.fecha_revision && r.fecha > d.fecha_revision) e.push('Ítem ' + r.numero + ': la fecha pasa la de revisión.');
    r.estado = !ap ? 'No aplica' : r.completo ? 'Completo' : 'Pendiente';
    const t = tomos[r.tomo] || (tomos[r.tomo] = { s: 'VERDE', p: 0, c: 0 }); if (ap) { if (r.completo) t.c++; else { t.p++; if (r.prioridad === 'Crítica') t.s = 'ROJO'; else if (t.s !== 'ROJO') t.s = 'ÁMBAR'; } } });
  Object.values(tomos).forEach((t) => { if (t.s === 'ROJO') sem = 'ROJO'; else if (t.s === 'ÁMBAR' && sem !== 'ROJO') sem = 'ÁMBAR'; });
  d.semaforo = sem; d.resumen = Object.keys(tomos).sort().map((k) => 'Tomo ' + k + ': ' + tomos[k].s + ' · ' + tomos[k].c + ' completos · ' + tomos[k].p + ' pendientes').join('\n');
  if (d.archivado && sem !== 'VERDE') e.push('No se archiva con el semáforo en ' + sem + '.'); if (d.archivado && !d.ubicacion_expediente) e.push('Archivado exige la ubicación del expediente.');
  frm.refresh_fields(); return { e: e, a: a }; }
frappe.ui.form.on('Check List Cierre OT', { refresh: clCalc, archivado: clCalc, validate(frm) { const r = clCalc(frm); if (r.e.length) { frappe.msgprint({ title: 'Revisa el check list', indicator: 'red', message: r.e.join('<br>') }); frappe.validated = false; } else if (r.a.length) frappe.show_alert({ message: r.a.join(' · '), indicator: 'orange' }, 8); } });
frappe.ui.form.on('Check List Cierre Fila', { decision: (frm) => clCalc(frm), completo: (frm) => clCalc(frm) });
