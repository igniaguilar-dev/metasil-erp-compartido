// MS-OTEC-PR-01-F-04: estado y días de la consulta
function ms_estado(frm) {
  const d = frm.doc; let e = 'Abierta';
  if (d.fecha_respuesta) e = (d.cambia && !d.nueva_revision) ? 'Falta nueva revisión' : 'Respondida';
  else if (d.fecha_limite && frappe.datetime.get_today() > d.fecha_limite) e = 'Vencida';
  if (d.estado !== e) frm.set_value('estado', e);
  const dias = (d.fecha_recepcion && d.fecha_respuesta) ? frappe.datetime.get_day_diff(d.fecha_respuesta, d.fecha_recepcion) : null;
  if ((d.dias || null) !== dias) frm.set_value('dias', dias);
}
frappe.ui.form.on('Consulta de Propuesta', {
  refresh(frm) { ms_estado(frm); },
  validate(frm) { ms_estado(frm); },
  fecha_respuesta: ms_estado, fecha_limite: ms_estado, cambia: ms_estado, nueva_revision: ms_estado, fecha_recepcion: ms_estado
});
