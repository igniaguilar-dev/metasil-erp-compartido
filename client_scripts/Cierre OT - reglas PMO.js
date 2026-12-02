// METASIL · Ficha e informe de cierre (MS-PMO-PR-01-F-06 y F-07) · 2026-11-17
async function ciLiq(frm) { const d = frm.doc; if (!d.liquidacion) return; const l = (await frappe.call({ method: 'frappe.client.get', args: { doctype: 'Liquidacion OT', name: d.liquidacion } })).message || {};
  d.venta_real = l.venta_real; d.costo_real = l.costo_real; d.resultado_real = l.resultado_real; d.margen_real = l.margen_real; frm.__liqOk = l.docstatus === 1;
  if (!d.tipo && l.documento_cierre) d.tipo = String(l.documento_cierre).indexOf('completo') >= 0 ? 'Informe de cierre completo' : String(l.documento_cierre).indexOf('Informe') >= 0 ? 'Informe de cierre' : 'Ficha de cierre'; frm.__docEsperado = l.documento_cierre;
  if (!(d.desvios || []).length) { const n = d.tipo === 'Ficha de cierre' ? 3 : 5; const ps = (l.partidas || []).slice(); const sob = ps.filter((p) => flt(p.desvio) < 0).sort((a, b) => flt(a.desvio) - flt(b.desvio)).slice(0, n); const aho = ps.filter((p) => flt(p.desvio) > 0).sort((a, b) => flt(b.desvio) - flt(a.desvio)).slice(0, n); d.desvios = []; sob.concat(aho).forEach((p) => frm.add_child('desvios', { partida: p.partida, tipo: flt(p.desvio) < 0 ? 'Sobrecosto' : 'Ahorro', monto: p.desvio, causa: p.exige_explicacion ? p.explicacion : 'dentro de la tolerancia' })); }
  frm.refresh_fields(); }
function ciCalc(frm) { const d = frm.doc; const hh = flt(d.hh_trabajadas); d.indice_frecuencia = hh ? cint(d.accidentes_incapacitantes) * 1e6 / hh : 0; d.indice_severidad = hh ? cint(d.dias_perdidos) * 1e6 / hh : 0; d.indice_accidentabilidad = d.indice_frecuencia * d.indice_severidad / 1000; frm.refresh_fields(); }
frappe.ui.form.on('Cierre OT', { liquidacion: ciLiq, refresh(frm) { if (frm.doc.liquidacion) ciLiq(frm); }, hh_trabajadas: ciCalc, accidentes_incapacitantes: ciCalc, dias_perdidos: ciCalc,
  async validate(frm) { await ciLiq(frm); ciCalc(frm); const d = frm.doc; const e = [], a = []; const len = (x) => String(x || '').trim().length;
    if (!frm.__liqOk) e.push('Sin liquidación aprobada por la Gerencia General no se emite el documento de cierre.');
    if (frm.__docEsperado && String(frm.__docEsperado).indexOf(d.tipo === 'Ficha de cierre' ? 'Ficha' : d.tipo === 'Informe de cierre' ? 'Informe de cierre (' : 'completo') < 0) a.push('Por la venta corresponde: ' + frm.__docEsperado);
    if (len(d.que_funciono) < 15 || len(d.que_no_funciono) < 15) e.push('Qué funcionó y qué no: al menos 15 caracteres cada uno.');
    const nl = (d.lecciones || []).length;
    if (d.tipo === 'Ficha de cierre' && nl > 3) e.push('La ficha lleva hasta tres lecciones.');
    if (d.tipo !== 'Ficha de cierre') { if (len(d.resumen_ejecutivo) < 150) e.push('Resumen ejecutivo: mínimo 150 caracteres.'); if (len(d.alcance) < 50) e.push('Alcance: mínimo 50 caracteres.'); if (len(d.conclusiones) < 100) e.push('Conclusiones: mínimo 100 caracteres.'); if ((d.hitos || []).some((h) => !h.planificada || !h.real)) e.push('Cada hito lleva fecha planificada y real.'); if (!flt(d.hh_trabajadas)) e.push('SSOMA: HH trabajadas mayores que cero.'); }
    if (d.tipo === 'Informe de cierre completo') { if (nl < 3) e.push('El informe completo lleva al menos tres lecciones.'); if (!d.sesion_lecciones_fecha || !d.sesion_participantes) e.push('Informe completo: fecha y participantes de la sesión de lecciones.'); }
    if (cint(d.punch_list_abierto) || cint(d.no_conformidades_abiertas)) a.push('Hay punch list o no conformidades abiertas');
    d.controles = e.concat(a).join('\n');
    if (e.length) { frappe.msgprint({ title: 'Revisa el documento de cierre', indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } else if (a.length) frappe.show_alert({ message: a.join(' · '), indicator: 'orange' }, 8); } });
