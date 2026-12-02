// METASIL · Registro de obligaciones y comunicaciones contractuales (MS-PMO-PR-01-F-10, decisión 56) · 2026-11-17
const rcWorkday = (d, n) => { let t = frappe.datetime.str_to_obj(d); let k = 0; while (k < n) { t.setDate(t.getDate() + 1); const w = t.getDay(); if (w !== 0 && w !== 6) k++; } return frappe.datetime.obj_to_str(t); };
async function rcCalc(frm) {
  const d = frm.doc; const E = [], A = []; const hoy = d.fecha_corte || frappe.datetime.get_today(); const av = cint(d.dias_aviso || 15); let pend = 0;
  if (d.ot && !d.cliente) { const p = (await frappe.db.get_value('Project', d.ot, ['customer', 'metasil_tipo_ot', 'metasil_venta', 'expected_start_date'])).message || {}; d.cliente = p.customer || ''; if (!d.inicio) d.inicio = p.expected_start_date; if (p.metasil_tipo_ot === 'Hija' || p.metasil_venta === 'INTERNA') E.push('La administración del contrato es solo para la OT madre de venta externa: la hija no tiene contrato con el cliente.'); }
  if (d.inicio && cint(d.plazo_dias)) d.termino_original = frappe.datetime.add_days(d.inicio, cint(d.plazo_dias) - 1);
  if (d.ot) { const oc = await frappe.db.get_list('Orden de Cambio OT', { filters: [['ot', '=', d.ot], ['docstatus', '=', 1]], fields: ['ampliacion_plazo'], limit: 0 }); d.ampliaciones = oc.reduce((s, x) => s + cint(x.ampliacion_plazo), 0); }
  if (d.termino_original) d.termino_vigente = frappe.datetime.add_days(d.termino_original, cint(d.ampliaciones));
  if (d.inicio) d.limite_registro = rcWorkday(d.inicio, 5);
  (d.obligaciones || []).forEach((o) => { if (o.fecha_cumplimiento) { o.estado = 'Cumplida'; if (!o.evidencia) E.push('Obligación «' + o.descripcion + '»: cumplida sin evidencia.'); if (o.fecha_cumplimiento > hoy) E.push('Obligación «' + o.descripcion + '»: fecha de cumplimiento posterior al corte.'); return; }
    if (!o.fecha_limite) { o.estado = 'Sin fecha'; A.push('Obligación sin fecha: ' + o.descripcion); pend++; return; }
    const dd = frappe.datetime.get_diff(o.fecha_limite, hoy); pend++;
    if (dd < 0) { o.estado = 'Vencida'; (o.parte === 'Cliente' ? A : E).push('Obligación ' + (o.parte === 'Cliente' ? 'del cliente' : 'de METASIL') + ' vencida: ' + o.descripcion); }
    else if (dd <= av) { o.estado = 'Por vencer'; A.push('Por vencer (' + dd + ' d): ' + o.descripcion); } else o.estado = 'Pendiente'; });
  (d.garantias || []).forEach((g) => { if (g.devuelta) { g.estado = 'Devuelta'; return; } pend++;
    if (flt(g.monto_exigido) && flt(g.monto_emitido) < flt(g.monto_exigido)) E.push(g.tipo + ': monto emitido menor que el exigido.');
    if (g.vencimiento && g.vencimiento < hoy) { g.estado = 'Vencida'; E.push(g.tipo + ' vencida sin renovar.'); }
    else if (g.vencimiento && frappe.datetime.get_diff(g.vencimiento, hoy) <= 30 && g.vigencia_exigida && g.vigencia_exigida > g.vencimiento) { g.estado = 'Por renovar'; A.push(g.tipo + ': por renovar (vence ' + g.vencimiento + ')'); } else g.estado = 'Vigente';
    if (g.vencimiento && g.vigencia_exigida && g.vencimiento < g.vigencia_exigida) A.push(g.tipo + ': vence antes de la vigencia exigida'); });
  const vistos = {};
  (d.comunicaciones || []).forEach((c) => { const k = c.sentido + '|' + c.numero; if (vistos[k]) E.push('Comunicación ' + c.sentido.toLowerCase() + ' N° ' + c.numero + ' repetida.'); vistos[k] = 1;
    if (c.fecha && cint(c.plazo)) c.fecha_limite = c.plazo_tipo === 'calendario' ? frappe.datetime.add_days(c.fecha, cint(c.plazo)) : rcWorkday(c.fecha, cint(c.plazo)); else c.fecha_limite = null;
    if ((c.tipo === 'Notificación de impacto' || c.tipo === 'Solicitud de ampliación de plazo' || c.tipo === 'Reclamo') && c.sentido === 'Enviada' && !c.referencia) A.push('Comunicación ' + c.numero + ' (' + c.tipo + ') enviada sin referencia');
    if (c.respondida) { c.estado = 'Respondida'; return; } if (!c.fecha_limite) { c.estado = 'Informativa'; return; } pend++;
    if (c.fecha_limite < hoy) { c.estado = 'Vencida'; if (c.sentido === 'Recibida') E.push('Comunicación recibida N° ' + c.numero + ' vencida: METASIL no respondió.'); else A.push('Comunicación enviada N° ' + c.numero + ': el cliente no respondió (silencio)'); }
    else if (rcWorkday(hoy, 2) >= c.fecha_limite) { c.estado = 'Por vencer'; A.push('Comunicación N° ' + c.numero + ' por vencer'); } else c.estado = 'Abierta'; });
  if (d.registrado_el && d.limite_registro && d.registrado_el > d.limite_registro) A.push('Registrado después de 5 días útiles de la apertura');
  d.errores = E.join('\n'); d.avisos = A.join('\n'); d.pendientes = pend; frm.refresh_fields();
}
frappe.ui.form.on('Registro Contractual OT', { refresh: rcCalc, ot: (frm) => { frm.doc.cliente = ''; rcCalc(frm); }, inicio: rcCalc, plazo_dias: rcCalc, fecha_corte: rcCalc, dias_aviso: rcCalc, validate: rcCalc,
  setup(frm) { frm.set_query('ot', () => ({ filters: { metasil_tipo_ot: 'Madre' } })); } });
