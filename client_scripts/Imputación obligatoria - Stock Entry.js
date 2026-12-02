// MS-PMO-PR-03 §8 y MS-GG-PO-13 §4.3: imputación en origen — ningún documento se guarda sin OT, ítem, fase y partida de control
const IMP_NOM = { project: 'OT', item_ot: 'ítem', fase_de_ejecucion: 'fase', partida_de_control: 'partida de control' };
async function imp_completar(frm, tabla, otPadre) {
  for (const r of (frm.doc[tabla] || [])) {
    if (!r.project && otPadre) r.project = otPadre;
    if (r.partida_ot && (!r.item_ot || !r.fase_de_ejecucion || !r.project)) {
      const v = (await frappe.db.get_value('Partida de OT', r.partida_ot, ['ot', 'item_ot', 'fase'])).message || {};
      r.project = r.project || v.ot; r.item_ot = r.item_ot || v.item_ot; r.fase_de_ejecucion = r.fase_de_ejecucion || v.fase;
    }
    if (!r.partida_de_control && r.articulo_ot) r.partida_de_control = ((await frappe.db.get_value('Articulo de OT', r.articulo_ot, 'partida_control')).message || {}).partida_control;
    if (!r.partida_de_control && r.item_code) r.partida_de_control = ((await frappe.db.get_value('Item', r.item_code, 'metasil_partida_control')).message || {}).metasil_partida_control;
  }
  frm.refresh_field(tabla);
}
function imp_exigir(frm, tabla, campos, doc_nombre) {
  const malas = (frm.doc[tabla] || []).filter((r) => campos.some((c) => !r[c]));
  if (!malas.length) return;
  frappe.throw({ title: 'Falta la imputación', message: 'Ningún ' + doc_nombre + ' se guarda sin OT, ítem, fase y partida de control (MS-PMO-PR-03 §8). Completa estas filas:<br><br>' +
    malas.slice(0, 15).map((r) => 'Fila ' + r.idx + ' · ' + (r.item_code || r.activity_type || '') + ': falta ' + campos.filter((c) => !r[c]).map((c) => IMP_NOM[c]).join(', ')).join('<br>') + (malas.length > 15 ? '<br>… y ' + (malas.length - 15) + ' filas más.' : '') });
}
 

// MS-OTEC-PR-01-A-01 num. 9 y prueba P6: la fase debe ser de la línea de la OT; un recurso cerrado no entra en documentos nuevos
const IMP_TIPO = { 'PROY-SA': 'EPC', 'PROY-PU': 'EPC', 'OPE': 'OPE', 'PROY-OP': 'OPE', 'ING': 'ING', 'FAB': 'FAB', 'INV': 'INV' };
async function imp_validar(frm, tabla) {
  const ot = {}, fa = {}, it = {}; const err = [];
  for (const r of (frm.doc[tabla] || [])) {
    if (r.project && r.fase_de_ejecucion) {
      if (!(r.project in ot)) ot[r.project] = ((await frappe.db.get_value('Project', r.project, ['metasil_linea', 'project_name'])).message || {});
      if (!(r.fase_de_ejecucion in fa)) fa[r.fase_de_ejecucion] = (((await frappe.db.get_value('Fase de Ejecucion', r.fase_de_ejecucion, 'aplica_a')).message || {}).aplica_a || '');
      const tipo = IMP_TIPO[ot[r.project].metasil_linea || ''] || ''; const ap = fa[r.fase_de_ejecucion];
      if (tipo && ap && ap !== 'TODAS' && ap !== tipo) err.push('Fila ' + r.idx + ': la fase ' + r.fase_de_ejecucion + ' no es de la línea de la OT ' + (ot[r.project].project_name || r.project) + ' (' + ot[r.project].metasil_linea + ').');
    }
    if (r.item_code && frm.is_new()) {
      if (!(r.item_code in it)) it[r.item_code] = (((await frappe.db.get_value('Item', r.item_code, 'metasil_estado_catalogo')).message || {}).metasil_estado_catalogo || '');
      if (it[r.item_code] === 'Cerrado') err.push('Fila ' + r.idx + ': el recurso ' + r.item_code + ' está cerrado en el catálogo. Usa el código que lo reemplaza (MS-OTEC-PR-02).');
    }
  }
  if (err.length) frappe.throw({ title: 'Imputación no válida', message: err.slice(0, 15).join('<br>') + (err.length > 15 ? '<br>… y ' + (err.length - 15) + ' más.' : '') });
}

frappe.ui.form.on('Stock Entry', { async validate(frm) {
  // el vale de salida lleva la OT, ítem, fase y partida del consumo real, no los de la compra
  if (frm.doc.purpose !== 'Material Issue') return;
  await imp_completar(frm, 'items', frm.doc.project);
  imp_exigir(frm, 'items', ['project', 'item_ot', 'fase_de_ejecucion', 'partida_de_control'], 'vale de salida');
  await imp_validar(frm, 'items');
} });
