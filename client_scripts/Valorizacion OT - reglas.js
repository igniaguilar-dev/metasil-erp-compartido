// METASIL · Valorización de avance (MS-PMO-PR-02-F-08) · 2026-11-17
function valCalc(frm) {
  const d = frm.doc; let cdp = 0, cda = 0; const e = [];
  (d.items || []).forEach((r) => { r.parcial = flt(r.metrado) * flt(r.pu); r.acumulado = flt(r.anterior) + flt(r.presente); r.monto_presente = flt(r.presente) * flt(r.pu); r.monto_acumulado = r.acumulado * flt(r.pu); cdp += r.monto_presente; cda += r.monto_acumulado;
    if (flt(r.presente) < 0) e.push('Ítem ' + r.codigo + ': el presente no puede ser negativo.'); if (r.acumulado > flt(r.metrado) + 1e-6) e.push('Ítem ' + r.codigo + ': el acumulado (' + r.acumulado + ') pasa lo contratado (' + r.metrado + '); el exceso va por orden de cambio.'); });
  let cam = 0; (d.cambios || []).forEach((c) => { c.monto_acumulado = flt(c.venta) * Math.min(100, Math.max(0, flt(c.fraccion))) / 100; cam += c.monto_acumulado; });
  const cd = flt(d.cd_contratado) || 1; const ggp = cdp * flt(d.gg_contratado) / cd, utp = cdp * flt(d.ut_contratada) / cd;
  d.cd_presente = cdp; d.gg_presente = ggp; d.ut_presente = utp;
  const camAnt = flt(frm.__camAnt || 0); d.cambios_presente = cam - camAnt;
  d.neta_presente = cdp + ggp + utp + d.cambios_presente - flt(d.deducciones);
  const ggA = cda * flt(d.gg_contratado) / cd, utA = cda * flt(d.ut_contratada) / cd; d.neta_acumulada = cda + ggA + utA + cam - flt(d.deducciones);
  d.amortizacion = flt(d.precio_contratado) ? d.neta_presente * flt(d.adelanto) / flt(d.precio_contratado) : 0; d.base_factura = d.neta_presente - d.amortizacion; d.igv = d.base_factura * 0.18; d.total_factura = d.base_factura + d.igv;
  d.diferencia_pct = flt(d.venta_vigente) ? Math.round((d.neta_acumulada - flt(d.venta_ganada)) / flt(d.venta_vigente) * 10000) / 100 : 0;
  frm.refresh_fields(); return e;
}
frappe.ui.form.on('Valorizacion OT', { refresh(frm) { if (frm.doc.docstatus === 0) valCalc(frm); }, deducciones: valCalc, adelanto: valCalc,
  validate(frm) { const e = valCalc(frm); const d = frm.doc; if (Math.abs(flt(d.diferencia_pct)) > 3 && !String(d.explicacion || '').trim()) e.push('Lo valorizado se aparta más de 3 % de la venta ganada del libro: explica la diferencia.'); if (flt(d.diferencia_pct) > 0) frappe.show_alert({ message: 'Se valoriza por encima de lo ganado según el libro.', indicator: 'orange' }, 8); if (e.length) { frappe.msgprint({ title: 'Revisa la valorización', indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } } });
frappe.ui.form.on('Valorizacion Item', { presente: (frm) => valCalc(frm) });
frappe.ui.form.on('Valorizacion Cambio', { fraccion: (frm) => valCalc(frm) });
