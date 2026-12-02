// METASIL · Orden de cambio (MS-PMO-PR-01-F-04, decisión 40) · 2026-11-17
// Venta asignada por línea de costo, absorción a la tasa del META, resultado y margen; quién valoriza y quién aprueba; bloqueos del formato.
const OCF_LIM_USD = 50000, OCF_LIM_PCT = 0.10, OCF_LIM_OTEC = 20000;
async function ocfCtx(frm) {
  const d = frm.doc; if (!d.ot) return null;
  if (frm.__ocf && frm.__ocf.ot === d.ot) return frm.__ocf;
  const pj = (await frappe.db.get_value('Project', d.ot, ['metasil_propuesta', 'metasil_tipo_ot'])).message || {};
  let P = {}; if (pj.metasil_propuesta) { const r = await frappe.call({ method: 'frappe.client.get', args: { doctype: 'Propuesta', name: pj.metasil_propuesta } }); P = r.message || {}; }
  const lb = new Set((P.linea_base || []).filter((x) => pj.metasil_tipo_ot !== 'Hija' ? x.cotizacion === 'MADRE' : x.cotizacion !== 'MADRE').map((x) => String(x.partida) + '|' + x.fase));
  frm.__ocf = { ot: d.ot, venta0: flt(P.precio_sin_igv) || flt(P.precio_final), abs0: flt(P.absorcion), utMin: flt(P.utilidad_min) / 100, fx: P.moneda === 'S/' ? flt(P.tipo_cambio) || 1 : 1, lb: lb };
  return frm.__ocf;
}
const ocfPK = (p) => { p = String(p || ''); return /^\d{4}$/.test(p) ? p.charAt(0) + '.' + p.slice(2) : p; };
async function ocfCalc(frm) {
  const d = frm.doc; const c = await ocfCtx(frm); if (!c) return;
  const costo = (d.lineas || []).reduce((s, x) => s + flt(x.monto), 0); const venta = flt(d.venta_adicional);
  let nueva = false;
  (d.lineas || []).forEach((x) => { x.venta_asignada = costo ? venta * flt(x.monto) / costo : 0; x.partida_nueva = c.lb.size && x.partida && x.fase && !c.lb.has(ocfPK(x.partida) + '|' + x.fase) ? 1 : 0; if (x.partida_nueva) nueva = true; });
  const abs = c.venta0 ? venta * c.abs0 / c.venta0 : 0; const res = venta - costo - abs; const mg = venta ? res / venta : 0;
  d.costo_cambio = costo; d.absorcion_cambio = abs; d.resultado_cambio = res; d.margen_cambio = venta ? Math.round(mg * 10000) / 100 : 0;
  d.valoriza = (nueva || Math.abs(costo) > OCF_LIM_OTEC * c.fx) ? 'Oficina Técnica' : 'La línea responsable, con precios del META';
  const lim = Math.min(OCF_LIM_USD * c.fx, OCF_LIM_PCT * c.venta0);
  const gg = Math.abs(venta) > lim || (venta > 0 && mg < c.utMin);
  d.nivel_aprobacion = gg ? 'Gerencia General' : 'Gerencia o jefatura de la línea, con la PMO';
  const avisos = []; if (venta > 0 && mg < c.utMin) avisos.push('El margen del cambio (' + (mg * 100).toFixed(1) + ' %) está bajo la utilidad mínima de la línea (' + (c.utMin * 100).toFixed(0) + ' %): aprueba Gerencia General.');
  if (nueva) avisos.push('Trae partidas o fases que el META no tiene: valoriza Oficina Técnica.');
  d.control_f04 = avisos.join('\n');
  frm.refresh_fields();
}
frappe.ui.form.on('Orden de Cambio OT', {
  refresh(frm) { if (frm.doc.docstatus === 0) ocfCalc(frm); },
  ot(frm) { frm.__ocf = null; ocfCalc(frm); }, venta_adicional: ocfCalc, tipo_cambio: ocfCalc,
  validate(frm) { return ocfCalc(frm); },
  async before_submit(frm) {
    await ocfCalc(frm); const d = frm.doc; const e = [];
    if (d.estado_cambio !== 'Aprobada') e.push('Para validar, el estado debe ser «Aprobada».');
    if (!d.documento_cliente || !d.fecha_aceptacion) e.push('Sin aceptación escrita del cliente (documento y fecha) no se aprueba ni se ejecuta el adicional.');
    if (!d.aprobacion_interna_nombre || !d.aprobacion_interna_fecha) e.push('Falta el nombre y la fecha de la aprobación interna (' + (d.nivel_aprobacion || '') + ').');
    const v = flt(d.venta_adicional);
    if (d.tipo_cambio === 'Adicional' && v <= 0) e.push('Un adicional tiene venta positiva.');
    if (d.tipo_cambio === 'Deductivo' && v >= 0) e.push('Un deductivo tiene venta negativa (cantidades negativas).');
    if (d.tipo_cambio === 'Sin costo' && v !== 0) e.push('Un cambio sin costo no tiene venta.');
    if (d.origen === 'Cliente' && !d.documento_cliente) e.push('Origen Cliente exige el documento del cliente.');
    if (d.inicio_ejecucion && d.fecha_aceptacion && d.inicio_ejecucion < d.fecha_aceptacion) e.push('La ejecución empezó antes de la aceptación del cliente.');
    if ((d.lineas || []).some((x) => flt(x.monto) && !flt(x.venta_asignada) && v)) e.push('Cada línea con costo debe tener venta asignada.');
    if (e.length) { frappe.msgprint({ title: 'No se puede aprobar la orden de cambio', indicator: 'red', message: e.join('<br>') }); frappe.validated = false; }
  }
});
frappe.ui.form.on('Orden de Cambio Linea', { monto: (frm) => ocfCalc(frm), partida: (frm) => ocfCalc(frm), fase: (frm) => ocfCalc(frm), lineas_remove: (frm) => ocfCalc(frm) });
