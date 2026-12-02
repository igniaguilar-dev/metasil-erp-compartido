// MS-OTEC-PR-03-F-01 · Análisis de bases: lista de 68 condiciones en 11 bloques, matriz, coherencia y firma
const AB_ITEMS = [["1 · Proceso","Fecha límite de consultas y canal para presentarlas"],["1 · Proceso","Fecha, hora y condiciones de la visita técnica"],["1 · Proceso","Fecha, hora y forma de presentación: física, portal o correo; sobres o archivos separados"],["1 · Proceso","Validez de la oferta exigida"],["1 · Proceso","Jerarquía documental: qué prevalece entre contrato, TDR, especificaciones y absolución de consultas"],["1 · Proceso","Idioma, moneda de presentación y formato de los archivos"],["1 · Proceso","Criterios de evaluación y puntaje técnico y económico"],["2 · Calificación","Experiencia exigida: monto, años, número y similitud de servicios"],["2 · Calificación","Personal clave exigido: perfil, años, colegiatura y dedicación"],["2 · Calificación","Equipos mínimos exigidos"],["2 · Calificación","Certificaciones y homologación de proveedor exigidas"],["2 · Calificación","Documentación legal: vigencia de poder, ficha RUC, registros"],["2 · Calificación","Requisitos financieros: estados financieros, ratios, línea de crédito"],["3 · Alcance","Alcance descrito y entregables exigidos"],["3 · Alcance","Lo que suministra el cliente: materiales, equipos, concreto, combustible, información"],["3 · Alcance","Interfaces con otros contratistas o con la operación"],["3 · Alcance","Ingeniería incluida o excluida, y quién la aprueba"],["3 · Alcance","Metrados o presupuesto de referencia del cliente"],["3 · Alcance","Contradicciones entre documentos del cliente"],["3 · Alcance","Alcances que ejecutaría otra línea de METASIL (posibles cotizaciones hijas)"],["4 · Plazo e hitos","Plazo total y su unidad: días calendario o hábiles"],["4 · Plazo e hitos","Desde cuándo corre el plazo: orden de inicio, entrega del área, firma del contrato"],["4 · Plazo e hitos","Hitos parciales con fecha o duración"],["4 · Plazo e hitos","Ventanas de trabajo, paradas de planta, turnos y restricciones de horario"],["4 · Plazo e hitos","Plazo de movilización y de acreditación del personal"],["5 · Condiciones económicas","Modalidad: suma alzada, precios unitarios o tarifa mensual"],["5 · Condiciones económicas","Moneda de pago y tipo de cambio aplicable"],["5 · Condiciones económicas","Tratamiento del IGV en el formulario y en el contrato"],["5 · Condiciones económicas","Forma y plazo de pago"],["5 · Condiciones económicas","Adelanto: porcentaje y condiciones"],["5 · Condiciones económicas","Valorizaciones: periodicidad y aprobación"],["5 · Condiciones económicas","Reajuste de precios"],["5 · Condiciones económicas","Retenciones o fondo de garantía"],["5 · Condiciones económicas","Reglas del formulario de precios: gastos generales, utilidad, costo financiero, decimales"],["5 · Condiciones económicas","Adicionales y deductivos: procedimiento y tarifas"],["6 · Garantías y seguros","Carta fianza de fiel cumplimiento: porcentaje, base con o sin IGV y vigencia"],["6 · Garantías y seguros","Carta fianza por adelanto"],["6 · Garantías y seguros","Garantía de seriedad de oferta"],["6 · Garantías y seguros","Pólizas exigidas: CAR o TREC, responsabilidad civil, vehicular; montos y vigencias"],["6 · Garantías y seguros","Garantía técnica posterior a la entrega: plazo y alcance"],["7 · Penalidades","Penalidad por retraso: monto diario y tope"],["7 · Penalidades","Penalidad por incumplimiento de hitos"],["7 · Penalidades","Penalidades de seguridad y medio ambiente"],["7 · Penalidades","Otras penalidades: personal, documentación, calidad"],["7 · Penalidades","Tope total de penalidades y causales de resolución"],["8 · Condiciones de sitio","Altitud, clima y estacionalidad"],["8 · Condiciones de sitio","Accesos y tiempo de traslado al frente"],["8 · Condiciones de sitio","Alimentación: quién la asume"],["8 · Condiciones de sitio","Alojamiento o campamento: quién lo asume"],["8 · Condiciones de sitio","Transporte de personal: quién lo asume"],["8 · Condiciones de sitio","Régimen de trabajo y horas por día"],["8 · Condiciones de sitio","Energía, agua y aire comprimido en el frente"],["8 · Condiciones de sitio","Áreas para instalaciones provisionales"],["8 · Condiciones de sitio","Disposición de residuos y desmonte"],["9 · Seguridad y medio ambiente","Estándares y reglamentos del cliente aplicables"],["9 · Seguridad y medio ambiente","Acreditación del personal: exámenes, inducciones y plazos"],["9 · Seguridad y medio ambiente","Personal de seguridad exigido y su proporción"],["9 · Seguridad y medio ambiente","Requisitos ambientales y permisos"],["9 · Seguridad y medio ambiente","Certificación de equipos y operadores, especialmente de izaje"],["10 · Calidad","Plan de calidad y plan de puntos de inspección exigidos"],["10 · Calidad","Ensayos, inspecciones y laboratorio exigidos"],["10 · Calidad","Normas y especificaciones técnicas aplicables"],["10 · Calidad","Dossier de calidad y entregables de cierre"],["10 · Calidad","Planos conforme a obra o red line"],["11 · Formularios","Formularios del cliente que se deben llenar"],["11 · Formularios","Declaraciones juradas exigidas"],["11 · Formularios","Formato exigido para la propuesta económica"],["11 · Formularios","Documentos exigidos para la propuesta técnica (pasar a la hoja Matriz)"]];
const AB_COH = [["Alcance","Partidas del cuadro de precios = alcance ofertado de la propuesta técnica"],["Metrados","Resumen de la planilla de metrados = hoja Partidas del libro META y VENTA"],["Plazo","El mismo en ambas propuestas, en la misma unidad; la duración de los gastos generales igual al plazo"],["Supuestos y exclusiones","Los mismos, con las mismas palabras, en ambas propuestas"],["Personal y equipos","Organigrama e histograma de la técnica = personal y equipos costeados en el META"],["Cronograma","El de la técnica = el que usa el META para los costos que dependen del plazo"],["IGV, moneda y garantías","Lo que dicen las bases = lo que dice la económica = lo que costea el META"],["Hijas","Cada módulo de otra línea tiene su cotización hija y su conformidad F-05"]];
function ab_ctrl(r) {
  if (!r.condicion) return '';
  if (!r.aplica) return 'Por revisar';
  if (r.aplica === 'No') return '';
  if (!r.riesgo || !r.tratamiento) return 'Falta riesgo o tratamiento';
  if (r.tratamiento !== 'Cumplir' && !r.detalle) return 'Falta el detalle';
  if (!r.responsable) return 'Falta el responsable';
  if (['Supuesto', 'Excluir', 'Calificar'].includes(r.tratamiento) && r.va_a !== 'PT y PE') return 'Destino incorrecto: va a PT y PE';
  if (r.tratamiento === 'Costear' && r.va_a !== 'META') return 'Destino incorrecto: va al META';
  if (r.tratamiento === 'Consultar' && r.estado !== 'Resuelto') return 'Consulta sin absolver';
  if (r.riesgo === 'Alto' && r.estado !== 'Resuelto') return 'Riesgo alto abierto';
  return '';
}
function ab_calc(frm) {
  const d = frm.doc;
  (d.condiciones || []).forEach((r) => { r.control = ab_ctrl(r); });
  (d.matriz || []).forEach((r) => { r.control = !r.requisito ? '' : (!r.donde_cumple ? 'Sin cumplimiento' : (r.estado !== 'Listo' ? 'Pendiente' : '')); });
  const C = d.condiciones || [];
  d.por_revisar = C.filter((r) => r.control === 'Por revisar').length;
  d.riesgo_alto_abierto = C.filter((r) => r.control === 'Riesgo alto abierto').length;
  d.con_observacion = C.filter((r) => r.control && r.control !== 'Por revisar').length + (d.matriz || []).filter((r) => r.control).length;
  d.incoherencias = (d.coherencia || []).filter((r) => r.coincide !== 'Sí').length + (d.modulos || []).filter((m) => m.interviene && !m.validado_por).length;
  ['condiciones', 'matriz'].forEach((t) => frm.refresh_field(t));
  ['por_revisar', 'riesgo_alto_abierto', 'con_observacion', 'incoherencias'].forEach((f) => frm.refresh_field(f));
}
frappe.ui.form.on('Analisis de Bases', {
  onload(frm) {
    if (!frm.is_new()) return;
    if (!(frm.doc.condiciones || []).length) AB_ITEMS.forEach(([b, c]) => frm.add_child('condiciones', { bloque: b, condicion: c }));
    if (!(frm.doc.coherencia || []).length) AB_COH.forEach(([p, q]) => frm.add_child('coherencia', { punto: p, que_coincide: q }));
    if (!(frm.doc.modulos || []).length) ['INV', 'ING', 'PROY', 'OPE', 'FAB'].forEach((m) => frm.add_child('modulos', { modulo: m }));
    ab_calc(frm);
  },
  validate(frm) { ab_calc(frm); },
  refresh(frm) {
    ab_calc(frm);
    if (frm.doc.propuesta) frm.add_custom_button('Abrir la bitácora de consultas', () => frappe.set_route('List', 'Consulta de Propuesta', { propuesta: frm.doc.propuesta }));
    if (!frm.is_new() && frm.doc.estado !== 'Firmado') frm.add_custom_button('Firmar el análisis', async () => {
      ab_calc(frm);
      const d = frm.doc;
      if (d.por_revisar || d.con_observacion) { frappe.msgprint({ title: 'No se puede firmar todavía', indicator: 'orange', message: 'Quedan ' + d.por_revisar + ' condiciones por revisar y ' + d.con_observacion + ' con observación de control (columna Control). Corrígelas y vuelve a firmar.' }); return; }
      frappe.confirm('¿Firmar el análisis de bases de ' + d.propuesta + '? Queda registrado en la propuesta.', async () => {
        await frm.set_value({ estado: 'Firmado', firmado_por: frappe.session.user_fullname || frappe.session.user, fecha_firma: frappe.datetime.now_datetime() });
        await frm.save();
        try { await frappe.call({ method: 'frappe.client.set_value', args: { doctype: 'Propuesta', name: d.propuesta, fieldname: { analisis_bases_firmado: 1, coherencia_completa: d.incoherencias ? 0 : 1 } } }); } catch (e) { console.error(e); }
        frappe.show_alert({ message: 'Análisis firmado', indicator: 'green' });
      });
    }, 'Acciones');
    if (!frm.is_new()) frm.add_custom_button('Actualizar coherencia en la propuesta', async () => {
      ab_calc(frm); await frm.save();
      await frappe.call({ method: 'frappe.client.set_value', args: { doctype: 'Propuesta', name: frm.doc.propuesta, fieldname: { coherencia_completa: frm.doc.incoherencias ? 0 : 1 } } });
      frappe.show_alert({ message: frm.doc.incoherencias ? 'Coherencia incompleta: ' + frm.doc.incoherencias + ' abiertas' : 'Coherencia completa', indicator: frm.doc.incoherencias ? 'orange' : 'green' });
    }, 'Acciones');
  }
});
frappe.ui.form.on('Analisis Bases Condicion', { aplica: ab_calc, riesgo: ab_calc, tratamiento: ab_calc, detalle: ab_calc, va_a: ab_calc, responsable: ab_calc, estado: ab_calc });
frappe.ui.form.on('Analisis Bases Requisito', { donde_cumple: ab_calc, estado: ab_calc, requisito: ab_calc });
frappe.ui.form.on('Analisis Bases Coherencia', { coincide: ab_calc });
frappe.ui.form.on('Analisis Bases Modulo', { interviene: ab_calc, validado_por: ab_calc });
