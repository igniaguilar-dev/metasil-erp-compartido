// METASIL · Acta de entrega y conformidad (MS-PMO-PR-02-F-10) · 2026-11-17
function aeCalc(frm) {
  const d = frm.doc; const e = [], a = []; const hoy = frappe.datetime.get_today();
  (d.entregables || []).forEach((r) => { r.acumulado = flt(r.anterior) + (r.recepcion === 'No recibido' ? 0 : flt(r.esta_acta));
    if (flt(r.contratado) && r.acumulado > flt(r.contratado) + 1e-6) e.push('«' + r.descripcion + '»: el acumulado pasa lo contratado (va por orden de cambio).');
    if (r.requiere_protocolo && !r.protocolo_liberado && flt(r.esta_acta)) e.push('«' + r.descripcion + '» exige protocolo y no tiene la liberación de Calidad corporativa.');
    if (r.recepcion && r.recepcion !== 'Conforme' && !r.observacion) e.push('«' + r.descripcion + '»: recepción ' + r.recepcion + ' exige observación.');
    if (d.tipo === 'Total' && flt(r.contratado) && r.acumulado < flt(r.contratado) - 1e-6) e.push('Entrega total: «' + r.descripcion + '» tiene saldo.'); });
  const obs = d.observaciones || []; obs.forEach((o) => { o.estado = o.levantada ? 'Levantada' : (o.plazo && o.plazo < hoy ? 'Vencida' : 'Abierta'); if (o.plazo && d.fecha_entrega && o.plazo < d.fecha_entrega) e.push('Observación «' + o.descripcion + '»: el plazo es anterior a la entrega.'); if (o.levantada && !o.evidencia) e.push('Observación «' + o.descripcion + '»: levantada sin evidencia.'); });
  const aAbiertas = obs.filter((o) => String(o.clase).charAt(0) === 'A' && o.estado !== 'Levantada').length;
  if (d.conformidad === 'Conforme' && obs.length) e.push('«Conforme» es sin observaciones; usa «Conforme con observaciones».');
  if (d.conformidad === 'Conforme con observaciones' && (!obs.length || aAbiertas)) e.push('«Conforme con observaciones» exige al menos una observación y ninguna clase A abierta.');
  if (d.conformidad === 'No conforme' && !obs.some((o) => String(o.clase).charAt(0) === 'A')) e.push('«No conforme» exige al menos una observación clase A.');
  if (d.conformidad && (!d.fecha_conformidad || !d.receptor_nombre || !d.receptor_cargo)) e.push('Con conformidad: fecha, nombre y cargo de quien recibe.');
  if (d.fecha_conformidad && d.fecha_entrega && d.fecha_conformidad < d.fecha_entrega) e.push('La conformidad no puede ser anterior a la entrega.');
  if (!d.conformidad && d.fecha_entrega && frappe.datetime.get_diff(hoy, d.fecha_entrega) > 15) a.push('Más de 15 días sin conformidad: pedirla por carta');
  if (d.tipo === 'Total' && d.dossier_aplica === 'No') e.push('En PROY y FAB el dossier de calidad aplica en la entrega total.');
  (d.documentos || []).forEach((x) => { if (!x.entregado && x.fecha_comprometida) a.push('Documento pendiente: ' + x.documento); });
  if (d.fecha_conformidad && d.garantia_meses) d.garantia_hasta = frappe.datetime.add_months(d.fecha_conformidad, cint(d.garantia_meses));
  if (d.termino_vigente && d.fecha_entrega) { d.dias_despues_termino = frappe.datetime.get_diff(d.fecha_entrega, d.termino_vigente); if (d.dias_despues_termino > 0) a.push('Entrega ' + d.dias_despues_termino + ' días después del término: revisar penalidad o ampliación'); }
  d.controles = e.concat(a).join('\n'); frm.refresh_fields(); return { e: e, a: a, aAbiertas: aAbiertas };
}
frappe.ui.form.on('Acta de Entrega OT', { refresh(frm) { if (frm.doc.docstatus === 0) aeCalc(frm); }, conformidad: aeCalc, fecha_conformidad: aeCalc, garantia_meses: aeCalc,
  validate(frm) { const r = aeCalc(frm); if (r.e.length) { frappe.msgprint({ title: 'Revisa el acta de entrega', indicator: 'red', message: r.e.join('<br>') }); frappe.validated = false; } else if (r.a.length) frappe.show_alert({ message: r.a.join(' · '), indicator: 'orange' }, 10); },
  async on_submit(frm) { const d = frm.doc; if (d.tipo === 'Total' && (d.conformidad === 'Conforme' || d.conformidad === 'Conforme con observaciones') && d.fecha_conformidad) { await frappe.db.set_value('Project', d.ot, 'metasil_estado_pmo', 'Entregada'); frappe.show_alert({ message: 'La OT pasa a «Entregada» en el tablero. Garantía hasta ' + d.garantia_hasta + '.', indicator: 'green' }, 10); } } });
frappe.ui.form.on('Acta Entregable', { esta_acta: (frm) => aeCalc(frm), recepcion: (frm) => aeCalc(frm) });
frappe.ui.form.on('Acta Observacion', { levantada: (frm) => aeCalc(frm), plazo: (frm) => aeCalc(frm) });
