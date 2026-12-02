// METASIL · Rendimientos reales (MS-PMO-PR-01-F-08) · 2026-11-17
function rrCalc(frm) { const d = frm.doc; d.rendimiento_real = flt(d.cantidad) ? flt(d.hh_reales) / flt(d.cantidad) : 0; d.desvio = flt(d.hh_apu) ? Math.round((d.rendimiento_real / flt(d.hh_apu) - 1) * 10000) / 100 : 0; frm.refresh_fields(); }
frappe.ui.form.on('Rendimiento Real', { cantidad: rrCalc, hh_reales: rrCalc, hh_apu: rrCalc, validate(frm) { rrCalc(frm); const d = frm.doc; const e = [];
  if (Math.abs(flt(d.desvio)) > 10 && (!d.condiciones || !d.causa)) e.push('Desvío mayor al 10 %: escribe las condiciones (altitud, clima, turno, frente) y la causa.');
  if (d.revision && d.revision !== 'Por revisar' && (!d.revisado_por || !d.fecha_revision)) e.push('La revisión de Oficina Técnica lleva responsable y fecha.');
  if (d.revision === 'Adoptado en parte' && (!flt(d.valor_adoptado) || !d.apu_cambia)) e.push('Adoptado en parte: valor adoptado y APU o recurso que cambia.');
  if (e.length) { frappe.msgprint({ title: 'Revisa el rendimiento', indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } } });
