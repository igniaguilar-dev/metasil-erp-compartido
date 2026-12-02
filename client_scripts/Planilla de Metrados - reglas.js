// MS-OTEC-PR-03-F-03 · Planilla de metrados: cálculo por elemento → resumen → metrado que se oferta → partidas del META
const MET_N = (x) => { const n = parseFloat(x); return (isNaN(n) || n === 0) ? null : n; }; /* en el ERP una celda numérica vacía vale 0: se trata como vacía (vale 1 en el producto) */
function met_calc(frm) {
  const d = frm.doc; const R = d.resumen || []; const und = {}; R.forEach((r) => { und[r.clave] = (r.und || '').toLowerCase(); });
  const sum = {}, cnt = {}, uDist = {};
  (d.calculo || []).forEach((c) => {
    const v = ['veces', 'largo', 'ancho', 'alto', 'factor'].map((k) => MET_N(c[k]));
    c.parcial = v.some((x) => x !== null) ? v.reduce((t, x) => t * (x === null ? 1 : x), 1) : 0;
    const uf = (c.unidad_factor || '').trim(); const u1 = uf.split('/')[0].toLowerCase();
    c.control = !c.clave ? '' : (!(c.clave in und) ? 'Clave sin partida' : (!c.plano ? 'Falta el plano' : (v.every((x) => x === null) ? 'Sin dimensiones' : ((uf && uf !== '—' && MET_N(c.factor) === null) ? 'Falta el factor' : ((uf && uf !== '—' && u1 !== und[c.clave]) ? 'Unidad distinta' : '')))));
    if (c.clave) { sum[c.clave] = (sum[c.clave] || 0) + c.parcial; cnt[c.clave] = (cnt[c.clave] || 0) + 1; if (c.control === 'Unidad distinta') uDist[c.clave] = 1; }
  });
  const um = (MET_N(d.umbral) || 5) / 100; const seen = {}; let al = 0, dist = 0;
  R.forEach((r) => {
    r.metrado_propio = Math.round((sum[r.clave] || 0) * 100) / 100; r.lineas = cnt[r.clave] || 0;
    const mc = MET_N(r.metrado_cliente); r.diferencia_pct = (mc ? (r.metrado_propio / mc - 1) * 100 : null);
    if (!r.oferta) r.oferta = d.modalidad === 'Precios unitarios' ? 'Cliente' : 'Propio';
    r.metrado_ofertado = r.oferta === 'Cliente' ? (mc || 0) : r.metrado_propio;
    r.alerta = seen[r.clave] ? 'Clave repetida' : (!r.lineas && r.oferta === 'Propio' ? 'Sin cálculo' : (uDist[r.clave] ? 'Unidad distinta en el cálculo' : ((r.diferencia_pct !== null && Math.abs(r.diferencia_pct / 100) > um) ? 'Diferencia mayor que el umbral: consultar o declarar' : ((r.oferta === 'Cliente' && !mc) ? 'Falta el metrado del cliente' : ''))));
    seen[r.clave] = 1; if (r.alerta) al++; if (Math.abs((r.metrado_ofertado || 0) - (r.metrado_propuesta || 0)) > 0.005) dist++;
  });
  d.alertas = al; d.distintas = dist; frm.refresh_field('calculo'); frm.refresh_field('resumen'); frm.refresh_field('alertas'); frm.refresh_field('distintas');
}
async function met_cargar(frm) {
  const p = (await frappe.call({ method: 'frappe.client.get', args: { doctype: 'Propuesta', name: frm.doc.propuesta } })).message;
  const prev = {}; (frm.doc.resumen || []).forEach((r) => { prev[r.clave] = r; });
  frm.clear_table('resumen');
  (p.partidas || []).forEach((x) => { const o = prev[x.clave] || {}; frm.add_child('resumen', { clave: x.clave, descripcion: (x.descripcion || '').slice(0, 140), und: x.und, metrado_cliente: o.metrado_cliente, oferta: o.oferta, metrado_propuesta: x.metrado }); });
  met_calc(frm); frappe.show_alert({ message: (p.partidas || []).length + ' partidas cargadas desde ' + p.name, indicator: 'green' });
}
frappe.ui.form.on('Planilla de Metrados', {
  async onload(frm) { if (frm.is_new() && frm.doc.propuesta && !(frm.doc.resumen || []).length) { await met_cargar(frm); } },
  async propuesta(frm) { if (frm.doc.propuesta) await met_cargar(frm); },
  validate(frm) { met_calc(frm); },
  refresh(frm) {
    met_calc(frm);
    if (frm.doc.propuesta) frm.add_custom_button('Recargar partidas de la propuesta', () => met_cargar(frm), 'Acciones');
    if (!frm.is_new()) frm.add_custom_button('Pasar los metrados ofertados a la propuesta', async () => {
      met_calc(frm);
      const p = (await frappe.call({ method: 'frappe.client.get', args: { doctype: 'Propuesta', name: frm.doc.propuesta } })).message;
      if (p.docstatus !== 0) { frappe.msgprint('La propuesta ya está validada: los metrados solo cambian con una nueva revisión.'); return; }
      const of = {}; (frm.doc.resumen || []).forEach((r) => { if ((r.metrado_ofertado || 0) > 0 && r.alerta !== 'Sin cálculo' && r.alerta !== 'Falta el metrado del cliente') of[r.clave] = r.metrado_ofertado; }); /* las partidas sin cálculo o sin metrado del cliente no se tocan */
      let n = 0; (p.partidas || []).forEach((x) => { if (x.clave in of && Math.abs((of[x.clave] || 0) - (x.metrado || 0)) > 0.005) { x.metrado = of[x.clave]; n++; } });
      if (!n) { frappe.msgprint('Los metrados de la propuesta ya son los ofertados.'); return; }
      frappe.confirm('Se actualizarán ' + n + ' metrados en ' + p.name + '. Después abre la propuesta en Oficina Técnica y pulsa Calcular y Guardar. ¿Continuar?', async () => {
        await frappe.call({ method: 'frappe.client.save', args: { doc: p } });
        await met_cargar(frm); await frm.save();
        frappe.msgprint({ title: 'Metrados pasados a la propuesta', indicator: 'green', message: n + ' partidas actualizadas. Abre ' + p.name + ' en Oficina Técnica y pulsa Calcular y Guardar.' });
      });
    }, 'Acciones');
  }
});
frappe.ui.form.on('Metrado Calculo', { clave: met_calc, veces: met_calc, largo: met_calc, ancho: met_calc, alto: met_calc, factor: met_calc, unidad_factor: met_calc, plano: met_calc, calculo_remove: met_calc });
frappe.ui.form.on('Metrado Resumen', { metrado_cliente: met_calc, oferta: met_calc });
