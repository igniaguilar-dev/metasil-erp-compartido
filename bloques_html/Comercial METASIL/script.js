// ---------- Plantillas Excel: escritor .xlsx mínimo (sin librerías externas) ----------
async function xlsxBytes(hojas) {
  const enc = new TextEncoder();
  const X = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colL = (n) => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00##"/></numFmts>' +
    '<fonts count="6"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF15212E"/><name val="Calibri"/></font><font><sz val="9"/><color rgb="FF5B6573"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF0E7490"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF8D97A3"/><name val="Calibri"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E7490"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF1F4"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF8E7"/></patternFill></fill></fills>' +
    '<borders count="2"><border/><border><left style="thin"><color rgb="FFD9DEE5"/></left><right style="thin"><color rgb="FFD9DEE5"/></right><top style="thin"><color rgb="FFD9DEE5"/></top><bottom style="thin"><color rgb="FFD9DEE5"/></bottom></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + // 0 normal
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" xfId="0"><alignment wrapText="1" vertical="center" horizontal="center"/></xf>' + // 1 título de columna
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1" xfId="0"/>' + // 2 título de hoja
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" xfId="0"/>' + // 3 texto (códigos)
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" applyFont="1" applyAlignment="1" xfId="0"><alignment wrapText="1" vertical="top"/></xf>' + // 4 nota
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1" xfId="0"/>' + // 5 destacado
    '<xf numFmtId="0" fontId="5" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" xfId="0"><alignment wrapText="1" vertical="center" horizontal="center"/></xf>' + // 6 columna que no se usa
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" xfId="0"/>' + // 7 número
    '<xf numFmtId="0" fontId="0" fillId="4" borderId="0" applyFill="1" xfId="0"/>' + // 8 crema
    '<xf numFmtId="49" fontId="0" fillId="4" borderId="0" applyNumberFormat="1" applyFill="1" xfId="0"/>' + // 9 texto crema
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const sheetXml = (h) => {
    const cols = (h.cols || []).map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.w || 12) + '"' + (c.s ? ' style="' + c.s + '"' : '') + ' customWidth="1"/>').join('');
    const rows = (h.rows || []).map((r, ri) => {
      if (!r) return '';
      const cells = r.map((c, ci) => {
        if (c == null || c === '') return '';
        const o = typeof c === 'object' ? c : { v: c };
        const ref = colL(ci) + (ri + 1); const s = o.s != null ? ' s="' + o.s + '"' : '';
        if (o.f) return '<c r="' + ref + '"' + s + '><f>' + X(o.f) + '</f></c>';
        if (o.v == null || o.v === '') return '<c r="' + ref + '"' + s + '/>';
        if (typeof o.v === 'number' && isFinite(o.v)) return '<c r="' + ref + '"' + s + '><v>' + o.v + '</v></c>';
        return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + X(o.v) + '</t></is></c>';
      }).join('');
      return '<row r="' + (ri + 1) + '"' + (h.alto && h.alto[ri] ? ' ht="' + h.alto[ri] + '" customHeight="1"' : '') + '>' + cells + '</row>';
    }).join('');
    const fr = h.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + (h.freeze - 1) + '" topLeftCell="A' + h.freeze + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
    const mg = (h.merges || []).length ? '<mergeCells count="' + h.merges.length + '">' + h.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '';
    const dv = (h.dv || []).length ? '<dataValidations count="' + h.dv.length + '">' + h.dv.map((d) => '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + d.sqref + '"><formula1>' + (d.ref ? X(d.ref) : '"' + X(d.list.join(',')) + '"') + '</formula1></dataValidation>').join('') + '</dataValidations>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + fr + (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + rows + '</sheetData>' + (h.filtro ? '<autoFilter ref="' + h.filtro + '"/>' : '') + mg + dv + '</worksheet>';
  };
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + hojas.map((h, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + hojas.map((h, i) => '<sheet name="' + X(h.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + hojas.map((h, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (hojas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', styles],
  ].concat(hojas.map((h, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(h)]));
  // zip sin compresión
  const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const parts = [], central = []; let off = 0;
  for (const [name, txt] of files) {
    const nb = enc.encode(name), raw = enc.encode(txt), cr = crc(raw);
    let db = raw, met = 0;
    try { if (typeof CompressionStream !== 'undefined') { db = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); met = 8; } } catch (e) { db = raw; met = 0; }
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, met, true); lh.setUint32(14, cr, true); lh.setUint32(18, db.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, db);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, met, true); ch.setUint32(16, cr, true); ch.setUint32(20, db.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);
    off += 30 + nb.length + db.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function xlsxDescargar(nombre, hojas) {
  const b = await xlsxBytes(hojas); const u = URL.createObjectURL(b); const a = document.createElement('a');
  a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1500);
}
// arma una hoja de carga con el formato del F-02: título (1), ayuda (2), aviso (3), notas por columna (4), títulos (5), datos desde la fila 6
function hojaCarga(nombre, titulo, ayuda, cols, datos, dvs, fx) {
  const rows = [[{ v: titulo, s: 2 }], [{ v: ayuda, s: 4 }], [{ v: '▼ Llena desde la fila 6 (celdas crema). Para cargar: selecciona las filas llenas SIN los títulos, Ctrl+C, y en el ERP «Pegar desde Excel» → Ctrl+V. Las columnas grises no se llenan.', s: 5 }],
    cols.map((c) => ({ v: c.nota || '', s: 4 })), cols.map((c) => ({ v: c.t, s: c.uso === false ? 6 : 1 }))];
  for (let k = 0; k < 4; k++) { while (rows[k].length < cols.length) rows[k].push({ v: '', s: 0 }); }
  (datos || []).forEach((r) => rows.push(r.map((v, i) => ({ v: v == null ? '' : v, s: cols[i] && cols[i].txt ? 9 : (typeof v === 'number' ? 7 : 0) }))));
  const n = Math.max(400, (datos || []).length + 200);
  Object.keys(fx || {}).forEach((ci) => { for (let k = 0; k < n; k++) { const ri = 5 + k; rows[ri] = rows[ri] || []; rows[ri][+ci] = { f: fx[ci](6 + k), s: 0 }; } });
  return { name: nombre, rows: rows, freeze: 6, alto: { 1: 42, 3: 60, 4: 34 }, merges: ['A2:' + String.fromCharCode(64 + Math.min(cols.length, 12)) + '2', 'A3:' + String.fromCharCode(64 + Math.min(cols.length, 12)) + '3'],
    cols: cols.map((c) => ({ w: c.w, s: c.txt ? 9 : (c.uso === false ? 0 : 8) })), dv: (dvs || []).map((d) => ({ sqref: d.col + '6:' + d.col + (5 + n), list: d.list, ref: d.ref })) };
}
// plantilla de importación de clientes (la lee «Importar clientes (Excel)»)
function plantillaClientes() {
  const T = (t, nota) => ({ t: t, nota: nota });
  const hoja = (nombre, titulo, ayuda, cols, anchos, txt, ej) => ({ name: nombre, freeze: 5, alto: { 1: 30, 2: 34 },
    cols: anchos.map((w, i) => ({ w: w, s: txt.indexOf(i) >= 0 ? 9 : 8 })),
    rows: [[{ v: titulo, s: 2 }], [{ v: ayuda, s: 4 }], cols.map((c) => ({ v: c.nota || '', s: 4 })), cols.map((c) => ({ v: c.t, s: 1 }))].concat(ej.map((r) => r.map((v, i) => ({ v: v, s: txt.indexOf(i) >= 0 ? 3 : 0 })))),
    merges: ['A2:G2'] });
  const c = hoja('CLIENTES', 'CLIENTES · ERP › Comercial › Clientes › Importar clientes (Excel)',
    'Una fila por cliente desde la fila 5. Los títulos de la fila 4 no se cambian. Si el cliente ya existe (mismo N° o RUC) se actualiza. El N° es el código del cliente: forma el código de sus propuestas (120 → PE-MS-120-26-001).',
    [T('N°', '1 a 3 dígitos'), T('RUC', '11 dígitos (o documento del país)'), T('RAZON SOCIAL', 'Tal como figura en SUNAT'), T('CONTACTO', 'Opcional'), T('CORREO', 'Opcional'), T('TELEFONO', 'Opcional')],
    [7, 14, 52, 26, 30, 16], [0, 1, 5], []);
  const k = hoja('CLIENTES CONTACTO', 'CONTACTOS (opcional) · varios por cliente',
    'Una fila por contacto. CÓDIGO CLIENTE es el N° de la hoja CLIENTES. Esta hoja se reconoce por la columna DPTO.',
    [T('CODIGO CLIENTE', 'El N° del cliente'), T('RUC', ''), T('RAZON SOCIAL', ''), T('CONTACTO', ''), T('DPTO', 'Área: Compras, Proyectos…'), T('CORREO', ''), T('TELEFONO', '')],
    [10, 14, 40, 26, 18, 30, 16], [0, 1, 6], []);
  xlsxDescargar('Plantilla_clientes_METASIL.xlsx', [c, k]);
}
window.__msPlantillaCli = () => plantillaClientes();

// ---------- Nuevo recurso: alta en el catálogo desde el sistema (código sugerido por familia) ----------
async function nuevoRecurso(o) {
  o = o || {};
  const X = (m, a) => frappe.xcall(m, a || {});
  const E = (s) => frappe.utils.escape_html(String(s == null ? '' : s));
  const enProp = o.modo === 'propuesta';
  let sib = null, pcOk = false, d = null;
  const sugerir = async () => {
    const fam = String(d.get_value('familia') || ''); const fc = fam.slice(0, 10);
    if (!/^\d{10}$/.test(fc)) { d.set_value('codigo', ''); d.set_value('partida', ''); return; }
    let rows = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'stock_uom', 'is_stock_item', 'metasil_naturaleza'], filters: [['item_code', 'like', fc + '%']], order_by: 'item_code desc', limit_page_length: 1 });
    sib = rows[0] || null;
    let n = sib ? (parseInt(String(sib.item_code).slice(10), 10) || 0) + 1 : 1;
    if (!sib) { const r2 = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'stock_uom', 'is_stock_item', 'metasil_naturaleza'], filters: [['item_code', 'like', fc.slice(0, 7) + '%']], order_by: 'item_code desc', limit_page_length: 1 }); sib = r2[0] || null; }
    let code = fc + String(n).padStart(4, '0');
    for (let k = 0; k < 20 && await frappe.db.exists('Item', code); k++) { n++; code = fc + String(n).padStart(4, '0'); }
    const pc = fc.slice(0, 4); pcOk = !!(await frappe.db.exists('Partida de Control', pc));
    d.set_value('codigo', code); d.set_value('partida', pc[0] + '.' + pc.slice(2, 4) + ' (' + pc + ')');
    if (sib) { if (!d.get_value('und')) d.set_value('und', sib.stock_uom); if (!d.get_value('naturaleza')) d.set_value('naturaleza', sib.metasil_naturaleza || ''); }
    parecidos();
  };
  const parecidos = async () => {
    const nm = String(d.get_value('nombre') || '').trim().toUpperCase(); const box = d.fields_dict.par.$wrapper;
    const fc = String(d.get_value('familia') || '').slice(0, 10);
    const pal = nm.split(/[^A-Z0-9ÁÉÍÓÚÑ\/]+/).filter((w) => w.length > 3 && ['PARA', 'CON', 'TIPO', 'MARCA'].indexOf(w) < 0).slice(0, 3);
    let mismos = [], fam = [];
    if (pal.length) mismos = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_estado_catalogo'], filters: pal.map((w) => ['item_name', 'like', '%' + w + '%']), limit_page_length: 5 });
    if (/^\d{10}$/.test(fc)) fam = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_estado_catalogo'], filters: [['item_code', 'like', fc + '%']], order_by: 'item_code asc', limit_page_length: 6 });
    const li = (r) => '<b>' + E(r.item_code) + '</b> · ' + E(r.item_name) + ' · ' + E(r.stock_uom) + (r.metasil_estado_catalogo && r.metasil_estado_catalogo !== 'Vigente' ? ' · <i>' + E(r.metasil_estado_catalogo) + '</i>' : '');
    let h = '';
    if (mismos.length) h += '<div class="alert alert-warning" style="font-size:12px;margin:0 0 6px;padding:6px 10px">¿Ya existe? Nombres parecidos en el catálogo:<br>' + mismos.map(li).join('<br>') + '</div>';
    if (fam.length) h += '<div class="text-muted" style="font-size:12px;margin:0 0 8px">En esta familia ya hay:<br>' + fam.map(li).join('<br>') + '</div>';
    if (!h && nm.length >= 3) h = '<div class="text-muted" style="font-size:12px;margin:0 0 8px">No hay recursos con un nombre parecido.</div>';
    box.html(h);
  };
  const fields = [
    { fieldtype: 'HTML', fieldname: 'ayuda', options: '<p class="text-muted" style="font-size:13px">Elige la <b>familia</b> del catálogo (10 dígitos) y el sistema propone el <b>siguiente código libre</b> de 14 dígitos y su partida de control. El recurso queda como <b>Alta solicitada</b>: se puede usar de inmediato' + (enProp ? ' en esta propuesta' : '') + ' y Oficina Técnica lo aprueba en «Altas de recursos».</p>' },
    { fieldtype: 'Link', fieldname: 'familia', label: 'Familia del catálogo', options: 'Item Group', reqd: 1, get_query: () => ({ filters: [['Item Group', 'name', 'like', '__________ · %']] }), onchange: () => sugerir() },
    { fieldtype: 'Data', fieldname: 'codigo', label: 'Código propuesto', read_only: 1 },
    { fieldtype: 'Data', fieldname: 'partida', label: 'Partida de control', read_only: 1 },
    { fieldtype: 'Column Break' },
    { fieldtype: 'Data', fieldname: 'nombre', label: 'Denominación', reqd: 1, default: o.q && !/^\d+$/.test(o.q) ? String(o.q).toUpperCase() : '', onchange: () => parecidos() },
    { fieldtype: 'HTML', fieldname: 'par' },
    { fieldtype: 'Link', fieldname: 'und', label: 'Unidad', options: 'UOM', reqd: 1 },
    { fieldtype: 'Select', fieldname: 'naturaleza', label: 'Naturaleza', options: '\nArtículo\nServicio\nCargo\nConcepto' },
    { fieldtype: 'Section Break', label: enProp ? 'Precio para esta propuesta' : 'Precio de referencia (opcional)' },
    { fieldtype: 'Float', fieldname: 'precio', label: enProp ? 'Precio declarado (' + (o.moneda || 'moneda de la propuesta') + ')' : 'Precio de referencia', precision: 4 },
    enProp ? { fieldtype: 'Float', fieldname: 'cantidad', label: o.dest === 'apu' ? 'Cantidad por unidad de la partida' : 'Cantidad', hidden: !o.dest || o.dest === 'fila' ? 1 : 0, precision: 4 } : { fieldtype: 'Select', fieldname: 'moneda', label: 'Moneda', options: 'US$\nS/', default: 'US$' },
    { fieldtype: 'Column Break' },
    { fieldtype: 'Data', fieldname: 'sustento', label: enProp ? 'Sustento del precio (obligatorio si hay precio)' : 'Fuente del precio' },
    { fieldtype: 'Data', fieldname: 'motivo', label: 'Motivo del alta', default: o.motivo || '' },
  ];
  return new Promise((resolve) => {
    let ok = false;
    d = new frappe.ui.Dialog({ title: 'Nuevo recurso del catálogo', size: 'large', fields: fields,
      primary_action_label: enProp && o.dest && o.dest !== 'fila' ? 'Crear y agregar' : 'Crear recurso',
      primary_action: async (v) => {
        const code = String(d.get_value('codigo') || '');
        if (!/^\d{14}$/.test(code)) { frappe.msgprint('Elige una familia de 10 dígitos para generar el código.'); return; }
        if (v.precio && enProp && !String(v.sustento || '').trim()) { frappe.msgprint('Escribe el sustento del precio (cotización, contrato o estimación).'); return; }
        const doc = { doctype: 'Item', item_code: code, item_name: String(v.nombre).toUpperCase().trim().slice(0, 140), item_group: v.familia, stock_uom: v.und,
          is_stock_item: sib ? (sib.is_stock_item ? 1 : 0) : (v.naturaleza === 'Artículo' ? 1 : 0), metasil_naturaleza: v.naturaleza || '', metasil_estado_catalogo: 'Alta solicitada', metasil_motivo_alta: v.motivo || '' };
        if (pcOk) doc.metasil_partida_control = code.slice(0, 4);
        if (!enProp && v.precio) Object.assign(doc, { metasil_precio_ref: v.precio, metasil_moneda_ref: v.moneda || 'US$', metasil_fuente_ref: v.sustento || '', metasil_fecha_ref: frappe.datetime.get_today(), metasil_estado_precio: 'Vigente' });
        try { await X('frappe.client.insert', { doc: doc }); }
        catch (e) { await sugerir(); frappe.msgprint('No se pudo crear el recurso (' + E(e && e.message || e) + '). Revisa el código propuesto e inténtalo de nuevo.'); return; }
        ok = true; d.hide(); resolve({ code: code, nombre: doc.item_name, precio: v.precio || 0, sustento: v.sustento || '', cantidad: v.cantidad || 0 });
      } });
    d.onhide = () => { if (!ok) resolve(null); };
    d.show();
    if (o.familia) d.set_value('familia', o.familia);
    if (d.get_value('nombre')) parecidos();
  });
}

// ===== METASIL ERP · Módulo Comercial (bloque del espacio "Comercial") =====
(function () {
const R = root_element;
const host = R.querySelector('#cm-app');
if (!host) return;
if (!document.getElementById('cm-fonts')) {
  const l = document.createElement('link'); l.id = 'cm-fonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
}
if (!document.getElementById('cm-global')) {
  const st = document.createElement('style'); st.id = 'cm-global';
  st.textContent = 'body.cm-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('cm-wide', (frappe.get_route_str() || '') === 'Workspaces/Comercial');
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('cm-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const pct = (n) => (n == null || !isFinite(n)) ? '—' : fmt(n, 1) + ' %';
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const today = () => frappe.datetime.get_today();
const now = () => frappe.datetime.now_datetime();
const toast = (m, ind) => frappe.show_alert({ message: m, indicator: ind || 'green' }, 5);
const LINEAS = { 'PROY-SA': 'Suma alzada', 'PROY-PU': 'Precios unitarios', 'OPE': 'Por período', 'FAB': 'Fabricación', 'ING': 'Ingeniería', 'INV': 'Investigación' };
const COLS = [
  ['Oportunidad', '#8D97A3'], ['En presupuesto', '#1D5FA8'], ['En aprobación', '#C2410C'],
  ['Emitida', '#6B4FB8'], ['Ganada', '#1F7A4D'], ['Perdida', '#B42318'], ['Declinada', '#6B7280']
];
const GRUPOS = [['10', 'Personal propio'], ['20', 'Materiales e insumos'], ['30', 'Equipos y bienes de procura'], ['40', 'Servicios de terceros'], ['50', 'Servicios internos'], ['60', 'Equipos propios'], ['70', 'Campo y movilización'], ['80', 'Seguros y garantías']];
const TIPO_N = { EPC: 'Proyecto', OPE: 'Operación de plantas', FAB: 'Fabricación', ING: 'Ingeniería', INV: 'Investigación' };
const GN = {}; GRUPOS.forEach((g) => { GN[g[0]] = g[1]; });
const canDecide = () => frappe.user.has_role('Gerencia General') || frappe.user.has_role('Finanzas') || frappe.user.has_role('System Manager');
const APROB = { gg: 'Gerencia General', fin: 'Finanzas' };
const puedeDecidir = (k) => frappe.user.has_role('System Manager') || frappe.user.has_role(k === 'gg' ? 'Gerencia General' : 'Finanzas');

const S = { view: 'bandeja', linea: 'Todas', sel: null, tab: 'cliente', partida: null, apr: null, pdf: null, rq: '', rg: 'Todos', rlimit: 60, cform: null, cerr: [] };
let PROPS = [], PARAM = null, DOCS = {};

async function loadProps() {
  PROPS = await list('Propuesta', {
    fields: ['name', 'expediente', 'revision', 'asunto', 'alcance', 'cliente', 'lugar', 'linea', 'moneda', 'precio_final', 'costo_proyecto', 'estado_comercial', 'fecha_vence', 'aprobacion', 'aprob_gg', 'aprob_fin', 'motivo_perdida', 'docstatus', 'errores', 'modified', 'fecha_emision', 'tipo_proyecto', 'responsable_ot', 'fecha_limite_ot', 'ot_asignada', 'codigo_comercial', 'revision_anterior', 'revision_siguiente', 'motivo_cliente'],
    order_by: 'modified desc'
  });
  PROPS.forEach((p) => { p.estado_comercial = p.estado_comercial || 'En presupuesto'; });
  try { (await list('Project', { fields: ['name', 'project_name'], filters: { metasil_tipo_ot: 'Madre' } })).forEach((x) => { OTN[x.name] = x.project_name; }); } catch (e) { /* sin acceso a proyectos */ }
}
const OTN = {};
// Comercial y Oficina Técnica usan el mismo código de propuesta (PTE-MS-…); la OT tiene su propio código al pasar a PMO
const cc = (p) => (p.expediente || p.name) + ' · Rev. ' + (p.revision || '—');
const otDe = (p) => p.ot_asignada ? (OTN[p.ot_asignada] || p.ot_asignada) : '';
async function loadParam() {
  if (PARAM) return PARAM;
  PARAM = await call('frappe.client.get', { doctype: 'Parametros Oficina Tecnica', name: 'Parametros Oficina Tecnica' });
  PARAM.umbral_monto = N(PARAM.umbral_monto) || 100000; PARAM.margen_minimo = N(PARAM.margen_minimo) || 15;
  return PARAM;
}
async function getDoc(name, force) {
  if (!DOCS[name] || force) DOCS[name] = await call('frappe.client.get', { doctype: 'Propuesta', name: name });
  return DOCS[name];
}
const margen = (p) => N(p.precio_final) ? (N(p.precio_final) - N(p.costo_proyecto)) / N(p.precio_final) * 100 : null;
function reglaGerencia(p) {
  const r = [];
  if (N(p.precio_final) > PARAM.umbral_monto) r.push('la VENTA de US$ ' + fmt(p.precio_final) + ' supera el umbral de monto (US$ ' + fmt(PARAM.umbral_monto) + ')');
  const m = margen(p);
  if (m != null && m < PARAM.margen_minimo) r.push('el margen de ' + pct(m) + ' está bajo el mínimo de ' + pct(PARAM.margen_minimo));
  return r;
}
async function setv(name, vals) {
  await call('frappe.client.set_value', { doctype: 'Propuesta', name: name, fieldname: vals });
  delete DOCS[name];
}
async function comentar(name, txt) {
  try { await call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Propuesta', reference_name: name, content: txt } }); } catch (e) { /* sin bloqueo */ }
}

// ---------- marco ----------
function nav() {
  const pend = PROPS.filter((p) => p.estado_comercial === 'En aprobación' && (p.aprobacion || 'Pendiente') === 'Pendiente').length;
  const b = (v, ico, txt, extra) => '<button data-go="' + v + '"' + (S.view === v ? ' aria-current="page"' : '') + '>' + ico + esc(txt) + (extra || '') + '</button>';
  const I = (d) => '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' + d + '</svg>';
  return '<nav class="nav" aria-label="Menú del módulo comercial">' +
    '<div class="brand"><div class="logo">M</div><div><b>METASIL ERP</b><small>Módulo Comercial</small></div></div>' +
    '<span class="navh">Comercial</span>' +
    b('bandeja', I('<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>'), 'Bandeja comercial') +
    b('presupuesto', I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>'), 'Presupuestos') +
    b('aprobacion', I('<path d="M5 12l4 4L19 6"/>'), 'Aprobaciones', pend ? '<span class="badge">' + pend + '</span>' : '') +
    b('pdf', I('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>'), 'Cotizaciones PDF') +
    b('indicadores', I('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'), 'Indicadores') +
    '<span class="navh">Maestros</span>' +
    b('clientes', I('<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/>'), 'Clientes') +
    b('recursos', I('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'), 'Recursos y precios') +
    '<span class="navh">Otros módulos</span>' +
    '<a class="soft" data-route="presupuesto-meta">OT y Presupuesto META</a>' +
    '<a class="soft" data-route="material-request">Compras (requerimientos)</a>' +
    '<a class="soft" data-route="stock-entry">Almacén (salidas)</a>' +
    '<a class="soft" data-route="parametros-oficina-tecnica">Parámetros Oficina Técnica</a>' +
    '</nav>';
}
async function render() {
  host.innerHTML = '<div class="app">' + nav() + '<main class="main" id="cm-main"><div class="load">Cargando…</div></main></div>';
  const m = R.getElementById('cm-main');
  try {
    await loadParam();
    const f = { bandeja: vBandeja, presupuesto: vPresupuesto, aprobacion: vAprobacion, pdf: vPDF, clientes: vClientes, recursos: vRecursos, indicadores: vIndicadores }[S.view];
    m.innerHTML = await f();
    if (S.view === 'recursos') afterRecursos();
    if (S.view === 'clientes' && S.cq) filtrarClientes();
  } catch (e) {
    console.error(e);
    m.innerHTML = '<div class="msg r">No se pudo cargar esta pantalla: ' + esc(e.message || e) + '</div>';
  }
}
const go = async (v, extra) => { Object.assign(S, extra || {}); S.view = v; await render(); };


// ---------- Indicadores (MS-OTEC-PR-01 numeral 7.1 · MS-OTEC-PR-03 · tablero F-03) ----------
const IND_FERIADOS = ['2026-01-01', '2026-04-02', '2026-04-03', '2026-05-01', '2026-06-29', '2026-07-23', '2026-07-28', '2026-07-29', '2026-08-06', '2026-08-30', '2026-10-08', '2026-11-01', '2026-12-08', '2026-12-09', '2026-12-25'];
function indDiasUtiles(a, b) { // días útiles entre dos fechas (como NETWORKDAYS: cuenta ambos extremos)
  if (!a || !b) return null; const d0 = new Date(String(a).slice(0, 10) + 'T00:00:00'), d1 = new Date(String(b).slice(0, 10) + 'T00:00:00'); if (d1 < d0) return 0;
  let n = 0; for (let d = new Date(d0); d <= d1; d.setDate(d.getDate() + 1)) { const w = d.getDay(); const s = d.toISOString().slice(0, 10); if (w !== 0 && w !== 6 && IND_FERIADOS.indexOf(s) < 0) n++; } return n;
}
async function vIndicadores() {
  const Y = S.iyear || new Date().getFullYear();
  const P = await list('Propuesta', { fields: ['name', 'expediente', 'revision', 'estado_comercial', 'fecha_solicitud', 'fecha_emision', 'cierre_ot_fecha', 'aprob_com_fecha', 'aprob_fin_fecha', 'aprob_gg_fecha', 'errores', 'utilidad_va', 'utilidad_min', 'utilidad_max', 'absorcion_recuperada', 'absorcion', 'moneda', 'tipo_cambio', 'analisis_bases_firmado', 'coherencia_completa', 'docstatus'] });
  const H = await list('Propuesta Cotizacion', { parent: 'Propuesta', fields: ['parent', 'cotizacion', 'estado', 'costo'], filters: [['cotizacion', '!=', 'MADRE']] }).catch(() => []);
  const AB = await list('Analisis de Bases', { fields: ['propuesta', 'estado', 'fecha_firma'] }).catch(() => []);
  const hij = {}; H.forEach((h) => { if (N(h.costo) > 0) (hij[h.parent] = hij[h.parent] || []).push(h); });
  const ab = {}; AB.forEach((a) => { ab[a.propuesta] = a; });
  const em = P.filter((p) => p.fecha_emision && String(p.fecha_emision).slice(0, 4) === String(Y));
  const mes = (p) => +String(p.fecha_emision).slice(5, 7);
  const M = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const de = (m) => em.filter((p) => m === 0 || mes(p) === m);
  const soles = (p) => N(p.absorcion_recuperada || p.absorcion) * (p.moneda === 'S/' ? 1 : (N(p.tipo_cambio) || 1));
  const enRango = (p) => p.utilidad_va != null && N(p.utilidad_va) >= N(p.utilidad_min) - 1e-6 && N(p.utilidad_va) <= N(p.utilidad_max) + 1e-6;
  const cuatro = (p) => !!(p.cierre_ot_fecha && p.aprob_com_fecha && p.aprob_fin_fecha && p.aprob_gg_fecha);
  const hijasOk = (p) => (hij[p.name] || []).every((h) => h.estado === 'CONFORME');
  const abOk = (p) => { const a = ab[p.name]; if (!a || a.estado !== 'Firmado' || !a.fecha_firma) return false; const d = indDiasUtiles(p.fecha_solicitud, a.fecha_firma); return d != null && d <= 3; };
  const prom = (arr) => arr.length ? arr.reduce((t, x) => t + x, 0) / arr.length : null;
  const ratio = (L, f) => L.length ? L.filter(f).length / L.length * 100 : null;
  const rows = [
    { t: 'Propuestas emitidas', f: (L) => L.length, k: 'n' },
    { t: 'Tiempo medio de elaboración, días útiles', meta: '≤ 15', f: (L) => prom(L.map((p) => indDiasUtiles(p.fecha_solicitud, p.cierre_ot_fecha)).filter((x) => x != null)), k: 'd', ok: (v) => v <= 15 },
    { t: 'Circuito de aprobación dentro de plazo (≤ 2 días útiles)', meta: '100 %', f: (L) => ratio(L.filter((p) => p.cierre_ot_fecha && p.aprob_gg_fecha), (p) => indDiasUtiles(p.cierre_ot_fecha, p.aprob_gg_fecha) <= 2), k: '%', ok: (v) => v >= 100 },
    { t: 'Adjudicadas', f: (L) => L.filter((p) => p.estado_comercial === 'Ganada').length, k: 'n' },
    { t: 'Tasa de conversión', meta: '≥ 25 %', f: (L) => { const g = L.filter((p) => p.estado_comercial === 'Ganada').length, x = L.filter((p) => p.estado_comercial === 'Perdida').length; return g + x ? g / (g + x) * 100 : null; }, k: '%', ok: (v) => v >= 25 },
    { t: 'Dentro del rango de utilidad de su línea', meta: '≥ 90 %', f: (L) => ratio(L, enRango), k: '%', ok: (v) => v >= 90 },
    { t: 'Emitidas con las cuatro firmas', meta: '100 %', f: (L) => ratio(L, cuatro), k: '%', ok: (v) => v >= 100 },
    { t: 'Emitidas sin controles en ERROR', meta: '100 %', f: (L) => ratio(L, (p) => !N(p.errores)), k: '%', ok: (v) => v >= 100 },
    { t: 'Hijas con conformidad de su línea al emitir', meta: '100 %', f: (L) => ratio(L.filter((p) => (hij[p.name] || []).length), hijasOk), k: '%', ok: (v) => v >= 100 },
    { t: 'Análisis de bases firmado en plazo (PR-03, 2 días útiles)', meta: '≥ 90 %', f: (L) => ratio(L, abOk), k: '%', ok: (v) => v >= 90 },
    { t: 'Emitidas con la hoja de coherencia completa (PR-03)', meta: '100 %', f: (L) => ratio(L, (p) => !!p.coherencia_completa), k: '%', ok: (v) => v >= 100 },
    { t: 'Absorción comprometida en soles (adjudicadas)', meta: '≥ meta anual', f: (L) => L.filter((p) => p.estado_comercial === 'Ganada').reduce((t, p) => t + soles(p), 0), k: 's' }
  ];
  const cell = (r, m) => { const v = r.f(de(m)); if (v == null || (r.k !== 'n' && r.k !== 's' && de(m).length === 0)) return '<td class="n sub">—</td>'; const txt = r.k === 'n' ? fmt(v, 0) : (r.k === 'd' ? fmt(v, 1) : (r.k === 's' ? fmt(v, 0) : fmt(v, 0) + ' %')); const col = r.ok ? (r.ok(v) ? '#1F7A4D' : '#B42318') : ''; return '<td class="n"' + (col ? ' style="color:' + col + ';font-weight:600"' : '') + '>' + txt + '</td>'; };
  let acum = 0; const acumRow = M.map((m) => { acum += rows[11].f(de(m)); return '<td class="n">' + fmt(acum, 0) + '</td>'; }).join('');
  const yrs = [Y - 1, Y, Y + 1];
  let h = '<div class="head"><div class="t"><span class="crumb">Comercial › Indicadores</span><h1>Indicadores de propuestas</h1><span class="sub">MS-OTEC-PR-01 numeral 7.1 y MS-OTEC-PR-03, por mes de emisión. Se calculan solos con las propuestas del ERP. Verde: cumple la meta; rojo: no la cumple.</span></div>' +
    '<div class="row">' + yrs.map((y) => '<button class="chip" data-iy="' + y + '" aria-pressed="' + (y === Y) + '">' + y + '</button>').join('') + '</div></div>';
  h += '<div class="tw"><table><thead><tr><th>Indicador</th><th>Meta</th>' + ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'].map((x) => '<th class="n">' + x + '</th>').join('') + '<th class="n">Año</th></tr></thead><tbody>' +
    rows.map((r) => '<tr><td>' + esc(r.t) + '</td><td class="sub">' + esc(r.meta || '') + '</td>' + M.map((m) => cell(r, m)).join('') + cell(r, 0) + '</tr>').join('') +
    '<tr><td>Absorción comprometida acumulada del año, S/</td><td class="sub">≥ meta anual</td>' + acumRow + '<td class="n"><b>' + fmt(acum, 0) + '</b></td></tr>' +
    '</tbody></table></div>';
  h += '<div class="msg b">La absorción se mide también en soles, no solo en porcentaje: cuando el precio se negocia a la baja, el porcentaje se mantiene pero el monto cae. La absorción devengada sobre la presupuestada (obras en curso, meta ≥ 95 %) se medirá con el avance de las OT en Proyectos.</div>';
  const det = em.slice().sort((a, b) => String(b.fecha_emision).localeCompare(String(a.fecha_emision)));
  h += '<div class="box"><h2>Propuestas emitidas en ' + Y + ' (' + det.length + ')</h2><div class="tw"><table><thead><tr><th>Propuesta</th><th>Emitida</th><th>Estado</th><th class="n">Días de elaboración</th><th class="n">Días del circuito</th><th>Utilidad en rango</th><th>4 firmas</th><th>Sin ERROR</th><th>Hijas F-05</th><th>Análisis de bases</th><th class="n">Absorción S/</th></tr></thead><tbody>' +
    (det.length ? det.map((p) => { const de1 = indDiasUtiles(p.fecha_solicitud, p.cierre_ot_fecha), de2 = (p.cierre_ot_fecha && p.aprob_gg_fecha) ? indDiasUtiles(p.cierre_ot_fecha, p.aprob_gg_fecha) : null; const sn = (b) => b ? '✓' : '✗'; return '<tr><td class="mono">' + esc(p.name) + '</td><td>' + esc(frappe.datetime.str_to_user(p.fecha_emision)) + '</td><td>' + esc(p.estado_comercial) + '</td><td class="n">' + (de1 == null ? '—' : de1) + '</td><td class="n">' + (de2 == null ? '—' : de2) + '</td><td>' + sn(enRango(p)) + '</td><td>' + sn(cuatro(p)) + '</td><td>' + sn(!N(p.errores)) + '</td><td>' + ((hij[p.name] || []).length ? sn(hijasOk(p)) : 'sin hijas') + '</td><td>' + (ab[p.name] ? esc(ab[p.name].estado) : '—') + '</td><td class="n">' + fmt(soles(p), 0) + '</td></tr>'; }).join('') : '<tr><td colspan="11" class="empty">No hay propuestas emitidas en este año.</td></tr>') + '</tbody></table></div></div>';
  return h;
}
host.addEventListener('click', async (ev) => { const b = ev.target.closest('[data-iy]'); if (!b || !host.contains(b)) return; S.iyear = +b.dataset.iy; await render(); });

// ---------- 1 · Bandeja ----------
async function vBandeja() {
  const lin = ['Todas', 'Fabricación', 'Proyecto', 'Ingeniería', 'Investigación'];
  const vis = PROPS.filter((p) => S.linea === 'Todas' || ({ 'PROY-SA': 'Proyecto', 'PROY-PU': 'Proyecto', 'OPE': 'Proyecto', 'FAB': 'Fabricación', 'ING': 'Ingeniería', 'INV': 'Investigación' })[p.linea] === S.linea);
  const sum = (st) => vis.filter((p) => st.indexOf(p.estado_comercial) >= 0).reduce((a, p) => a + N(p.precio_final), 0);
  const nG = vis.filter((p) => p.estado_comercial === 'Ganada').length, nP = vis.filter((p) => p.estado_comercial === 'Perdida').length;
  const nA = vis.filter((p) => p.estado_comercial === 'En aprobación' && (p.aprobacion || 'Pendiente') === 'Pendiente').length;
  let h = '<div class="head"><div class="t"><span class="crumb">Comercial › Bandeja</span><h1>Bandeja comercial</h1><span class="sub">Cada tarjeta es una propuesta (cotización). Muévela de columna desde su pantalla de presupuesto, aprobación o PDF.</span></div>' +
    '<div class="row"><button class="btn" data-act="refrescar">Actualizar</button><button class="btn pri" data-act="nueva">+ Nueva solicitud</button></div></div>';
  h += '<div class="kpis">' +
    '<div class="kpi"><span>Cartera activa (VENTA)</span><b>US$ ' + fmt(sum(['En presupuesto', 'En aprobación', 'Emitida'])) + '</b><small>en presupuesto, aprobación y emitidas</small></div>' +
    '<div class="kpi"><span>Emitidas esperando respuesta</span><b>' + vis.filter((p) => p.estado_comercial === 'Emitida').length + '</b><small>cotizaciones con el cliente</small></div>' +
    '<div class="kpi"><span>Pendientes de Gerencia</span><b style="color:#C2410C">' + nA + '</b><small>toda cotización pasa por Gerencia</small></div>' +
    '<div class="kpi"><span>Tasa de éxito</span><b>' + (nG + nP ? Math.round(nG / (nG + nP) * 100) + ' %' : '—') + '</b><small>ganadas / (ganadas + perdidas)</small></div></div>';
  h += '<div class="chips"><span class="sub">Línea de negocio:</span>' + lin.map((l) => '<button class="chip" data-linea="' + esc(l) + '" aria-pressed="' + (S.linea === l) + '">' + esc(l) + '</button>').join('') + '</div>';
  h += '<div class="board"><div class="cols">' + COLS.map((c) => {
    const cs = vis.filter((p) => p.estado_comercial === c[0]);
    return '<section class="col" aria-label="' + esc(c[0]) + '"><div class="colh"><span class="dot" style="background:' + c[1] + '"></span><h2>' + esc(c[0]) + '</h2><span class="cnt">' + cs.length + '</span></div>' +
      (cs.length ? cs.map(card).join('') : '<span class="note" style="padding:4px">Sin propuestas</span>') + '</section>';
  }).join('') + '</div></div>';
  return h;
}
function card(p) {
  let nota = '', cls = '', alerta = false;
  if (p.estado_comercial === 'En aprobación') {
    const a = p.aprobacion || 'Pendiente';
    if (a === 'Pendiente') { const fx = [['aprob_fin', 'Finanzas'], ['aprob_gg', 'Gerencia General']].filter((x) => p[x[0]] !== 'Aprobada').map((x) => x[1]); nota = 'Esperando a ' + (fx[0] || 'Finanzas'); cls = 'a'; alerta = true; }
    else if (a === 'Aprobada') { nota = 'Aprobada · lista para emitir'; cls = 'g'; }
  } else if (p.estado_comercial === 'En presupuesto') {
    if (p.aprobacion === 'Observada') { nota = 'Observada por Gerencia'; cls = 'a'; }
    else if (N(p.errores) > 0) { nota = p.errores + ' errores en controles'; cls = 'a'; }
    else if (p.docstatus === 0) nota = 'Borrador';
  } else if (p.estado_comercial === 'Oportunidad') { nota = p.responsable_ot ? 'En Oficina Técnica · ' + p.responsable_ot.split('@')[0] + (p.fecha_limite_ot ? ' · límite ' + fdate(p.fecha_limite_ot) : '') : 'Esperando que Oficina Técnica la acepte' + (p.fecha_limite_ot ? ' · límite ' + fdate(p.fecha_limite_ot) : ''); cls = p.responsable_ot ? '' : 'a'; }
  else if (p.estado_comercial === 'Ganada') { nota = p.ot_asignada ? 'OT ' + otDe(p) + ' · en PMO' : 'Ganada · falta enviar a Proyectos'; cls = p.ot_asignada ? 'g' : 'a'; }
  else if (p.estado_comercial === 'Perdida' && p.motivo_perdida) nota = 'Motivo: ' + p.motivo_perdida;
  else if (p.estado_comercial === 'Emitida' && p.fecha_emision) nota = 'Emitida el ' + fdate(p.fecha_emision);
  if (p.revision_anterior && p.estado_comercial === 'En presupuesto' && !/^Observada/.test(nota)) { nota = 'Rev. ' + (p.revision || '') + ' · el cliente pidió cambios a la anterior'; cls = 'a'; }
  const tit = p.asunto || (p.alcance || '').slice(0, 70) || p.name;
  const dest = p.estado_comercial === 'En aprobación' ? 'aprobacion' : (p.estado_comercial === 'Emitida' ? 'pdf' : 'presupuesto');
  return '<button class="card' + (alerta ? ' alert' : '') + '" data-open="' + esc(p.name) + '" data-dest="' + dest + '">' +
    '<span style="display:flex;justify-content:space-between;gap:8px"><span class="mono">' + esc(cc(p)) + '</span></span>' +
    '<span class="ct">' + esc(tit) + '</span>' +
    '<span class="sub" style="font-size:12px">' + esc(p.cliente || 'Sin cliente') + (p.lugar ? ' · ' + esc(p.lugar.split('·')[0].trim()) : '') + '</span>' +
    '<span class="tag">' + esc((p.tipo_proyecto ? TIPO_N[p.tipo_proyecto] + ' · ' : '') + (LINEAS[p.linea] || p.linea || '—')) + '</span>' +
    '<span class="amt">' + (N(p.precio_final) ? 'US$ ' + fmt(p.precio_final) : 'Por presupuestar') + '</span><span class="note">Respuesta: ' + fdate(p.fecha_vence) + '</span>' +
    (nota ? '<span class="note ' + cls + '">' + esc(nota) + '</span>' : '') + '</button>';
}

// ---------- Nueva solicitud de presupuesto (Comercial → OT) ----------
const DOC_TIPOS = 'TDR / bases\nBases y anexos\nPlanos\nEspecificaciones técnicas\nMetrados del cliente\nCronograma\nConsultas y absoluciones\nOtro';
const DOCF = [ { fieldname: 'tipo', label: 'Tipo', fieldtype: 'Select', options: DOC_TIPOS, reqd: 1, in_list_view: 1, columns: 2, default: 'Planos' }, { fieldname: 'descripcion', label: 'Descripción', fieldtype: 'Data', in_list_view: 1, columns: 3 }, { fieldname: 'archivo', label: 'Archivo', fieldtype: 'Attach', in_list_view: 1, columns: 2 }, { fieldname: 'enlace', label: 'Enlace (OneDrive, SharePoint…)', fieldtype: 'Data', options: 'URL', in_list_view: 1, columns: 2 }, { fieldname: 'revision', label: 'Revisión', fieldtype: 'Data', in_list_view: 1, columns: 1 }, { fieldname: 'fecha', label: 'Fecha de recepción', fieldtype: 'Date' } ];
const docsLimpios = (rows) => (rows || []).filter((r) => r && (r.archivo || r.enlace)).map((r) => ({ tipo: r.tipo || 'Otro', descripcion: r.descripcion || '', archivo: r.archivo || null, enlace: r.enlace || null, revision: r.revision || '', fecha: r.fecha || null }));
async function editarDocs(name) {
  const d = await getDoc(name, true);
  const dlg = new frappe.ui.Dialog({ title: 'Documentos del cliente · ' + name, size: 'extra-large', fields: [ { fieldname: 'ayuda', fieldtype: 'HTML', options: '<p class="text-muted">Una fila por documento, con su archivo o su enlace. No se puede subir una carpeta: para juegos grandes de planos pega el enlace de la carpeta compartida en OneDrive o SharePoint, o súbela comprimida en un ZIP.</p>' }, { fieldname: 'docs', label: 'Documentos', fieldtype: 'Table', fields: DOCF, data: (d.documentos_cliente || []).map((r) => ({ tipo: r.tipo, descripcion: r.descripcion, archivo: r.archivo, enlace: r.enlace, revision: r.revision, fecha: r.fecha })) } ], primary_action_label: 'Guardar', primary_action: async (v) => { try { dlg.disable_primary_action(); const rows = docsLimpios(v.docs); await setv(name, { documentos_cliente: rows }); await comentar(name, 'Comercial actualizó los documentos del cliente (' + rows.length + ').'); dlg.hide(); toast('Documentos guardados'); await render(); } catch (e) { dlg.enable_primary_action(); frappe.msgprint('No se pudo guardar: ' + esc(e.message || e)); } } });
  dlg.show();
}
async function nuevaSolicitud() {
  const fases = await list('Fase de Ejecucion', { fields: ['name', 'nombre', 'aplica_a', 'orden'], filters: { activa: 1 }, order_by: 'orden asc' });
  const TIPOS = [{ value: 'EPC', label: 'Proyecto · ingeniería, procura y construcción' }, { value: 'FAB', label: 'Fabricación' }, { value: 'ING', label: 'Ingeniería' }, { value: 'INV', label: 'Investigación' }];
  const dlg = new frappe.ui.Dialog({ title: 'Nueva solicitud de presupuesto', size: 'large', fields: [
    { fieldname: 'cliente', label: 'Cliente', fieldtype: 'Link', options: 'Customer', reqd: 1, description: 'Si es un cliente nuevo, créalo aquí mismo (+ Crear nuevo) o en Clientes.' },
    { fieldname: 'linea_negocio', label: 'Línea de negocio', fieldtype: 'Select', options: 'Proyectos y operación de plantas\nIngeniería\nFabricación metalmecánica\nInvestigaciones metalúrgicas', reqd: 1, default: 'Proyectos y operación de plantas', description: 'Define las fases del META que arma Oficina Técnica.' },
    { fieldname: 'modalidad', label: 'Modalidad', fieldtype: 'Select', options: 'Suma alzada\nPrecios unitarios\nPor período', reqd: 1, default: 'Suma alzada', description: 'Por período = operación de plantas (clave OPE): se cotiza por tarifa mensual.' }, { fieldname: 'tipo_ingenieria', label: 'Tipo de ingeniería', fieldtype: 'Select', options: '\nConceptual\nBásica\nDetalle', depends_on: "eval:doc.linea_negocio=='Ingeniería'", mandatory_depends_on: "eval:doc.linea_negocio=='Ingeniería'", description: 'Solo línea ING. No cambia las fases: las fases son las disciplinas.' },
    { fieldname: 'asunto', label: 'Asunto (título corto)', fieldtype: 'Data', reqd: 1 },
    { fieldname: 'alcance', label: 'Alcance según el TDR', fieldtype: 'Small Text' },
    { fieldtype: 'Column Break' },
    { fieldname: 'tdr', label: 'TDR (términos de referencia)', fieldtype: 'Attach' }, { fieldname: 'documentos', label: 'Otros documentos del cliente', fieldtype: 'Table', fields: DOCF, data: [], description: 'Planos, bases, especificaciones… Un archivo o un enlace por fila. No se sube una carpeta: usa un ZIP o el enlace de OneDrive/SharePoint.' },
    { fieldname: 'tipo_oportunidad', label: 'Tipo de oportunidad', fieldtype: 'Select', options: 'Invitación a licitar\nSolicitud de cotización\nIniciativa propia', reqd: 1, default: 'Solicitud de cotización' },
    { fieldname: 'fecha_presentacion', label: 'Fecha límite de presentación al cliente', fieldtype: 'Date' },
    { fieldname: 'fecha_limite_ot', label: 'Fecha límite para Oficina Técnica', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'fecha_vence', label: 'Respuesta al cliente requerida el', fieldtype: 'Date' },
    { fieldname: 'ref_cliente', label: 'Referencia del cliente (RFQ)', fieldtype: 'Data' },
    { fieldname: 'atencion', label: 'Atención (contacto y cargo)', fieldtype: 'Data' },
    { fieldname: 'lugar', label: 'Lugar de ejecución', fieldtype: 'Data' }],
    primary_action_label: 'Enviar a Oficina Técnica',
    primary_action: async (v) => {
      try {
        dlg.disable_primary_action();
        const c = await call('frappe.client.get_value', { doctype: 'Customer', filters: { name: v.cliente }, fieldname: ['metasil_codigo_cliente'] });
        const cod = (c && c.metasil_codigo_cliente) || 'CCC';
        const yy = String(new Date().getFullYear()).slice(2);
        let mx = 0; (await list('Propuesta', { fields: ['expediente'] })).forEach((p) => { const m = /^PE-MS-\d+-(\d{2})-(\d{3})$/.exec(p.expediente || '') || /^PTE-MS-\d*?(\d{2})-(\d{3})$/.exec(p.expediente || ''); /* MS-OTEC-PR-01: PE-MS-CCC-AA-NNN, correlativo anual */ if (m && m[1] === yy) mx = Math.max(mx, +m[2]); });
        const exp = 'PE-MS-' + String(cod).padStart(3, '0') + '-' + yy + '-' + String(mx + 1).padStart(3, '0');
        const LNC = { 'Proyectos y operación de plantas': 'PROY', 'Ingeniería': 'ING', 'Fabricación metalmecánica': 'FAB', 'Investigaciones metalúrgicas': 'INV' }[v.linea_negocio] || 'PROY';
        v.tipo_proyecto = LNC === 'PROY' ? (v.modalidad === 'Por período' ? 'OPE' : 'EPC') : LNC;
        const lineaClave = LNC === 'PROY' ? (v.modalidad === 'Precios unitarios' ? 'PROY-PU' : (v.modalidad === 'Por período' ? 'OPE' : 'PROY-SA')) : LNC;
        const est = fases.filter((f) => f.aplica_a === v.tipo_proyecto).map((f) => ({ codigo: f.name, nombre: f.nombre, ambito: 'MADRE' }));
        /* A-01: la fase de gestión ya viene en las fases fijas de la línea */
        const LIN = { EPC: 'PROY-SA', FAB: 'FAB', ING: 'ING', INV: 'INV' };
        const doc = { doctype: 'Propuesta', expediente: exp, revision: 'B', cliente: v.cliente, asunto: v.asunto, alcance: v.alcance || '', lugar: v.lugar || '', linea: lineaClave, linea_negocio: v.linea_negocio, modalidad: v.modalidad, tipo_oportunidad: v.tipo_oportunidad, fecha_presentacion: v.fecha_presentacion || null, decision: 'Participa', motivo_decision: 'Se participa: se envía a Oficina Técnica', decidio: frappe.session.user_fullname || frappe.session.user, fecha_decision: frappe.datetime.get_today(), tipo_ingenieria: v.linea_negocio === 'Ingeniería' ? (v.tipo_ingenieria || null) : null, venta: 'EXTERNA', moneda: 'US$', tipo_cambio: 3.75,
          regimen_mo: v.tipo_proyecto === 'EPC' ? 'CC' : 'RG', plazo_meses: 1, igv: 18, fecha_corte: today(), responsable: 'Oficina Técnica', estado_comercial: 'Oportunidad', tipo_proyecto: v.tipo_proyecto, tdr: v.tdr || null, documentos_cliente: docsLimpios(v.documentos),
          fecha_limite_ot: v.fecha_limite_ot, fecha_vence: v.fecha_vence || null, ref_cliente: v.ref_cliente || '', atencion: v.atencion || '', solicitado_por: frappe.session.user, fecha_solicitud: now(),
          fases: est, items: [{ codigo: '00', entregable: 'Toda la orden de trabajo, sin atribución a un entregable' }], cotizaciones: [{ cotizacion: 'MADRE', alcance: (v.asunto || '').slice(0, 140) }] };
        const r = await call('frappe.client.insert', { doc: doc });
        await comentar(r.name, 'Solicitud de presupuesto ' + r.name + ' enviada a Oficina Técnica (tipo ' + (TIPO_N[v.tipo_proyecto] || v.tipo_proyecto) + ', fecha límite ' + fdate(v.fecha_limite_ot) + ').');
        dlg.hide(); toast('Propuesta ' + r.name + ' enviada a Oficina Técnica'); await loadProps(); await render();
      } catch (e) { dlg.enable_primary_action(); frappe.msgprint('No se pudo crear la solicitud: ' + esc(e.message || e)); }
    } });
  dlg.show();
}

// ---------- 2 · Presupuesto META / VENTA ----------
function picker(cur, act) {
  return '<label style="max-width:520px">Propuesta<select data-pick="' + act + '">' + PROPS.map((p) => '<option value="' + esc(p.name) + '"' + (p.name === cur ? ' selected' : '') + '>' + esc(cc(p) + ' · ' + (p.asunto || p.cliente || '')) + '</option>').join('') + '</select></label>';
}
function filasCliente(d) {
  const fases = {}; (d.fases || []).forEach((f) => { fases[f.codigo] = f.nombre; });
  const items = {}; (d.items || []).forEach((i) => { items[i.codigo] = i.entregable; });
  const meta = {}, fz = {}, it = {}, claves = {};
  const TH = {}; (d.cotizaciones || []).forEach((c) => { TH[c.cotizacion] = c; });
  const fM = (r) => (r.cotizacion && r.cotizacion !== 'MADRE' && TH[r.cotizacion] && TH[r.cotizacion].fase_madre) ? TH[r.cotizacion].fase_madre : r.fase;
  const iM = (r) => (r.cotizacion && r.cotizacion !== 'MADRE' && TH[r.cotizacion] && TH[r.cotizacion].item_madre) ? TH[r.cotizacion].item_madre : r.item;
  (d.partidas || []).forEach((p) => { const k = p.codigo_cliente || ('· ' + p.clave); meta[k] = (meta[k] || 0) + N(p.costo_madre); fz[k] = fz[k] || fM(p); it[k] = it[k] || iM(p); (claves[k] = claves[k] || []).push(p.clave); });
  (d.sin_apu || []).forEach((s) => { if (!s.codigo_cliente) return; const k = s.codigo_cliente; meta[k] = (meta[k] || 0) + N(s.importe_madre); fz[k] = fz[k] || fM(s); it[k] = it[k] || iM(s) || '00'; });
  const rows = (d.cuadro || []).map((c) => ({ cod: c.codigo, desc: c.descripcion, und: c.und, met: N(c.metrado), puv: N(c.precio_unitario), venta: N(c.parcial), meta: meta[c.codigo] || 0, fase: fz[c.codigo] || '—', item: it[c.codigo] || '00', clave: (claves[c.codigo] || [])[0] }));
  const groups = [];
  const itemsOrd = [...new Set(rows.map((r) => r.item))];
  itemsOrd.forEach((iK) => {
    const ir = rows.filter((r) => r.item === iK);
    groups.push({ t: 'g1', id: iK, desc: items[iK] || 'Ítem ' + iK, meta: ir.reduce((a, r) => a + r.meta, 0), venta: ir.reduce((a, r) => a + r.venta, 0) });
    [...new Set(ir.map((r) => r.fase))].forEach((fK) => {
      const fr = ir.filter((r) => r.fase === fK);
      groups.push({ t: 'g2', id: fK, desc: 'Fase · ' + (fases[fK] || fK), meta: fr.reduce((a, r) => a + r.meta, 0), venta: fr.reduce((a, r) => a + r.venta, 0) });
      fr.forEach((r) => groups.push(Object.assign({ t: 'p' }, r)));
    });
  });
  return { groups: groups, metaRows: rows.reduce((a, r) => a + r.meta, 0), ventaRows: rows.reduce((a, r) => a + r.venta, 0) };
}
// ---------- Cronograma de licitación (provisional: la estructura final se define con el área usuaria) ----------
// uno por expediente, en su propio documento: lo comparten todas las revisiones y se edita aunque la propuesta esté validada
const CRONO = {};
const HITOS_BASE = ['Convocatoria o invitación', 'Visita técnica', 'Plazo de consultas', 'Absolución de consultas', 'Entrega del presupuesto por Oficina Técnica', 'Revisión y aprobación interna', 'Presentación de la oferta', 'Otorgamiento de la buena pro'];
const cronoKey = (d) => d.expediente || d.name;
async function cronoDe(d) {
  const k = cronoKey(d);
  if (!(k in CRONO)) {
    const r = await call('frappe.client.get_list', { doctype: 'Cronograma de Licitacion', filters: { expediente: k }, fields: ['name'], limit_page_length: 1 });
    CRONO[k] = r.length ? await call('frappe.client.get', { doctype: 'Cronograma de Licitacion', name: r[0].name }) : null;
  }
  return CRONO[k];
}
async function cronoGuardar(k) {
  try { CRONO[k] = await call('frappe.client.save', { doc: CRONO[k] }); toast('Cronograma guardado'); } catch (e) { delete CRONO[k]; toast('No se pudo guardar el cronograma: ' + (e.message || e), 'red'); }
  await render();
}
async function cronoBox(d) {
  const c = await cronoDe(d);
  let h = '<div class="box" style="margin:10px 0"><h2 style="margin:0 0 4px">Cronograma de licitación <span class="st gy">provisional</span></h2>';
  if (!c) return h + '<span class="sub">Esta propuesta aún no tiene cronograma.</span><div class="row" style="margin-top:6px"><button class="btn" data-cr="crear">Crear cronograma con hitos base</button></div></div>';
  const hoy = frappe.datetime.get_today(), en3 = frappe.datetime.add_days(hoy, 3);
  const alerta = (x) => x.estado !== 'Pendiente' || !x.fecha ? '' : (x.fecha < hoy ? '<span class="st rd">Vencido</span>' : (x.fecha <= en3 ? '<span class="st am">Próximo</span>' : ''));
  const inp = (i, f, v, tp) => '<input data-crf="' + f + '" data-cri="' + i + '" type="' + tp + '" value="' + esc(v == null ? '' : String(v)) + '" style="width:100%">';
  h += '<span class="sub">Hitos de la licitación con fecha y responsable. Se guarda al cambiar cada dato; lo comparten todas las revisiones de este expediente.</span><div class="tw"><table style="min-width:1150px"><thead><tr><th style="min-width:280px">Hito</th><th>Fecha</th><th>Hora</th><th>Responsable</th><th style="min-width:120px">Estado</th><th>Observación</th><th></th><th></th></tr></thead><tbody>' +
    (c.hitos || []).map((x, i) => '<tr><td>' + inp(i, 'hito', x.hito, 'text') + '</td><td>' + inp(i, 'fecha', x.fecha, 'date') + '</td><td>' + inp(i, 'hora', (x.hora || '').slice(0, 5), 'time') + '</td><td>' + inp(i, 'responsable', x.responsable, 'text') + '</td><td><select data-crf="estado" data-cri="' + i + '">' + ['Pendiente', 'Cumplido', 'No aplica'].map((o) => '<option' + (x.estado === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></td><td>' + inp(i, 'observacion', x.observacion, 'text') + '</td><td>' + alerta(x) + '</td><td><button class="btn" data-cr="borrar" data-cri="' + i + '" aria-label="Quitar hito">×</button></td></tr>').join('') +
    '</tbody></table></div><div class="row"><button class="btn" data-cr="agregar">+ Agregar hito</button></div></div>';
  return h;
}
host.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-cr]'); if (!b || !host.contains(b)) return;
  const d = await getDoc(S.sel); const k = cronoKey(d);
  if (b.dataset.cr === 'crear') {
    CRONO[k] = { doctype: 'Cronograma de Licitacion', expediente: k, propuesta: d.name, cliente: d.cliente || '', hitos: HITOS_BASE.map((n) => ({ hito: n, estado: 'Pendiente', fecha: n.indexOf('Oficina Técnica') >= 0 ? (d.fecha_limite_ot || null) : null })) };
  } else if (b.dataset.cr === 'agregar') { CRONO[k].hitos.push({ hito: 'Nuevo hito', estado: 'Pendiente' }); }
  else if (b.dataset.cr === 'borrar') { CRONO[k].hitos.splice(+b.dataset.cri, 1); }
  else return;
  CRONO[k].propuesta = d.name;
  await cronoGuardar(k);
});
host.addEventListener('change', async (ev) => {
  const t = ev.target; if (!t.dataset.crf) return;
  const d = await getDoc(S.sel); const k = cronoKey(d); const x = CRONO[k] && CRONO[k].hitos[+t.dataset.cri]; if (!x) return;
  x[t.dataset.crf] = t.value || null;
  await cronoGuardar(k);
});
async function vPresupuesto() {
  if (!PROPS.length) return '<div class="empty">Todavía no hay propuestas. <button class="btn pri" data-act="nueva">+ Nueva solicitud</button></div>';
  S.sel = S.sel || PROPS[0].name;
  const d = await getDoc(S.sel);
  const p = PROPS.find((x) => x.name === S.sel) || d;
  const m = margen(d);
  const est = p.estado_comercial || 'En presupuesto';
  let h = '<div class="head"><div class="t"><span class="crumb">Presupuestos › ' + esc(cc(d)) + (d.ot_asignada ? ' · OT ' + esc(otDe(d)) : '') + '</span><h1>' + esc(d.asunto || (d.alcance || '').slice(0, 80)) + '</h1>' +
    '<span class="sub">' + esc(d.cliente || '') + (d.lugar ? ' · ' + esc(d.lugar) : '') + ' · ' + esc(d.linea_negocio || LINEAS[d.linea] || d.linea) + (d.modalidad ? ' · ' + esc(d.modalidad) : '') + ' · Moneda ' + esc(d.moneda) + ' · T.C. ' + fmt(d.tipo_cambio, 3) + ' · ' + (d.docstatus === 1 ? '<span class="st ok">Validada</span>' : d.docstatus === 2 ? '<span class="st rd">Cancelada</span>' : '<span class="st am">Borrador</span>') + ' <span class="st bl">' + esc(est) + '</span></span></div>' +
    '<div class="row">' + picker(d.name, 'sel') + '</div></div>';
  h += '<div class="row"><button class="btn" data-act="abrir" data-name="' + esc(d.name) + '">Abrir en Oficina Técnica</button><button class="btn" data-act="docs" data-name="' + esc(d.name) + '">Documentos del cliente (' + ((d.documentos_cliente || []).length + (d.tdr ? 1 : 0)) + ')</button><button class="btn" data-act="csv">Exportar Excel (CSV)</button>' +
    (d.docstatus === 1 && (est === 'En presupuesto' || est === 'Oportunidad') ? '<button class="btn pri" data-act="enviar">Aprobar y remitir (firma 2)</button>' : (d.docstatus === 0 ? '<span class="sub" style="align-self:center">La firma 2 se habilita cuando Oficina Técnica valida la propuesta.</span>' : '')) +
    (est === 'En aprobación' ? '<button class="btn" data-go="aprobacion">Ver aprobación →</button>' : '') + '</div>';
  h += historialRev(d);
  h += await cronoBox(d);
  if (d.aprobacion === 'Observada' && d.comentario_gerencia) h += '<div class="msg a"><b>No aprobada · volvió a Comercial:</b> ' + esc(d.comentario_gerencia) + '</div>';
  h += '<div class="kpis">' +
    '<div class="kpi"><span>Costo directo</span><b>' + fmt(d.costo_directo) + '</b><small>partidas y costos sin APU</small></div>' +
    '<div class="kpi"><span>Gastos generales de obra</span><b>' + fmt(d.gg_meta) + '</b><small>fase de gestión de la línea</small></div>' +
    '<div class="kpi hi"><span>META (costo del proyecto)</span><b>' + fmt(d.costo_proyecto) + '</b><small>pasa a la OT como línea base</small></div>' +
    '<div class="kpi"><span>Utilidad · ' + pct(d.utilidad_va) + '</span><b>' + fmt(d.utilidad_venta || d.utilidad_madre) + '</b><small>consolidada ' + fmt(d.utilidad_consolidada) + '</small></div>' +
    '<div class="kpi hi"><span>VENTA sin IGV</span><b>' + fmt(d.precio_final) + '</b><small>margen sobre venta ' + pct(m) + '</small></div></div>';
  h += '<div class="tabs" role="tablist">' + [['cliente', 'Vista cliente · Ítem › Fase › Partida'], ['control', 'Vista control · Partidas de control']].map((t) => '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>').join('') + '</div>';
  if (S.tab === 'cliente') {
    const F = filasCliente(d);
    h += '<div class="tw"><table><thead><tr><th>Código</th><th>Descripción</th><th>Und</th><th class="n">Metrado</th><th class="n">P.U. META</th><th class="n">Parcial META</th><th class="n">P.U. VENTA</th><th class="n">Parcial VENTA</th></tr></thead><tbody>' +
      F.groups.map((g) => g.t !== 'p' ? '<tr class="' + g.t + '"><td>' + esc(g.id) + '</td><td colspan="4">' + esc(g.desc) + '</td><td class="n">' + fmt(g.meta) + '</td><td></td><td class="n">' + fmt(g.venta) + '</td></tr>' :
        '<tr class="pick' + (S.partida === g.clave && g.clave ? ' sel' : '') + '"' + (g.clave ? ' data-partida="' + esc(g.clave) + '"' : '') + '><td class="mono">' + esc(g.cod) + '</td><td>' + esc(g.desc) + '</td><td>' + esc(g.und) + '</td><td class="n">' + fmt(g.met) + '</td><td class="n">' + (g.met ? fmt(g.meta / g.met) : '—') + '</td><td class="n">' + fmt(g.meta) + '</td><td class="n">' + fmt(g.puv) + '</td><td class="n">' + fmt(g.venta) + '</td></tr>').join('') +
      '<tr class="g2"><td></td><td colspan="4">Costo directo del cuadro</td><td class="n">' + fmt(F.metaRows) + '</td><td></td><td class="n">' + fmt(F.ventaRows) + '</td></tr>' +
      '<tr class="g2"><td></td><td colspan="4">Gastos generales (META: GG de obra y costos sin código del cliente)</td><td class="n">' + fmt(N(d.costo_proyecto) - F.metaRows) + '</td><td></td><td class="n">' + fmt(d.gg_cliente) + '</td></tr>' +
      '<tr class="g2"><td></td><td colspan="4">Utilidad</td><td class="n">—</td><td></td><td class="n">' + fmt(N(d.precio_final) - F.ventaRows - N(d.gg_cliente)) + '</td></tr>' +
      '<tr class="tot"><td></td><td colspan="4">Total presupuesto</td><td class="n">' + fmt(d.costo_proyecto) + '</td><td></td><td class="n">' + fmt(d.precio_final) + '</td></tr></tbody></table></div>';
    h += '<span class="sub">Toca una partida para ver su APU abajo. Para cambiar cantidades o precios usa “Abrir en Oficina Técnica”.</span>';
    if (S.partida) h += apuPanel(d, S.partida);
  } else {
    const lb = (d.linea_base || []).filter((r) => r.cotizacion === 'MADRE');
    const by = {}; lb.forEach((r) => { const k = r.partida; by[k] = by[k] || { cod: k, nom: r.nombre_partida, m: 0 }; by[k].m += N(r.monto); });
    const arr = Object.values(by).sort((a, b) => b.m - a.m), tot = arr.reduce((a, r) => a + r.m, 0);
    h += '<div class="tw"><table><thead><tr><th>Partida</th><th>Partida de control</th><th class="n">META US$</th><th style="width:30%">Peso en el META</th></tr></thead><tbody>' +
      arr.map((r) => '<tr><td class="mono">' + esc(r.cod) + '</td><td>' + esc(r.nom) + '</td><td class="n">' + fmt(r.m) + '</td><td><div style="display:flex;gap:8px;align-items:center"><div class="bar" style="flex:1"><i style="width:' + (tot ? r.m / tot * 100 : 0).toFixed(1) + '%"></i></div><span class="sub">' + pct(tot ? r.m / tot * 100 : 0) + '</span></div></td></tr>').join('') +
      '<tr class="tot"><td></td><td>Total META · pasa a la OT como línea base</td><td class="n">' + fmt(tot) + '</td><td></td></tr></tbody></table></div>';
  }
  return h;
}
function apuPanel(d, clave) {
  const p = (d.partidas || []).find((x) => x.clave === clave); if (!p) return '';
  const rec = {}; (d.recursos || []).forEach((r) => { rec[r.recurso + '|' + r.regimen] = r; });
  const lim = N(PARAM.desvio) || 15;
  const ls = (d.apu || []).filter((a) => a.clave === clave);
  return '<div class="box"><div class="head"><div class="t"><h2>APU · Partida ' + esc(p.codigo_cliente || clave) + ' (' + esc(clave) + ')</h2><span class="sub">' + esc(p.descripcion) + ' · P.U. META US$ ' + fmt(p.precio_unitario) + ' / ' + esc(p.und) + ' · MO unitaria ' + fmt(p.mo_unitaria, 4) + '</span></div>' +
    '<button class="btn" data-act="abrir" data-name="' + esc(d.name) + '" data-ppartida="' + esc(clave) + '">Editar este APU en Oficina Técnica</button></div>' +
    '<div class="tw" style="max-height:360px"><table><thead><tr><th>Código de recurso</th><th>Recurso</th><th>Und</th><th class="n">Cantidad / ' + esc(p.und) + '</th><th class="n">Precio US$</th><th class="n">Parcial</th><th>Precio</th></tr></thead><tbody>' +
    ls.map((a) => {
      const r = rec[a.recurso + '|' + a.regimen] || {};
      let tag = '<span class="st ok">Vigente</span>';
      if ((a.und || '').toUpperCase() === '%MO') tag = '<span class="st gy">% de MO</span>';
      else if (N(r.precio_declarado) && Math.abs(N(r.desviacion)) > lim) tag = '<span class="st am">Desvío ' + fmt(r.desviacion, 1) + ' %</span>';
      else if (N(r.precio_declarado)) tag = '<span class="st bl">Declarado</span>';
      else if (r.estado_precio && r.estado_precio !== 'Vigente') tag = '<span class="st am">' + esc(r.estado_precio) + '</span>';
      if (a.control) tag = '<span class="st rd">' + esc(a.control) + '</span>';
      return '<tr><td class="mono">' + esc(a.recurso) + '</td><td>' + esc(a.denominacion) + '</td><td>' + esc(a.und) + '</td><td class="n">' + fmt(a.cantidad, 4) + '</td><td class="n">' + fmt(a.precio, 2) + '</td><td class="n">' + fmt(a.parcial_unitario, 4) + '</td><td>' + tag + '</td></tr>';
    }).join('') + '<tr class="g2"><td></td><td colspan="4">P.U. calculado</td><td class="n">' + fmt(p.pu_calculado, 4) + '</td><td></td></tr></tbody></table></div>' +
    '<span class="sub">Los precios quedan congelados al validar la revisión. Si Logística cambia el catálogo después, esta revisión no cambia.</span></div>';
}
async function enviarAprobacion() {
  const d = await getDoc(S.sel, true);
  if (d.docstatus !== 1) { frappe.msgprint('Oficina Técnica todavía no valida esta propuesta. Al validarla, el META y la VENTA quedan congelados y recién se envía a Gerencia General.'); return; }
  if (N(d.errores) > 0) { frappe.msgprint('La propuesta tiene ' + d.errores + ' errores en Controles. Corrígelos antes de enviarla.'); return; }
  if (!(frappe.user.has_role('Comercial') || frappe.user.has_role('System Manager'))) { frappe.msgprint('Aprobar y remitir es la firma 2 y corresponde a Comercial.'); return; }
  const motivos = reglaGerencia(d);
  await setv(d.name, { estado_comercial: 'En aprobación', aprobacion: 'Pendiente', enviado_aprobacion: now(), aprob_com_por: frappe.session.user_fullname || frappe.session.user, aprob_com_fecha: now(), comentario_gerencia: '', aprob_gg: 'Pendiente', aprob_gg_por: '', aprob_gg_fecha: null, aprob_gg_com: '', aprob_fin: 'Pendiente', aprob_fin_por: '', aprob_fin_fecha: null, aprob_fin_com: '' });
  await comentar(d.name, 'Firma 2 · Comercial aprobó y remitió a Finanzas (verifica) y Gerencia General (autoriza)' + (motivos.length ? ' (alertas: ' + motivos.join('; ') + ')' : '') + '.');
  toast('Aprobada por Comercial y remitida a Finanzas'); await loadProps(); await go('aprobacion', { apr: d.name });
}
async function exportCSV() {
  const d = await getDoc(S.sel);
  const F = filasCliente(d);
  const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  const lines = [['Código', 'Descripción', 'Und', 'Metrado', 'PU META', 'Parcial META', 'PU VENTA', 'Parcial VENTA'].map(q).join(';')];
  F.groups.forEach((g) => lines.push(g.t === 'p' ? [g.cod, g.desc, g.und, g.met, g.met ? (g.meta / g.met).toFixed(4) : '', g.meta.toFixed(2), g.puv, g.venta.toFixed(2)].map(q).join(';') : [g.id, g.desc, '', '', '', g.meta.toFixed(2), '', g.venta.toFixed(2)].map(q).join(';')));
  lines.push(['', 'TOTAL', '', '', '', N(d.costo_proyecto).toFixed(2), '', N(d.precio_final).toFixed(2)].map(q).join(';'));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name + '_presupuesto.csv'; document.body.appendChild(a); a.click(); a.remove();
}

// ---------- 3 · Aprobación ----------
async function vAprobacion() {
  const cola = PROPS.filter((p) => p.estado_comercial === 'En aprobación' || ['Aprobada', 'Observada', 'Rechazada'].indexOf(p.aprobacion) >= 0);
  if (!cola.length) return '<div class="head"><div class="t"><span class="crumb">Aprobaciones › Gerencia General y Finanzas</span><h1>Aprobaciones</h1></div></div><div class="empty">No hay propuestas enviadas a aprobación. Comercial las remite desde Presupuestos › “Aprobar y remitir”.</div>';
  S.apr = S.apr && cola.find((p) => p.name === S.apr) ? S.apr : (cola.find((p) => (p.aprobacion || 'Pendiente') === 'Pendiente') || cola[0]).name;
  const d = await getDoc(S.apr);
  const m = margen(d), motivos = reglaGerencia(d);
  const a = d.aprobacion || 'Pendiente';
  let h = '<div class="head"><div class="t"><span class="crumb">Aprobaciones › Gerencia General y Finanzas</span><h1>' + esc(cc(d)) + ' — ' + esc(d.asunto || (d.alcance || '').slice(0, 60)) + '</h1>' +
    '<span class="sub">' + esc(d.cliente || '') + ' · ' + esc(LINEAS[d.linea] || d.linea) + ' · enviada el ' + fdate(d.enviado_aprobacion) + ' · respuesta del cliente requerida el ' + fdate(d.fecha_vence) + '</span></div>' +
    '<div class="row"><button class="btn" data-go="presupuesto" data-sel="' + esc(d.name) + '">Ver presupuesto</button></div></div>';
  h += '<div style="display:grid;grid-template-columns:minmax(220px,260px) minmax(0,1fr);gap:16px;align-items:start"><div class="list"><span class="sub">En cola y decididas</span>' +
    cola.map((p) => { const s = p.aprobacion || 'Pendiente'; return '<button class="li" data-apr="' + esc(p.name) + '" aria-current="' + (p.name === S.apr) + '"><span class="mono">' + esc(cc(p)) + '</span><span style="font-weight:600;font-size:13px">' + esc(p.asunto || p.cliente || '') + '</span><span class="st ' + ({ Pendiente: 'am', Aprobada: 'ok', Observada: 'am', Rechazada: 'rd' }[s] || 'gy') + '">' + esc(s) + '</span></button>'; }).join('') + '</div><div style="display:flex;flex-direction:column;gap:16px;min-width:0">';
  h += motivos.length ? '<div class="msg a"><b>Alertas para Gerencia:</b> ' + esc(motivos.join('; ')) + '.</div>' : '<div class="msg b">Toda cotización pasa por Gerencia General y Finanzas antes de emitirse. Sin alertas: no supera el umbral de monto (US$ ' + fmt(PARAM.umbral_monto) + ') y el margen está sobre el mínimo (' + pct(PARAM.margen_minimo) + '). Los umbrales se cambian en Parámetros Oficina Técnica.</div>';
  h += '<div class="kpis"><div class="kpi"><span>META</span><b>' + fmt(d.costo_proyecto) + '</b></div><div class="kpi"><span>Absorción + contingencia</span><b>' + fmt(N(d.absorcion) + N(d.contingencia)) + '</b></div><div class="kpi"><span>Utilidad · ' + pct(d.utilidad_va) + '</span><b>' + fmt(d.utilidad_venta || d.utilidad_madre) + '</b></div><div class="kpi hi"><span>VENTA sin IGV</span><b>' + fmt(d.precio_final) + '</b></div><div class="kpi"><span>Margen sobre venta</span><b>' + pct(m) + '</b></div></div>';
  // revisión anterior
  const prev = PROPS.filter((p) => p.expediente === d.expediente && p.name !== d.name && (p.revision || '') < (d.revision || '')).sort((x, y) => (y.revision || '').localeCompare(x.revision || ''))[0];
  h += '<div class="grid2"><div class="box"><h2>Qué cambió desde la revisión anterior</h2>';
  if (prev) {
    const mp = margen(prev), row = (t, x, y, f) => '<tr><td>' + t + '</td><td class="n">' + f(x) + '</td><td class="n">' + f(y) + '</td><td class="n">' + (x == null || y == null ? '—' : (y - x >= 0 ? '+' : '−') + f(Math.abs(y - x))) + '</td></tr>';
    h += '<table><thead><tr><th>Concepto</th><th class="n">Rev. ' + esc(prev.revision) + '</th><th class="n">Rev. ' + esc(d.revision) + '</th><th class="n">Diferencia</th></tr></thead><tbody>' + row('META', N(prev.costo_proyecto), N(d.costo_proyecto), fmt) + row('VENTA', N(prev.precio_final), N(d.precio_final), fmt) + row('Margen sobre venta', mp, m, (v) => fmt(v, 2) + ' pts') + '</tbody></table>';
  } else h += '<span class="sub">Es la primera revisión de este expediente.</span>';
  // margen por ítem
  const F = filasCliente(d), its = F.groups.filter((g) => g.t === 'g1');
  h += '<h2 style="margin-top:8px">Margen por ítem</h2><table><thead><tr><th>Ítem</th><th class="n">META US$</th><th class="n">VENTA US$</th><th class="n">Margen</th></tr></thead><tbody>' + its.map((g) => '<tr><td>' + esc(g.id + ' · ' + g.desc) + '</td><td class="n">' + fmt(g.meta) + '</td><td class="n">' + fmt(g.venta) + '</td><td class="n">' + pct(g.venta ? (g.venta - g.meta) / g.venta * 100 : null) + '</td></tr>').join('') + '</tbody></table><span class="sub">Por ítem se comparan solo las partidas con código del cliente; GG, absorción y utilidad están en el total.</span></div>';
  // composición
  const comp = {}; (d.recursos || []).forEach((r) => { const g = (r.recurso || '').slice(0, 2); comp[g] = (comp[g] || 0) + N(r.importe); });
  const ct = Object.values(comp).reduce((x, y) => x + y, 0), carr = Object.keys(comp).sort((x, y) => comp[y] - comp[x]);
  h += '<div class="box"><h2>De qué está hecho el META</h2>' + carr.map((g) => '<div style="display:flex;flex-direction:column;gap:4px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>' + esc(g + ' · ' + (GN[g] || 'Otros')) + '</span><span class="sub">' + fmt(comp[g]) + ' · ' + pct(ct ? comp[g] / ct * 100 : 0) + '</span></div><div class="bar"><i style="width:' + (ct ? comp[g] / ct * 100 : 0).toFixed(1) + '%"></i></div></div>').join('');
  // alertas
  const lim = N(PARAM.desvio) || 15;
  const al = (d.recursos || []).filter((r) => (N(r.precio_declarado) && Math.abs(N(r.desviacion)) > lim) || (r.alerta && r.alerta !== ''));
  h += '<h2 style="margin-top:8px">Alertas de precio (' + al.length + ')</h2>' + (al.length ? '<div class="tw" style="max-height:220px"><table><tbody>' + al.slice(0, 60).map((r) => '<tr><td class="mono">' + esc(r.recurso) + '</td><td>' + esc(r.denominacion) + '</td><td>' + (N(r.precio_declarado) && Math.abs(N(r.desviacion)) > lim ? '<span class="st am">Desvío ' + fmt(r.desviacion, 1) + ' %</span>' : '<span class="st am">' + esc(r.alerta) + '</span>') + '</td></tr>').join('') + '</tbody></table></div>' : '<span class="sub">Todos los recursos tienen precio vigente.</span>') + '</div></div>';
  // decisión: Gerencia General y Finanzas, en paralelo
  h += '<div class="box"><h2>Decisión</h2>';
  const est2 = (k) => d['aprob_' + k] || (a === 'Pendiente' ? 'Pendiente' : a === 'Aprobada' ? 'Aprobada (registro anterior)' : '—');
  const F4 = [['Firma 1 · cierra la elaboración', 'Oficina Técnica', d.cierre_ot_por || (d.docstatus === 1 ? (d.responsable_ot || '') : ''), d.cierre_ot_fecha, d.docstatus === 1 ? 'Firmada' : 'Pendiente', ''], ['Firma 2 · aprueba y remite', 'Comercial', d.aprob_com_por || '', d.aprob_com_fecha || d.enviado_aprobacion, d.enviado_aprobacion ? 'Firmada' : 'Pendiente', ''], ['Firma 3 · verifica', 'Finanzas', d.aprob_fin_por, d.aprob_fin_fecha, est2('fin'), d.aprob_fin_com], ['Firma 4 · autoriza la emisión', 'Gerencia General', d.aprob_gg_por, d.aprob_gg_fecha, est2('gg') === 'Pendiente' && est2('fin') !== 'Aprobada' ? 'Espera a Finanzas' : est2('gg'), d.aprob_gg_com]];
  h += '<div class="grid2" style="grid-template-columns:repeat(4,1fr)">' + F4.map((x) => '<div class="msg ' + ({ Aprobada: 'g', Firmada: 'g', 'No aprobada': 'r', Pendiente: 'a' }[x[4]] || 'b') + '"><small>' + esc(x[0]) + '</small><br><b>' + esc(x[1]) + ': ' + esc(x[4]) + '</b>' + (x[2] ? '<br>' + esc(x[2]) + (x[3] ? ' · ' + esc(String(x[3]).slice(0, 16)) : '') : '') + (x[5] ? '<br>' + esc(x[5]) : '') + '</div>').join('') + '</div>';
  const mias = a === 'Pendiente' && d.estado_comercial === 'En aprobación' ? ['fin', 'gg'].filter((k) => est2(k) === 'Pendiente' && puedeDecidir(k) && (k === 'fin' || est2('fin') === 'Aprobada')) : [];
  if (mias.length) h += '<label>Comentario <small>(obligatorio si no apruebas)</small><textarea id="cm-com"></textarea></label>' + mias.map((k) => '<div class="row"><span class="sub" style="min-width:130px">' + APROB[k] + '</span><button class="btn ok" data-dec="Aprobada|' + k + '">Aprobar</button><button class="btn bad" data-dec="No aprobada|' + k + '">No aprobar · vuelve a Comercial</button></div>').join('');
  else if (a === 'Pendiente') h += '<div class="msg b">Firma primero Finanzas (verifica) y después Gerencia General (autoriza), cada una con su rol. Tu usuario puede ver la propuesta.</div>';
  if (a === 'Aprobada') h += '<div class="row"><button class="btn pri" data-go="pdf" data-pdf="' + esc(d.name) + '">Ver PDF para el cliente →</button></div>';
  const hist = await list('Comment', { filters: { reference_doctype: 'Propuesta', reference_name: d.name, comment_type: 'Comment' }, fields: ['content', 'creation', 'owner'], order_by: 'creation asc' }).catch(() => []);
  h += '<h2 style="margin-top:8px">Historial</h2><div class="list">' + '<span class="sub">' + fdate(d.creation) + ' · Propuesta creada por ' + esc(d.owner) + '</span>' + hist.map((c) => '<span class="sub">' + fdate(c.creation) + ' · ' + esc(frappe.utils.html2text ? frappe.utils.html2text(c.content) : c.content) + '</span>').join('') + '</div></div>';
  h += '</div></div>';
  return h;
}
async function decidir(dec, quien) {
  // Firmas 3 y 4 (MS-GG-MA-01 §8.4): Finanzas verifica y después Gerencia General autoriza; si cualquiera no aprueba, vuelve a Comercial.
  const t = R.getElementById('cm-com'); const com = t ? t.value.trim() : '';
  if (dec !== 'Aprobada' && !com) { t.classList.add('err'); frappe.show_alert({ message: 'Escribe por qué no apruebas', indicator: 'orange' }); return; }
  if (!puedeDecidir(quien)) { frappe.msgprint('Tu usuario no tiene el rol para decidir por ' + APROB[quien] + '.'); return; }
  const d = await getDoc(S.apr, true);
  if (quien === 'gg' && d.aprob_fin !== 'Aprobada') { frappe.msgprint('Gerencia General firma después de Finanzas (firma 3 · verifica). Todavía falta Finanzas.'); return; }
  const otro = quien === 'gg' ? 'fin' : 'gg';
  const v = {}; v['aprob_' + quien] = dec; v['aprob_' + quien + '_por'] = frappe.session.user_fullname || frappe.session.user; v['aprob_' + quien + '_fecha'] = now(); v['aprob_' + quien + '_com'] = com;
  if (dec !== 'Aprobada') Object.assign(v, { aprobacion: 'Observada', estado_comercial: 'En presupuesto', aprobado_por: frappe.session.user, fecha_aprobacion: now(), comentario_gerencia: APROB[quien] + ' no aprobó: ' + com });
  else if (d['aprob_' + otro] === 'Aprobada') Object.assign(v, { aprobacion: 'Aprobada', aprobado_por: frappe.session.user, fecha_aprobacion: now(), comentario_gerencia: 'Cuatro firmas completas: Oficina Técnica, Comercial, Finanzas y Gerencia General.' });
  await setv(S.apr, v);
  await comentar(S.apr, APROB[quien] + ': ' + (dec === 'Aprobada' ? 'aprobada' : 'no aprobada, vuelve a Comercial') + (com ? ' — ' + com.replace(/[.\s]+$/, '') : '') + '.');
  toast(dec !== 'Aprobada' ? 'No aprobada: vuelve a Comercial' : v.aprobacion === 'Aprobada' ? 'Cuatro firmas completas: ya se puede emitir el PDF' : 'Aprobada por ' + APROB[quien] + '. Falta ' + APROB[otro] + '.', dec === 'Aprobada' ? 'green' : 'orange');
  await loadProps(); await render();
}

// ---------- 4 · PDF ----------
async function datosComerciales(name) {
  const d = await getDoc(name, true);
  const F = [['asunto', 'Asunto (título corto)', 'Data'], ['atencion', 'Atención (contacto y cargo)', 'Data'], ['ref_cliente', 'Referencia del cliente (RFQ)', 'Data'], ['fecha_vence', 'Respuesta al cliente requerida el', 'Date'], ['forma_pago', 'Forma de pago', 'Data'], ['plazo_ejecucion', 'Plazo de ejecución', 'Data'], ['validez_oferta', 'Validez de la oferta', 'Data'], ['firmante', 'Firmante de la cotización', 'Data'], ['exclusiones', 'Exclusiones', 'Small Text'], ['garantias', 'Garantías y seguros', 'Small Text']];
  const dlg = new frappe.ui.Dialog({ title: 'Datos de la cotización · ' + name, fields: F.map((x) => ({ fieldname: x[0], label: x[1], fieldtype: x[2], default: d[x[0]] || '' })), primary_action_label: 'Guardar',
    primary_action: async (v) => { const vals = {}; F.forEach((x) => { vals[x[0]] = v[x[0]] || (x[2] === 'Date' ? null : ''); }); await setv(name, vals); dlg.hide(); toast('Datos de la cotización guardados'); await loadProps(); await render(); } });
  dlg.show();
}
const FORMATO = 'Cotización METASIL';
async function vPDF() {
  if (!PROPS.length) return '<div class="empty">No hay propuestas.</div>';
  S.pdf = S.pdf || (PROPS.find((p) => p.aprobacion === 'Aprobada') || PROPS[0]).name;
  const d = await getDoc(S.pdf);
  const est = PROPS.find((p) => p.name === d.name).estado_comercial;
  const src = '/printview?doctype=Propuesta&name=' + encodeURIComponent(d.name) + '&format=' + encodeURIComponent(FORMATO) + '&no_letterhead=1&trigger_print=0&_lang=es';
  const pdf = '/api/method/frappe.utils.print_format.download_pdf?doctype=Propuesta&name=' + encodeURIComponent(d.name) + '&format=' + encodeURIComponent(FORMATO) + '&no_letterhead=1';
  const falta = [];
  if (!d.asunto) falta.push('asunto'); if (!d.atencion) falta.push('atención'); if (!d.forma_pago) falta.push('forma de pago'); if (!d.plazo_ejecucion) falta.push('plazo'); if (!d.validez_oferta) falta.push('validez'); if (!d.firmante) falta.push('firmante');
  let h = '<div class="head"><div class="t"><span class="crumb">Comercial › Cotizaciones PDF</span><h1>Cotización al cliente</h1><span class="sub">Se arma sola con el cuadro de precios de la propuesta y los datos de la pestaña Comercial.</span></div><div class="row">' + picker(d.name, 'pdf') + '</div></div>';
  h += '<div class="row"><a class="btn pri" style="display:inline-flex;align-items:center;text-decoration:none" href="' + pdf + '" target="_blank" rel="noopener">Descargar PDF</a><a class="btn" style="display:inline-flex;align-items:center;text-decoration:none" href="' + src + '" target="_blank" rel="noopener">Abrir en otra pestaña</a><button class="btn" data-act="abrir" data-name="' + esc(d.name) + '" data-tabcom="1">Completar datos</button>' +
    ((est === 'Oportunidad' || est === 'En presupuesto') ? '<button class="btn bad" data-act="declinar">Declinar la oportunidad</button>' : '') + (est !== 'Emitida' && est !== 'Ganada' && est !== 'Perdida' && est !== 'Declinada' && est !== 'Desistida' ? '<button class="btn ok" data-act="emitir"' + (d.aprobacion === 'Aprobada' ? '' : ' disabled title="Necesita aprobación"') + '>Marcar como emitida al cliente</button>' : '') +
    (est === 'Emitida' ? '<button class="btn ok" data-act="ganada">Registrar como ganada</button><button class="btn warn" data-act="cambios">El cliente pide cambios · nueva revisión</button><button class="btn bad" data-act="perdida">Registrar como perdida</button>' : '') + (est === 'Ganada' && !d.ot_asignada ? '<button class="btn pri" data-act="enviarpry">Enviar a Proyectos</button>' : '') + '</div>';
  if (d.aprobacion !== 'Aprobada' && est !== 'Ganada') h += '<div class="msg a">Esta revisión todavía no está aprobada (' + esc(d.aprobacion || 'sin enviar') + '). Puedes ver el borrador del PDF, pero no marcarlo como emitido.</div>';
  if (falta.length) h += '<div class="msg b">Faltan datos para el PDF: ' + esc(falta.join(', ')) + '. Complétalos con el botón “Completar datos”; mientras tanto salen como [por completar].</div>';
  h += '<iframe title="Vista previa de la cotización" src="' + src + '"></iframe>';
  return h;
}
async function emitir() {
  const d = await getDoc(S.pdf, true);
  if (d.aprobacion !== 'Aprobada') { frappe.msgprint('La revisión necesita aprobación antes de emitirse.'); return; }
  await setv(d.name, { estado_comercial: 'Emitida', fecha_emision: today() });
  await comentar(d.name, 'Cotización emitida al cliente.');
  toast('Marcada como emitida'); await loadProps(); await render();
}

// ---------- ganada: Comercial envía la propuesta a Proyectos (crea OT madre, hijas, ítems y Presupuesto META) ----------
async function ms_parametros() {
  const p = await frappe.db.get_doc('Parametros Oficina Tecnica');
  const partidas = (await frappe.db.get_list('Partida de Control', { fields: ['name', 'codigo_cargo', 'nombre'], limit: 500 }));
  const nombres = {}; partidas.forEach(x => nombres[x.codigo_cargo] = x.nombre);
  const lineas = {};
  (p.lineas || []).forEach(l => {
    const pc = partidas.find(x => x.name === l.partida_encargo);
    lineas[l.clave] = { umin: (l.utilidad_min || 0) / 100, umax: (l.utilidad_max || 0) / 100, cmin: (l.contingencia_min || 0) / 100, partida: pc ? pc.codigo_cargo : '', sigla: l.sigla, tasa: (l.tasa_linea || 0) / 100 };
  });
  return { abs_ext: (p.absorcion_externa || 0) / 100, abs_int: (p.absorcion_interna || 0) / 100, igv: (p.igv || 0) / 100, horas_mes: p.horas_mes || 0,
    desvio: (p.desvio || 0) / 100, redondeo: (p.redondeo || 0) / 100, lineas, nombres_partida: nombres, partidas: partidas.map(x => x.codigo_cargo) };
}
async function ms_adjudicar(frm) {
  const d = frm.doc;
  const hijas = (d.cotizaciones || []).filter(c => c.cotizacion !== 'MADRE' && c.costo > 0);
  const _cnt = {}, _suf = {}; hijas.forEach(c => { const l = /^PROY/.test(c.linea || '') ? 'PROY' : (c.linea || c.cotizacion); _cnt[l] = (_cnt[l] || 0) + 1; _suf[c.cotizacion] = l + '-' + String(_cnt[l]).padStart(2, '0'); });
  const hijaSuf = (c) => _suf[c.cotizacion] || c.cotizacion;
  const fields = [{ fieldname: 'ot_madre', label: 'OT madre (OT-cliente-correlativo-año)', fieldtype: 'Data', reqd: 1, default: frm.ot_sugerida || '' }];
  hijas.forEach(c => fields.push({ fieldname: 'ot_' + c.cotizacion, label: 'OT hija para ' + (c.codigo_hija || c.cotizacion) + ' · ' + (c.linea || '') + ' · ' + (c.alcance || ''), fieldtype: 'Data', reqd: 1, default: frm.ot_sugerida ? frm.ot_sugerida + '-' + hijaSuf(c) : '' }));
  fields.push({ fieldname: 'fecha_inicio', label: 'Fecha de inicio', fieldtype: 'Date', default: frappe.datetime.get_today() });
  if (!frm.ot_sugerida) { frappe.msgprint('No se pudo calcular el código de la OT. Revisa que el cliente tenga su código de cliente.'); return; }
  const v = { ot_madre: frm.ot_sugerida, fecha_inicio: null };
  hijas.forEach(c => { v['ot_' + c.cotizacion] = frm.ot_sugerida + '-' + hijaSuf(c); });
  const ok = await new Promise(res => frappe.confirm('Se creará la OT <b>' + v.ot_madre + '</b>' + (hijas.length ? ' con ' + hijas.length + ' OT hijas (' + hijas.map(c => v['ot_' + c.cotizacion]).join(', ') + ')' : '') + ' y se enviará a Proyectos con su Presupuesto META. Proyectos pondrá la fecha de inicio al recibirla.', () => res(true), () => res(false)));
  if (!ok) return;
  frappe.dom.freeze('Creando OT, ítems y Presupuesto META…');
  try {
    const partidas = await frappe.db.get_list('Partida de Control', { fields: ['name', 'codigo_cargo', 'nombre'], limit: 500 });
    const pmap = {}; partidas.forEach(x => pmap[x.codigo_cargo] = x.name);
    const P = await ms_parametros();
    const cur = d.moneda === 'S/' ? 'PEN' : 'USD';
    const nomFase = {}; (d.fases || []).forEach(f => nomFase[f.codigo] = f.nombre);
    const itemInfo = {}; (d.items || []).forEach(i => itemInfo[i.codigo] = i);
    const creadas = [];
    const crear = async (cz, otName, linea, regimen, madreName) => {
      const lb = (d.linea_base || []).filter(x => x.cotizacion === cz && x.monto);
      const fasesUsadas = [...new Set(lb.map(x => x.fase))];
      const prj = (await frappe.call('frappe.client.insert', { doc: { doctype: 'Project', project_name: otName, customer: d.cliente || null, expected_start_date: v.fecha_inicio,
        metasil_linea: linea, metasil_linea_negocio: ({ 'PROY-SA': 'Proyectos y operación de plantas', 'PROY-PU': 'Proyectos y operación de plantas', 'OPE': 'Proyectos y operación de plantas', ING: 'Ingeniería', FAB: 'Fabricación metalmecánica', INV: 'Investigaciones metalúrgicas' })[linea] || null, metasil_modalidad: madreName ? null : (d.modalidad || null), metasil_venta: madreName ? 'INTERNA' : (d.venta || 'EXTERNA'), metasil_oc_tipo: madreName ? null : (d.oc_tipo || null), metasil_oc_numero: madreName ? null : (d.oc_numero || null), metasil_oc_fecha: madreName ? null : (d.oc_fecha || null), metasil_oc_archivo: madreName ? null : (d.oc_archivo || null), metasil_tipo_ot: madreName ? 'Hija' : 'Madre', metasil_ot_madre: madreName || null, metasil_cotizacion: cz, metasil_regimen: regimen,
        metasil_propuesta: d.name, metasil_estado_pmo: 'Transferida a PMO', metasil_transferida: frappe.datetime.now_datetime(), metasil_fases: (d.fases || []).filter(f => fasesUsadas.includes(f.codigo)).map(f => ({ codigo: f.codigo, nombre: f.nombre })) } })).message;
      const items = [...new Set(lb.map(x => x.item || '00'))];
      for (const it of items) {
        const inf = itemInfo[it] || {};
        await frappe.call('frappe.client.insert', { doc: { doctype: 'Item OT', ot: prj.name, codigo: it, entregable: inf.entregable || (it === '00' ? 'Toda la orden de trabajo, sin atribución a un entregable' : ''), tag: inf.tag || null, ejecuta: (P.lineas[linea] || {}).sigla || null, estado_encargo: null } });
      }
      const lineas = lb.map(x => ({ item_ot: prj.name + '-' + (x.item || '00'), fase: x.fase, partida: pmap[x.partida], descripcion: x.nombre_partida, moneda: cur, monto_meta: Math.round(x.monto * 100) / 100, saldo: Math.round(x.monto * 100) / 100 }));
      const totMeta = lineas.reduce((t, l) => t + l.monto_meta, 0);
      const meta = (await frappe.call('frappe.client.insert', { doc: { doctype: 'Presupuesto META', ot: prj.name, moneda: cur, version: 1, fecha: frappe.datetime.get_today(), propuesta: d.name, cotizacion: cz, total_meta: totMeta, total_saldo: totMeta, lineas } })).message;
      await frappe.call('frappe.client.submit', { doc: meta });
      creadas.push(otName + ' → ' + prj.name + ' · ' + meta.name);
      return prj.name;
    };
    const madre = await crear('MADRE', v.ot_madre, d.linea, d.regimen_mo, null);
    const otHijas = {};
    for (const c of hijas) otHijas[c.cotizacion] = await crear(c.cotizacion, v['ot_' + c.cotizacion], c.linea, c.regimen, madre);
    frm._ot_creadas = { madre: madre, hijas: otHijas };
    await frappe.call('frappe.client.set_value', { doctype: 'Propuesta', name: d.name, fieldname: 'ot_asignada', value: madre });
    frappe.dom.unfreeze();
    frappe.msgprint({ title: __('Adjudicación registrada'), indicator: 'green', message: creadas.join('<br>') });
    frm.reload_doc();
  } catch (e) { frappe.dom.unfreeze(); frappe.msgprint({ title: __('No se pudo adjudicar'), indicator: 'red', message: String(e.message || e) }); }
}
async function extraerPresupuestoOT(propName) {
  // Al ganar, cada partida de la propuesta y cada artículo de su APU pasan a ser el presupuesto de la OT.
  const X = (m, a) => frappe.xcall(m, a || {});
  const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
  const r2 = (x) => Math.round(N(x) * 100) / 100;
  const r4 = (x) => Math.round(N(x) * 10000) / 10000;
  const d = await X('frappe.client.get', { doctype: 'Propuesta', name: propName });
  const ots = await X('frappe.client.get_list', { doctype: 'Project', filters: { metasil_propuesta: propName }, fields: ['name', 'metasil_cotizacion', 'metasil_tipo_ot'], limit_page_length: 0 });
  if (!ots.length) return ['La propuesta ' + propName + ' no tiene OT.'];
  const pc = await X('frappe.client.get_list', { doctype: 'Partida de Control', fields: ['name', 'codigo_cargo', 'nombre'], limit_page_length: 0 });
  const pmap = {}, pnom = {}; pc.forEach((x) => { pmap[x.codigo_cargo] = x.name; pnom[x.codigo_cargo] = x.nombre; });
  const cur = d.moneda === 'S/' ? 'PEN' : 'USD';
  const otDe = {}; ots.forEach((o) => { const cz = o.metasil_cotizacion || (o.metasil_tipo_ot === 'Madre' ? 'MADRE' : ''); if (cz) otDe[cz] = o.name; });
  const PAR = {}; (d.partidas || []).forEach((p) => PAR[p.clave] = p);
  const res = [];
  // inserta en bloques; si un bloque falla, prueba uno por uno para decir cuál y por qué
  const post = async (m, a) => { const r = await fetch('/api/method/' + m, { method: 'POST', headers: { 'X-Frappe-CSRF-Token': frappe.csrf_token, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(a) }); const j = await r.json().catch(() => ({})); if (!r.ok) { let t = j.exception || ''; try { t = JSON.parse(JSON.parse(j._server_messages)[0]).message || t; } catch (e) { /* sin detalle */ } throw new Error(String(t).replace(/<[^>]+>/g, '').slice(0, 300)); } return j.message; };
  const ins = async (docs) => { try { await post('frappe.client.insert_many', { docs: docs }); } catch (e) { for (const x of docs) { try { await post('frappe.client.insert', { doc: x }); } catch (e2) { throw new Error((x.clave || x.partida_ot + ' · ' + x.denominacion) + ': ' + e2.message); } } } };
  for (const cz of Object.keys(otDe)) {
    const ot = otDe[cz];
    const ya = await X('frappe.client.get_count', { doctype: 'Partida de OT', filters: { ot: ot } });
    if (ya) { res.push(ot + ': ya tenía ' + ya + ' partidas, no se tocó.'); continue; }
    const items = new Set((await X('frappe.client.get_list', { doctype: 'Item OT', filters: { ot: ot }, fields: ['name'], limit_page_length: 0 })).map((x) => x.name));
    const itemOT = (it) => items.has(ot + '-' + (it || '00')) ? ot + '-' + (it || '00') : null;
    const base = { doctype: 'Partida de OT', ot: ot, moneda: cur, propuesta: propName, cotizacion: cz };
    const partidas = [], arts = [];
    const art = (pk, x, cant, meses) => arts.push({ doctype: 'Articulo de OT', partida_ot: ot + '-' + pk, ot: ot, recurso: x.recurso || null, denominacion: String(x.denominacion || x.recurso || '').slice(0, 140), und: x.und || '', partida_control: pmap[x.partida] || null, regimen: x.regimen || '', es_mano_obra: String(x.recurso || '').slice(0, 2) === '10' ? 1 : 0, moneda: cur, cantidad_meta: cant, precio_meta: N(x.precio), monto_meta: r2(x.importe), meses: meses || 0 });
    // 1. partidas con APU: un artículo por recurso, con la cantidad total de la partida
    const apuDe = {}; (d.apu || []).filter((a) => a.cotizacion === cz && a.recurso).forEach((a) => (apuDe[a.clave] = apuDe[a.clave] || []).push(a));
    Object.keys(apuDe).forEach((k) => {
      const p = PAR[k] || {}; const L = apuDe[k]; const mt = N(p.metrado);
      const monto = L.reduce((t, a) => t + N(a.importe), 0);
      const g = {};
      L.forEach((a) => { const key = a.recurso + '|' + (a.und || ''); const o = g[key] || (g[key] = Object.assign({}, a, { importe: 0, _c: 0 })); o.importe += N(a.importe); o._c += String(a.und || '').toUpperCase() === '%MO' ? 0 : N(a.cantidad) * mt; });
      const hh = L.filter((a) => String(a.und || '').toUpperCase() === 'HH').reduce((t, a) => t + N(a.cantidad) * mt, 0);
      partidas.push(Object.assign({}, base, { clave: k, tipo: 'APU', descripcion: String(p.descripcion || k).slice(0, 140), codigo_cliente: p.codigo_cliente || '', item_ot: itemOT(p.item), fase: p.fase || null, und: p.und || '', metrado: mt, pu_meta: mt ? monto / mt : 0, monto_meta: r2(monto), hh_meta: r2(hh) }));
      Object.values(g).forEach((a) => art(k, a, r4(a._c)));
    });
    // 2. costos sin APU, agrupados por fase, rubro e ítem; se controlan por mes
    const sinDe = {}; (d.sin_apu || []).filter((s) => s.cotizacion === cz && s.recurso).forEach((s) => { const k = 'S-' + (s.fase || 'GG') + '-' + (s.rubro || '00') + (s.item && s.item !== '00' ? '-' + s.item : ''); (sinDe[k] = sinDe[k] || []).push(s); });
    Object.keys(sinDe).forEach((k) => {
      const L = sinDe[k]; const s0 = L[0];
      const monto = L.reduce((t, s) => t + N(s.importe), 0);
      const meses = Math.max(0, ...L.map((s) => N(s.meses))) || N(d.plazo_meses);
      const noms = [...new Set(L.map((s) => pnom[s.partida]).filter(Boolean))].slice(0, 3).join(', ');
      partidas.push(Object.assign({}, base, { clave: k, tipo: 'Sin APU', descripcion: ('Sin APU · fase ' + (s0.fase || 'GG') + ' · rubro ' + (s0.rubro || '00') + (noms ? ' · ' + noms : '')).slice(0, 140), item_ot: itemOT(s0.item), fase: s0.fase || null, und: 'glb', metrado: 1, pu_meta: r2(monto), monto_meta: r2(monto), meses: meses }));
      L.forEach((s) => art(k, s, N(s.precio) ? r4(N(s.importe) / N(s.precio)) : N(s.cantidad), N(s.meses)));
    });
    // 3. en la madre: lo que se encarga a cada OT hija (lo ejecuta la hija con su propio presupuesto)
    if (cz === 'MADRE') Object.keys(otDe).filter((h) => h !== 'MADRE').forEach((h) => {
      const m = [].concat(d.apu || [], d.sin_apu || []).filter((x) => x.cotizacion === h).reduce((t, x) => t + N(x.importe_madre), 0);
      if (m) partidas.push(Object.assign({}, base, { clave: 'ENC-' + h, tipo: 'Encargo a OT hija', descripcion: 'Encargo a la OT hija ' + h, item_ot: itemOT('00'), und: 'glb', metrado: 1, pu_meta: r2(m), monto_meta: r2(m), ot_hija: otDe[h] }));
    });
    // 4. lo que queda del META (cartas fianza, seguros y otros proporcionales)
    const lb = (d.linea_base || []).filter((x) => x.cotizacion === cz).reduce((t, x) => t + N(x.monto), 0);
    const suma = partidas.reduce((t, p) => t + p.monto_meta, 0);
    if (Math.abs(lb - suma) > 0.5) partidas.push(Object.assign({}, base, { clave: 'PROP', tipo: 'Proporcional', descripcion: 'Garantías y costos proporcionales (cartas fianza, seguros)', item_ot: itemOT('00'), und: 'glb', metrado: 1, pu_meta: r2(lb - suma), monto_meta: r2(lb - suma) }));
    for (let i = 0; i < partidas.length; i += 100) await ins(partidas.slice(i, i + 100));
    for (let i = 0; i < arts.length; i += 100) await ins(arts.slice(i, i + 100));
    res.push(ot + ' (' + cz + '): ' + partidas.length + ' partidas y ' + arts.length + ' artículos · ' + cur + ' ' + r2(partidas.reduce((t, p) => t + p.monto_meta, 0)) + ' (META ' + r2(lb) + ')');
  }
  return res;
}
async function enviarAProyectos(name) {
  const D = await call('frappe.client.get', { doctype: 'Propuesta', name: name });
  if (D.ot_asignada) { frappe.msgprint('Esta propuesta ya fue enviada a Proyectos (OT ' + esc(D.ot_asignada) + ').'); return false; }
  if (D.docstatus !== 1) { frappe.msgprint('Oficina Técnica todavía no cerró esta propuesta. Sin el presupuesto cerrado no se puede crear la OT ni su Presupuesto META.'); return false; }
  // MS-PMO-PR-03 §4.1: la OT nace con la orden de compra o el contrato del cliente, no con la adjudicación verbal
  const ocv = await new Promise((res) => {
    const dlg = new frappe.ui.Dialog({ title: 'Documento del cliente · ' + name, fields: [
      { fieldtype: 'HTML', options: '<div class="text-muted small" style="margin-bottom:8px">La OT solo nace con la orden de compra o el contrato firmado del cliente (MS-PMO-PR-03). Sin este documento no se crea la OT.</div>' },
      { fieldname: 'oc_tipo', label: 'Tipo de documento', fieldtype: 'Select', options: 'Orden de compra\nContrato', reqd: 1, default: D.oc_tipo || 'Orden de compra' },
      { fieldname: 'oc_numero', label: 'N° de OC o contrato', fieldtype: 'Data', reqd: 1, default: D.oc_numero || '' },
      { fieldname: 'oc_fecha', label: 'Fecha del documento', fieldtype: 'Date', reqd: 1, default: D.oc_fecha || frappe.datetime.get_today() },
      { fieldname: 'oc_monto', label: 'Monto sin IGV (opcional)', fieldtype: 'Float', default: D.oc_monto || null, description: 'Oferta emitida: ' + (D.moneda || '') + ' ' + fmt(D.precio_final) },
      { fieldname: 'oc_archivo', label: 'Archivo de la OC o contrato (PDF)', fieldtype: 'Attach', reqd: 1, default: D.oc_archivo || '' }],
      primary_action_label: 'Continuar', primary_action: (x) => { res(x); dlg.hide(); } });
    dlg.onhide = () => res(null);
    dlg.show();
  });
  if (!ocv || !ocv.oc_numero || !ocv.oc_archivo) { frappe.show_alert({ message: 'Sin OC o contrato no se crea la OT.', indicator: 'orange' }); return false; }
  const ocf = { oc_tipo: ocv.oc_tipo, oc_numero: ocv.oc_numero, oc_fecha: ocv.oc_fecha, oc_monto: ocv.oc_monto || 0, oc_archivo: ocv.oc_archivo };
  await setv(name, ocf); Object.assign(D, ocf);
  let sug = '';
  try {
    const c = D.cliente ? await call('frappe.client.get_value', { doctype: 'Customer', filters: { name: D.cliente }, fieldname: ['metasil_codigo_cliente'] }) : null;
    const cod = (c && c.metasil_codigo_cliente) || 'CCC'; const yy = String(new Date().getFullYear()).slice(2);
    const prj = await list('Project', { fields: ['project_name'] }); let mx = 0;
    prj.forEach((p) => { const m = /^OT-(\w+)-(\d+)-(\d{2})$/.exec(p.project_name || ''); if (m && m[1] === cod && m[3] === yy) mx = Math.max(mx, +m[2]); });
    sug = 'OT-' + cod + '-' + String(mx + 1).padStart(2, '0') + '-' + yy;
  } catch (e) { sug = ''; }
  const frm = { doc: D, ot_sugerida: sug, reload_doc: async () => {} };
  await ms_adjudicar(frm);
  const oc = frm._ot_creadas; if (!oc) return false;
  try { await extraerPresupuestoOT(name); } catch (e) { frappe.msgprint({ title: 'OT creada, pero faltó su detalle', indicator: 'orange', message: 'La OT y su Presupuesto META se crearon, pero no se copiaron sus partidas y artículos: ' + esc(e.message) + '. Avísale al administrador del sistema.' }); }
  for (const cz of Object.keys(oc.hijas || {})) { const row = (D.cotizaciones || []).find((x) => x.cotizacion === cz); if (row && row.name) { try { await call('frappe.client.set_value', { doctype: 'Propuesta Cotizacion', name: row.name, fieldname: 'ot_hija', value: oc.hijas[cz] }); } catch (e) { console.error(e); } } }
  await comentar(name, 'Enviada a Proyectos por Comercial: OT madre ' + oc.madre + Object.keys(oc.hijas || {}).map((k) => ' · ' + k + ' → ' + oc.hijas[k]).join('') + '.');
  let pmo = []; try { pmo = (await list('User', { filters: [['Has Role', 'role', 'in', ['PMO', 'Projects Manager']], ['enabled', '=', 1]], fields: ['name'] })).map((x) => x.name); } catch (e) { pmo = []; }
  if (pmo.length) { try { await call('frappe.desk.form.assign_to.add', { doctype: 'Project', name: oc.madre, assign_to: pmo, description: 'OT enviada por Comercial desde ' + name + ': recibir en Proyectos.' }); } catch (e) { console.error(e); } }
  delete DOCS[name];
  return true;
}
// MS-OTEC-PR-01 5.1: declinar con motivo y nombre de quien decide (tablero F-03)
async function declinar() {
  frappe.prompt([{ fieldname: 'm', fieldtype: 'Small Text', label: 'Motivo (una línea, para el tablero)', reqd: 1 }, { fieldname: 'q', fieldtype: 'Data', label: 'Decidió', reqd: 1, default: frappe.session.user_fullname || frappe.session.user }], async (v) => {
    await setv(S.pdf, { estado_comercial: 'Declinada', decision: 'Declina', motivo_decision: v.m, decidio: v.q, fecha_decision: frappe.datetime.get_today() });
    await comentar(S.pdf, 'Se declina la oportunidad: ' + v.m + ' (decidió ' + v.q + '). Comercial responde al cliente por escrito agradeciendo la invitación, sin invocar el motivo interno.');
    frappe.msgprint({ title: 'Oportunidad declinada', indicator: 'orange', message: 'Quedó registrada en el tablero. Recuerda responder al cliente por escrito agradeciendo la invitación, sin invocar el motivo interno.' });
    await loadProps(); await render();
  }, 'Declinar la oportunidad', 'Declinar');
}
async function resultado(gano) {
  if (gano) {
    if (!(await enviarAProyectos(S.pdf))) return;
    await setv(S.pdf, { estado_comercial: 'Ganada' });
    await comentar(S.pdf, 'El cliente adjudicó la propuesta.');
    frappe.msgprint({ title: 'Ganada y enviada a Proyectos', indicator: 'green', message: 'La OT y su Presupuesto META ya están en Proyectos, que debe recibirla.' });
    await loadProps(); await render();
  } else {
    frappe.prompt([{ fieldname: 'm', fieldtype: 'Select', label: 'Motivo', options: 'Precio\nPlazo\nAlcance técnico\nEl cliente no ejecutó\nOtro', reqd: 1 }, { fieldname: 'd', fieldtype: 'Data', label: 'Detalle' }], async (v) => {
      await setv(S.pdf, { estado_comercial: 'Perdida', motivo_perdida: v.m + (v.d ? ' · ' + v.d : '') });
      await comentar(S.pdf, 'Perdida: ' + v.m + (v.d ? ' · ' + v.d : '') + '.');
      await loadProps(); await render();
    }, 'Registrar como perdida', 'Guardar');
  }
}

// ---------- revisiones por observación del cliente (A → B → C…) ----------
function historialRev(d) {
  const revs = PROPS.filter((p) => p.expediente === d.expediente).sort((x, y) => (x.revision || '').localeCompare(y.revision || ''));
  if (revs.length < 2 && !d.revision_anterior) return '';
  let h = '<div class="msg ' + (d.estado_comercial === 'Reemplazada' ? 'a' : 'b') + '"><b>Revisiones de esta propuesta:</b> ' +
    revs.map((p) => (p.name === d.name ? '<b>Rev. ' + esc(p.revision) + '</b>' : '<a class="lk" href="#" data-selrev="' + esc(p.name) + '">Rev. ' + esc(p.revision) + '</a>') + ' <small>(' + esc(p.estado_comercial === 'Reemplazada' ? 'histórico' : p.estado_comercial) + ')</small>').join(' → ');
  revs.filter((p) => p.estado_comercial === 'Reemplazada' && p.motivo_cliente).forEach((p) => { h += '<br>El cliente observó la Rev. ' + esc(p.revision) + ': «' + esc(p.motivo_cliente) + '»'; });
  if (d.estado_comercial === 'Reemplazada') h += '<br>Esta revisión queda como <b>histórico</b>. La vigente es la ' + esc(d.revision_siguiente || '') + '.';
  return h + '</div>';
}
async function revCliente() {
  const d = await getDoc(S.pdf, true);
  if (d.estado_comercial !== 'Emitida') { frappe.msgprint('Solo se puede pedir una nueva revisión de una cotización emitida al cliente.'); return; }
  const v = await new Promise((res) => frappe.prompt([
    { fieldname: 'm', fieldtype: 'Small Text', label: 'Qué observó o pidió el cliente', reqd: 1 },
    { fieldname: 'f', fieldtype: 'Date', label: 'Fecha de respuesta del cliente', default: today() }],
    (x) => res(x), 'El cliente pide cambios a la Rev. ' + d.revision, 'Crear la siguiente revisión'));
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const revs = PROPS.filter((p) => p.expediente === d.expediente).map((p) => p.revision || '');
  let nx = d.revision; do { const i = letras.indexOf(nx); nx = i >= 0 && i < 25 ? letras[i + 1] : nx + '1'; } while (revs.indexOf(nx) >= 0);
  const SYS = ['name', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx', 'parent', 'parentfield', 'parenttype', '__last_sync_on'];
  const c = JSON.parse(JSON.stringify(d));
  SYS.concat(['amended_from', 'ot_asignada', 'aprobacion', 'aprobado_por', 'fecha_aprobacion', 'comentario_gerencia', 'enviado_aprobacion', 'aprob_gg', 'aprob_gg_por', 'aprob_gg_fecha', 'aprob_gg_com', 'aprob_fin', 'aprob_fin_por', 'aprob_fin_fecha', 'aprob_fin_com', 'fecha_emision', 'motivo_perdida', 'revision_siguiente', 'motivo_cliente', 'fecha_respuesta_cliente']).forEach((k) => delete c[k]);
  Object.keys(c).forEach((k) => { if (Array.isArray(c[k])) c[k] = c[k].map((r) => { const o = Object.assign({}, r); SYS.forEach((x) => delete o[x]); if (k === 'cotizaciones') o.ot_hija = null; return o; }); });
  Object.assign(c, { doctype: 'Propuesta', revision: nx, estado_comercial: 'En presupuesto', revision_anterior: d.name });
  frappe.dom.freeze('Creando la Rev. ' + nx + '…');
  try {
    const r = await call('frappe.client.insert', { doc: c });
    await setv(d.name, { estado_comercial: 'Reemplazada', revision_siguiente: r.name, motivo_cliente: v.m, fecha_respuesta_cliente: v.f || today() });
    await comentar(d.name, 'El cliente pidió cambios: ' + v.m + '. Queda como histórico; se creó la Rev. ' + nx + ' (' + r.name + ').');
    await comentar(r.name, 'Rev. ' + nx + ' creada porque el cliente observó la Rev. ' + d.revision + ': ' + v.m + '. Pasa a Oficina Técnica.');
    frappe.dom.unfreeze();
    frappe.msgprint({ title: 'Rev. ' + nx + ' creada', indicator: 'green', message: 'La Rev. ' + esc(d.revision) + ' queda como histórico. La Rev. ' + esc(nx) + ' (' + esc(r.name) + ') está en Oficina Técnica como borrador con el mismo presupuesto, lista para ajustarla. Luego sigue el flujo normal: validar, aprobación de Gerencia General y Finanzas, emitir.' });
    DOCS = {}; await loadProps(); await go('presupuesto', { sel: r.name, partida: null });
  } catch (e) { frappe.dom.unfreeze(); frappe.msgprint('No se pudo crear la nueva revisión: ' + esc(e.message || e)); }
}

// ---------- 5 · Clientes ----------
function rucOk(r) {
  if (!/^(10|15|16|17|20)\d{9}$/.test(r)) return false;
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < 10; i++) s += Number(r[i]) * w[i];
  let d = 11 - (s % 11); if (d === 10) d = 0; if (d === 11) d = 1; return d === Number(r[10]);
}
let CLI = [], PRJ = [];
async function vClientes() {
  CLI = await list('Customer', { fields: ['name', 'customer_name', 'tax_id', 'metasil_codigo_cliente', 'metasil_nombre_corto', 'metasil_unidades', 'metasil_plazo_pago', 'metasil_contacto', 'default_currency', 'metasil_agente_retencion'], order_by: 'metasil_codigo_cliente asc' });
  CLI.sort((x, y) => (+x.metasil_codigo_cliente || 9999) - (+y.metasil_codigo_cliente || 9999));
  PRJ = await list('Project', { fields: ['project_name'] });
  const yy = String(new Date().getFullYear()).slice(2);
  const prox = (cod) => { if (!cod) return '—'; let mx = 0; PRJ.forEach((p) => { const m = /^OT-(\w+)-(\d+)-(\d{2})$/.exec(p.project_name || ''); if (m && m[1] === cod && m[3] === yy) mx = Math.max(mx, +m[2]); }); return 'OT-' + cod + '-' + String(mx + 1).padStart(2, '0') + '-' + yy; };
  const nums = CLI.map((c) => /^\d{1,3}$/.test(c.metasil_codigo_cliente || '') ? +c.metasil_codigo_cliente : 0).filter((x) => x < 999);
  const sug = String((nums.length ? Math.max(...nums) : 0) + 1);
  const f = S.cform || (S.cform = { cod: sug, ruc: '', razon: '', corto: '', unidades: '', cNombre: '', cCargo: '', cCorreo: '', cTel: '', moneda: 'USD', dias: '30', ret: false });
  const ek = S.cerr.map((e) => e.k);
  const inp = (k, lab, extra) => '<label>' + lab + '<input data-cf="' + k + '" value="' + esc(f[k]) + '"' + (ek.indexOf(k) >= 0 ? ' class="err"' : '') + (extra || '') + '></label>';
  let rmsg = '11 dígitos; se valida el dígito verificador';
  if ((f.ruc || '').length === 11) rmsg = rucOk(f.ruc) ? 'RUC válido' : 'Dígito verificador incorrecto';
  let h = '<div class="head"><div class="t"><span class="crumb">Maestros › Clientes</span><h1>Maestro de clientes</h1><span class="sub">El código del cliente (ej. 100) forma el código de sus propuestas: PE-MS-<b>cliente</b>-<b>AA</b>-NNN (ej. PE-MS-100-26-001 Rev. B; la propuesta técnica lleva el mismo número: PT-MS-100-26-001).</span></div></div>';
  const IDEL = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  const clave = (c) => normH([c.metasil_codigo_cliente, c.tax_id, c.customer_name, c.metasil_nombre_corto, c.metasil_contacto].join(' '));
  h += '<div class="box"><div class="head"><h2>Clientes registrados</h2><span class="sub" id="cm-ccount">' + CLI.length + ' clientes</span></div>' +
    '<label style="flex-direction:row;align-items:center;gap:8px">Buscar<input id="cm-cq" type="search" value="' + esc(S.cq || '') + '" placeholder="código, RUC, razón social, nombre corto o contacto" autocomplete="off" style="flex:1"></label>' +
    '<div class="tw" style="max-height:420px"><table><thead><tr><th>Código</th><th>RUC</th><th>Razón social</th><th>Unidades / sedes</th><th></th></tr></thead><tbody>' +
    CLI.map((c) => '<tr class="pick" data-cli="' + esc(c.name) + '" data-q="' + esc(clave(c)) + '"><td class="mono">' + (c.metasil_codigo_cliente ? esc(c.metasil_codigo_cliente) : '<span class="st am">sin código</span>') + '</td><td class="mono">' + (c.tax_id ? esc(c.tax_id) : '<span class="st am">falta</span>') + '</td><td><b>' + esc(c.customer_name) + '</b><br><span class="sub">' + esc(c.metasil_nombre_corto || '') + (c.metasil_contacto ? ' · ' + esc(c.metasil_contacto.split('·')[0]) : '') + '</span></td><td>' + esc(c.metasil_unidades || '—') + '</td><td><button class="x" data-delcli="' + esc(c.name) + '" title="Eliminar cliente" aria-label="Eliminar ' + esc(c.customer_name) + '">' + IDEL + '</button></td></tr>').join('') + '<tr id="cm-cnone" style="display:none"><td colspan="5" class="empty">Ningún cliente coincide con la búsqueda.</td></tr></tbody></table></div><span class="sub">Toca un cliente para abrir su ficha completa. El ícono de la derecha lo elimina.</span></div>';
  h += '<div class="box"><h2>Nuevo cliente</h2><div class="form">' + inp('cod', 'Código * <small>sugerido ' + sug + '</small>', ' maxlength="3" inputmode="numeric"') + inp('ruc', 'RUC * <small>' + rmsg + '</small>', ' maxlength="11" inputmode="numeric"') + inp('razon', 'Razón social *') + inp('corto', 'Nombre corto * <small>para tableros y la bandeja</small>') + '</div>' +
    '<div class="form">' + inp('unidades', 'Unidades mineras o sedes <small>separadas por coma</small>') + inp('cNombre', 'Contacto · nombre') + inp('cCargo', 'Contacto · cargo') + inp('cCorreo', 'Contacto · correo') + inp('cTel', 'Contacto · teléfono') + '</div>' +
    '<div class="form"><label>Moneda habitual<select data-cf="moneda"><option value="USD"' + (f.moneda === 'USD' ? ' selected' : '') + '>Dólares (US$)</option><option value="PEN"' + (f.moneda === 'PEN' ? ' selected' : '') + '>Soles (S/)</option></select></label>' + inp('dias', 'Plazo de pago (días)', ' inputmode="numeric"') + '<label class="chk"><input type="checkbox" data-cf="ret"' + (f.ret ? ' checked' : '') + '> Es agente de retención de IGV</label>' +
    '<div class="kpi"><span>Sus propuestas serán</span><b class="mono" style="font-size:16px">' + esc('PE-MS-' + (/^\d{1,3}$/.test(f.cod) ? String(f.cod).padStart(3, '0') : '???') + '-' + yy + '-NNN') + '</b></div></div>' +
    (S.cerr.length ? '<div class="msg r">' + S.cerr.map((e) => esc(e.t)).join('<br>') + '</div>' : '') +
    '<div class="row"><button class="btn pri" data-act="guardarcli">Guardar cliente</button><button class="btn" data-act="limpiarcli">Limpiar</button></div><span class="sub">* obligatorio. El código y el RUC no se pueden repetir. Cuando el cliente ya tiene propuestas, su código no se cambia.</span></div>';
  return h;
}
async function guardarCliente() {
  const f = S.cform, er = [];
  if (!/^\d{1,3}$/.test(f.cod)) er.push({ k: 'cod', t: 'El código del cliente es un número de 1 a 3 dígitos (ej. 100).' });
  else if (CLI.some((c) => c.metasil_codigo_cliente === f.cod)) er.push({ k: 'cod', t: 'El código ' + f.cod + ' ya está usado.' });
  if (!rucOk(f.ruc)) er.push({ k: 'ruc', t: 'El RUC no es válido.' });
  else if (CLI.some((c) => c.tax_id === f.ruc)) er.push({ k: 'ruc', t: 'Ese RUC ya está registrado.' });
  if (!f.razon.trim()) er.push({ k: 'razon', t: 'Falta la razón social.' });
  else if (CLI.some((c) => c.name.toUpperCase() === f.razon.trim().toUpperCase())) er.push({ k: 'razon', t: 'Ya existe un cliente con esa razón social.' });
  if (!f.corto.trim()) er.push({ k: 'corto', t: 'Falta el nombre corto.' });
  if (f.cCorreo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.cCorreo)) er.push({ k: 'cCorreo', t: 'El correo no tiene un formato válido.' });
  if (!/^\d{1,3}$/.test(String(f.dias))) er.push({ k: 'dias', t: 'El plazo debe ser un número de días.' });
  S.cerr = er; if (er.length) { await render(); return; }
  const contacto = [f.cNombre, f.cCargo, f.cCorreo, f.cTel].filter(Boolean).join(' · ');
  try {
    await call('frappe.client.insert', { doc: { doctype: 'Customer', customer_name: f.razon.trim(), customer_type: 'Company', customer_group: 'Commercial', territory: 'Peru', tax_id: f.ruc, default_currency: f.moneda, metasil_codigo_cliente: f.cod, metasil_nombre_corto: f.corto.trim(), metasil_unidades: f.unidades.split(',').map((u) => u.trim()).filter(Boolean).join(', '), metasil_plazo_pago: +f.dias, metasil_contacto: contacto, metasil_agente_retencion: f.ret ? 1 : 0 } });
    toast('Cliente ' + f.corto + ' guardado'); S.cform = null; S.cerr = []; await render();
  } catch (e) { S.cerr = [{ k: '', t: 'No se pudo guardar: ' + (e.message || e) }]; await render(); }
}

async function borrarCliente(name) {
  const c = CLI.find((x) => x.name === name) || { customer_name: name };
  const ok = await new Promise((res) => frappe.confirm('¿Eliminar el cliente <b>' + esc(c.customer_name) + '</b>' + (c.metasil_codigo_cliente ? ' (código ' + esc(c.metasil_codigo_cliente) + ')' : '') + '?<br><small>Queda en «Documentos eliminados» y se puede restaurar. No se puede eliminar si tiene propuestas, OT u otros documentos enlazados.</small>', () => res(true), () => res(false)));
  if (!ok) return;
  try {
    await call('frappe.client.delete', { doctype: 'Customer', name: name });
    toast('Cliente ' + c.customer_name + ' eliminado');
    await render();
  } catch (e) {
    frappe.msgprint({ title: 'No se pudo eliminar', indicator: 'orange', message: 'El cliente <b>' + esc(c.customer_name) + '</b> tiene documentos enlazados (propuestas, OT, salidas de almacén…). Elimina o anula primero esos documentos.<br><br><small>' + esc(String((e && e.message) || e || '').replace(/<[^>]+>/g, '').slice(0, 300)) + '</small>' });
  }
}

// ---------- importador de clientes (Excel .xlsx o CSV, sin librerías externas) ----------
async function unzipXlsx(buf) {
  const dv = new DataView(buf); let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('El archivo no es un Excel .xlsx válido.');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    files[new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen))] = { method, csize, off }; p += 46 + nlen + xlen + clen;
  }
  return async (name) => {
    const f = files[name]; if (!f) return null;
    const ln = dv.getUint16(f.off + 26, true), lx = dv.getUint16(f.off + 28, true);
    const data = new Uint8Array(buf, f.off + 30 + ln + lx, f.csize);
    if (f.method === 0) return new TextDecoder().decode(data);
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
async function leerLibro(file) {
  const buf = await file.arrayBuffer();
  if (/\.csv$/i.test(file.name)) {
    const txt = new TextDecoder().decode(buf); const sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    return { CSV: txt.split(/\r?\n/).map((l) => l.split(sep).map((x) => x.replace(/^"|"$/g, ''))) };
  }
  const read = await unzipXlsx(buf); const X = (t) => new DOMParser().parseFromString(t, 'application/xml');
  const wb = X(await read('xl/workbook.xml')); const rels = X(await read('xl/_rels/workbook.xml.rels')); const rmap = {};
  [...rels.getElementsByTagName('Relationship')].forEach((r) => { rmap[r.getAttribute('Id')] = r.getAttribute('Target'); });
  const sx = await read('xl/sharedStrings.xml');
  const ss = sx ? [...X(sx).getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join('')) : [];
  const out = {};
  for (const sh of [...wb.getElementsByTagName('sheet')]) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let tg = rmap[rid] || ''; tg = tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg.replace(/^\.\//, '');
    const x = await read(tg); if (!x) continue;
    const rows = [];
    for (const r of [...X(x).getElementsByTagName('row')]) {
      const arr = [];
      for (const c of [...r.getElementsByTagName('c')]) {
        const col = c.getAttribute('r').replace(/\d+/g, '').split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0]; let val = v ? v.textContent : '';
        if (t === 's') val = ss[+val] || ''; else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((y) => y.textContent).join('');
        arr[col] = val;
      }
      rows.push(arr);
    }
    out[sh.getAttribute('name')] = rows;
  }
  return out;
}
const normH = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const limpio = (x) => { const t = String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); return t === '.' || t === '-' ? '' : t; };
function nombreCorto(r) { return r.replace(/\s*-\s*[^-]+$/, (m) => (m.length < r.length / 2 ? '' : m)).replace(/\b(SOCIEDAD ANONIMA CERRADA|S\.?\s?A\.?\s?C\.?|S\.?\s?A\.?\s?A\.?|S\.?\s?A\.?|E\.?\s?I\.?\s?R\.?\s?L\.?|S\.?\s?R\.?\s?L\.?|LTD\.?|LIMITADA)\s*$/i, '').replace(/[\s.,-]+$/, '').trim().slice(0, 40); }
function mapearLibro(book) {
  const res = { clientes: [], contactos: {}, hojas: [] };
  Object.keys(book).forEach((nombre) => {
    const rows = book[nombre]; let hi = -1, H = null;
    for (let i = 0; i < Math.min(rows.length, 15); i++) { const h = (rows[i] || []).map(normH); if (h.indexOf('RUC') >= 0 && h.indexOf('RAZONSOCIAL') >= 0) { hi = i; H = h; break; } }
    if (hi < 0) { res.hojas.push({ nombre, uso: 'no se importa' }); return; }
    const col = (...k) => { for (const x of k) { const i = H.indexOf(x); if (i >= 0) return i; } return -1; };
    const cCod = col('N', 'NO', 'CODIGOCLIENTE', 'CODIGO', 'COD'), cRuc = col('RUC'), cRaz = col('RAZONSOCIAL'), cCon = col('CONTACTO'), cMail = col('CORREO', 'EMAIL'), cTel = col('TELEFONO', 'CELULAR'), cDep = col('DPTO', 'AREA', 'CARGO');
    const esContactos = cDep >= 0 || /CONTACT/i.test(nombre) && res.clientes.length > 0;
    let n = 0;
    rows.slice(hi + 1).forEach((r) => {
      if (!r) return; const cod = limpio(r[cCod]).replace(/\.0+$/, ''); if (!/^\d{1,3}$/.test(cod)) return;
      const o = { cod: String(+cod), ruc: limpio(r[cRuc]).replace(/\.0+$/, ''), razon: limpio(r[cRaz]).toUpperCase(), contacto: limpio(r[cCon]), correo: limpio(r[cMail]).toLowerCase(), tel: limpio(r[cTel]).replace(/\.0+$/, ''), dpto: cDep >= 0 ? limpio(r[cDep]) : '' };
      n++;
      if (esContactos) { if (o.contacto || o.correo || o.tel) (res.contactos[o.cod] = res.contactos[o.cod] || []).push(o); }
      else if (o.razon) res.clientes.push(o);
    });
    res.hojas.push({ nombre, uso: esContactos ? 'contactos (' + n + ' filas)' : 'clientes (' + n + ' filas)' });
  });
  // contacto principal de la hoja de clientes
  res.clientes.forEach((c) => { if ((c.contacto || c.correo || c.tel) && !(res.contactos[c.cod] || []).length) res.contactos[c.cod] = [c]; });
  return res;
}
async function importarClientes() {
  const dlg = new frappe.ui.Dialog({ title: 'Importar clientes desde Excel', size: 'extra-large', fields: [
    { fieldtype: 'HTML', fieldname: 'ayuda', options: '<p style="font-size:12.5px">Sube el Excel de la base de clientes (.xlsx) o un CSV. Se lee la hoja con las columnas <b>N° / CÓDIGO, RUC, RAZÓN SOCIAL</b> (y si hay, CONTACTO, CORREO, TELÉFONO) y, si existe, la hoja de contactos con <b>CÓDIGO CLIENTE</b> y <b>DPTO</b>. Las demás hojas se ignoran. El N° es el código del cliente (100 = Southern) que forma el código de sus propuestas (PE-MS-100-26-…). Si el cliente ya existe (mismo código o RUC) se actualiza.</p><p><button type="button" class="btn btn-xs btn-default" onclick="window.__msPlantillaCli && window.__msPlantillaCli()">⬇ Descargar plantilla de clientes</button></p><input type="file" accept=".xlsx,.csv" id="imp-file">' },
    { fieldtype: 'HTML', fieldname: 'prev' }],
    primary_action_label: 'Importar', primary_action: () => ejecutar() });
  dlg.show(); dlg.disable_primary_action();
  let plan = null;
  dlg.$wrapper.find('#imp-file').on('change', async (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    dlg.fields_dict.prev.$wrapper.html('<p>Leyendo ' + esc(f.name) + '…</p>');
    try {
      const m = mapearLibro(await leerLibro(f));
      const ex = await list('Customer', { fields: ['name', 'customer_name', 'tax_id', 'metasil_codigo_cliente', 'metasil_contacto', 'metasil_nombre_corto'] });
      const porCod = {}, porRuc = {}; ex.forEach((c) => { if (c.metasil_codigo_cliente) porCod[String(+c.metasil_codigo_cliente || c.metasil_codigo_cliente)] = c; if (c.tax_id) porRuc[c.tax_id] = c; });
      const rucs = {}; m.clientes.forEach((c) => { if (c.ruc) rucs[c.ruc] = (rucs[c.ruc] || 0) + 1; });
      const vistos = {};
      plan = m.clientes.map((c) => {
        const av = []; let accion = 'Nuevo', ref = null;
        if (vistos[c.cod]) return Object.assign(c, { accion: 'Omitir', av: ['Código repetido en el archivo'] }); vistos[c.cod] = 1;
        if (!c.ruc) av.push('Sin RUC'); else if (/^\d{11}$/.test(c.ruc)) { if (!rucOk(c.ruc)) av.push('RUC con dígito verificador incorrecto'); } else av.push('RUC no peruano o DNI');
        if (c.ruc && rucs[c.ruc] > 1) av.push('RUC repetido en el archivo');
        if (porCod[c.cod]) { ref = porCod[c.cod]; accion = 'Actualizar'; if (ref.tax_id && c.ruc && ref.tax_id !== c.ruc) { accion = 'Omitir'; av.push('El código ' + c.cod + ' ya es de ' + ref.customer_name + ' (otro RUC)'); } }
        else if (c.ruc && porRuc[c.ruc] && rucs[c.ruc] === 1) { ref = porRuc[c.ruc]; accion = 'Actualizar'; }
        const cts = (m.contactos[c.cod] || []).map((x) => [x.contacto, x.dpto, x.correo, x.tel].filter(Boolean).join(' · ')).filter(Boolean);
        return Object.assign(c, { accion, ref, av, cts });
      });
      const k = (a) => plan.filter((p) => p.accion === a).length;
      dlg.fields_dict.prev.$wrapper.html('<div style="margin:8px 0;font-size:13px"><b>' + k('Nuevo') + '</b> nuevos · <b>' + k('Actualizar') + '</b> se actualizan · <b>' + k('Omitir') + '</b> se omiten · ' + plan.filter((p) => p.av.length).length + ' con avisos · ' + Object.values(m.contactos).reduce((t, a) => t + a.length, 0) + ' contactos<br><span class="text-muted">Hojas: ' + m.hojas.map((h) => esc(h.nombre) + ' → ' + esc(h.uso)).join(' · ') + '</span></div>' +
        '<div style="max-height:380px;overflow:auto"><table class="table table-sm" style="font-size:12px"><thead><tr><th>Cód.</th><th>RUC</th><th>Razón social</th><th>Nombre corto</th><th>Contactos</th><th>Acción</th><th>Avisos</th></tr></thead><tbody>' +
        plan.map((p) => '<tr><td>' + esc(p.cod) + '</td><td>' + esc(p.ruc) + '</td><td>' + esc(p.razon) + '</td><td>' + esc(nombreCorto(p.razon)) + '</td><td>' + p.cts.length + '</td><td><b>' + esc(p.accion) + '</b></td><td style="color:#B45309">' + esc(p.av.join('; ')) + '</td></tr>').join('') + '</tbody></table></div>');
      if (plan.some((p) => p.accion !== 'Omitir')) dlg.enable_primary_action();
    } catch (e) { console.error(e); dlg.fields_dict.prev.$wrapper.html('<p style="color:#B42318">No se pudo leer el archivo: ' + esc(e.message || e) + '</p>'); }
  });
  async function ejecutar() {
    if (!plan) return; dlg.disable_primary_action();
    const tareas = plan.filter((p) => p.accion !== 'Omitir'); let ok = 0; const err = [];
    for (let i = 0; i < tareas.length; i++) {
      const p = tareas[i]; frappe.show_progress('Importando clientes', i + 1, tareas.length, p.razon);
      const contacto = p.cts.join('\n');
      try {
        if (p.accion === 'Nuevo') {
          await call('frappe.client.insert', { doc: { doctype: 'Customer', customer_name: p.razon, customer_type: 'Company', customer_group: 'Commercial', territory: 'Peru', tax_id: p.ruc || null, default_currency: 'USD', metasil_codigo_cliente: p.cod, metasil_nombre_corto: nombreCorto(p.razon), metasil_plazo_pago: 30, metasil_contacto: contacto } });
        } else {
          const v = { metasil_codigo_cliente: p.cod }; if (p.ruc) v.tax_id = p.ruc; if (!p.ref.metasil_nombre_corto) v.metasil_nombre_corto = nombreCorto(p.razon); if (contacto) v.metasil_contacto = contacto;
          await call('frappe.client.set_value', { doctype: 'Customer', name: p.ref.name, fieldname: v });
        }
        ok++;
      } catch (e) { err.push(p.cod + ' ' + p.razon + ': ' + String(e.message || e).replace(/<[^>]+>/g, '').slice(0, 120)); }
    }
    frappe.hide_progress(); dlg.hide();
    frappe.msgprint({ title: 'Importación terminada', indicator: err.length ? 'orange' : 'green', message: ok + ' clientes importados o actualizados.' + (err.length ? '<br><br>No se pudieron importar ' + err.length + ':<br>' + err.map(esc).join('<br>') : '') });
    await render();
  }
}

// ---------- 6 · Recursos ----------
let PCN = null, RCOUNT = null;
async function vRecursos() {
  if (!PCN) { PCN = {}; (await list('Partida de Control', { fields: ['name', 'nombre'] })).forEach((r) => { PCN[r.name] = r.nombre; }); }
  if (!RCOUNT) { const ks = ['Todos'].concat(GRUPOS.map((g) => g[0])); const vs = await Promise.all(ks.map((k) => call('frappe.client.get_count', k === 'Todos' ? { doctype: 'Item' } : { doctype: 'Item', filters: { item_code: ['like', k + '%'] } }))); RCOUNT = {}; ks.forEach((k, i) => { RCOUNT[k] = vs[i]; }); }
  let h = '<div class="head"><div class="t"><span class="crumb">Maestros › Recursos</span><h1>Maestro de recursos y precios</h1><span class="sub">MS-OTEC-PR-02-A-03 · ' + fmt(RCOUNT.Todos, 0) + ' códigos · el mismo código se usa en presupuesto, requerimiento, OC, salida de almacén y costo de OT</span></div>' +
    '<div class="row"><button class="btn pri" data-act="alta">+ Nuevo recurso</button></div></div>';
  h += '<div class="box" style="flex-direction:row;flex-wrap:wrap;align-items:center"><label style="flex-direction:row;align-items:center;gap:10px;flex:1 1 360px">Buscar<input id="cm-q" type="search" value="' + esc(S.rq) + '" placeholder="Nombre o código, ej.: soldador, plancha, 2001"></label><span class="sub" id="cm-rc"></span></div>';
  h += '<div class="chips">' + [['Todos', 'Todos']].concat(GRUPOS).map((g) => '<button class="chip" data-rg="' + g[0] + '" aria-pressed="' + (S.rg === g[0]) + '">' + (g[0] === 'Todos' ? 'Todos' : g[0] + ' · ' + esc(g[1])) + ' <i>' + fmt(RCOUNT[g[0]] || 0, 0) + '</i></button>').join('') + '</div>';
  h += '<div class="tw"><table style="min-width:1000px"><thead><tr><th>Código</th><th style="width:32%">Denominación</th><th>Und</th><th>Naturaleza</th><th>Partida de control</th><th class="n">Precio de referencia</th><th class="n">Última OC</th><th>Estado</th></tr></thead><tbody id="cm-rb"><tr><td colspan="8" class="load">Buscando…</td></tr></tbody></table></div><div class="row" id="cm-more"></div>';
  return h;
}
let rTimer = null;
function afterRecursos() {
  const q = R.getElementById('cm-q');
  if (q) q.addEventListener('input', () => { clearTimeout(rTimer); rTimer = setTimeout(() => { S.rq = q.value; S.rlimit = 60; buscarRecursos(); }, 350); });
  buscarRecursos();
}
async function buscarRecursos() {
  const body = R.getElementById('cm-rb'); if (!body) return;
  const q = (S.rq || '').trim().replace(/\./g, '');
  const filters = []; if (S.rg !== 'Todos') filters.push(['item_code', 'like', S.rg + '%']);
  const or = q ? [['item_name', 'like', '%' + q + '%'], ['item_code', 'like', q + '%']] : null;
  const f = ['item_code', 'item_name', 'stock_uom', 'metasil_naturaleza', 'metasil_partida_control', 'metasil_precio_ref', 'metasil_moneda_ref', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_tarifa_equipo', 'metasil_estado_precio', 'metasil_fecha_ref', 'metasil_estado_catalogo'];
  const args = { doctype: 'Item', fields: f, filters: filters, order_by: 'item_code asc', limit_page_length: S.rlimit + 1 }; if (or) args.or_filters = or;
  const rows = await call('frappe.client.get_list', args);
  const more = rows.length > S.rlimit; const vis = rows.slice(0, S.rlimit);
  let oc = {};
  if (vis.length) {
    try {
      const po = await call('frappe.client.get_list', { doctype: 'Purchase Order Item', parent: 'Purchase Order', fields: ['item_code', 'rate', 'creation'], filters: [['item_code', 'in', vis.map((r) => r.item_code)], ['docstatus', '=', 1]], order_by: 'creation desc', limit_page_length: 500 });
      po.forEach((p) => { if (!(p.item_code in oc)) oc[p.item_code] = p.rate; });
    } catch (e) { oc = {}; }
  }
  const dias = (s) => s ? (Date.now() - Date.parse(s)) / 864e5 : null;
  const cf = (c) => c.slice(0, 2) + '.' + c.slice(2, 4) + '.' + c.slice(4, 7) + '.' + c.slice(7, 10) + '.' + c.slice(10);
  body.innerHTML = vis.length ? vis.map((r) => {
    let precio = '—', tag = '<span class="st rd">Sin precio</span>';
    if (N(r.metasil_tarifa_rg) || N(r.metasil_tarifa_cc)) { precio = 'S/ ' + fmt(N(r.metasil_tarifa_rg) || N(r.metasil_tarifa_cc)) + ' /h'; tag = '<span class="st ok">Escalafón</span>'; }
    else if (N(r.metasil_tarifa_equipo)) { precio = 'S/ ' + fmt(r.metasil_tarifa_equipo) + ' /h'; tag = '<span class="st ok">Tarifario</span>'; }
    else if (N(r.metasil_precio_ref)) {
      precio = (r.metasil_moneda_ref || 'S/') + ' ' + fmt(r.metasil_precio_ref);
      const e = r.metasil_estado_precio || 'Vigente', dd = dias(r.metasil_fecha_ref);
      tag = e === 'Vigente' ? (dd != null && dd > 90 ? '<span class="st am">Más de 90 días</span>' : '<span class="st ok">Vigente</span>') : '<span class="st am">' + esc(e) + '</span>';
      if (r.item_code in oc && r.metasil_moneda_ref === 'US$' && Math.abs(N(oc[r.item_code]) / N(r.metasil_precio_ref) - 1) * 100 > (N(PARAM.desvio) || 15)) tag = '<span class="st am">OC distinta</span>';
    }
    if (r.metasil_estado_catalogo && r.metasil_estado_catalogo !== 'Vigente') tag += ' <span class="st gy">' + esc(r.metasil_estado_catalogo) + '</span>';
    return '<tr class="pick" data-item="' + esc(r.item_code) + '"><td class="mono">' + esc(/^\d{14}$/.test(r.item_code) ? cf(r.item_code) : r.item_code) + '</td><td>' + esc(r.item_name) + '</td><td>' + esc(r.stock_uom) + '</td><td>' + esc(r.metasil_naturaleza || '—') + '</td><td><span class="mono">' + esc(r.metasil_partida_control || '') + '</span> · ' + esc(PCN[r.metasil_partida_control] || '') + '</td><td class="n">' + precio + '</td><td class="n">' + (r.item_code in oc ? 'US$ ' + fmt(oc[r.item_code]) : '—') + '</td><td>' + tag + '</td></tr>';
  }).join('') : '<tr><td colspan="8" class="empty">Sin resultados. Si el recurso no existe, usa “Solicitar alta de recurso”.</td></tr>';
  const rc = R.getElementById('cm-rc'); if (rc) rc.textContent = vis.length + (more ? '+' : '') + ' resultados';
  const mo = R.getElementById('cm-more'); if (mo) mo.innerHTML = more ? '<button class="btn" data-act="mas">Ver más resultados</button>' : '';
}

// ---------- eventos ----------
host.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button, a, tr'); if (!t || !host.contains(t)) return;
  const ds = t.dataset;
  try {
    if (ds.go) { ev.preventDefault(); const ex = {}; if (ds.sel) ex.sel = ds.sel; if (ds.pdf) ex.pdf = ds.pdf; if (ds.go === 'presupuesto' && ds.sel) ex.partida = null; await go(ds.go, ex); return; }
    if (ds.route) { ev.preventDefault(); if (ds.route === 'parametros-oficina-tecnica') frappe.set_route('Form', 'Parametros Oficina Tecnica'); else frappe.set_route('List', ({ 'presupuesto-meta': 'Presupuesto META', 'material-request': 'Material Request', 'stock-entry': 'Stock Entry' })[ds.route]); return; }
    if (ds.linea) { S.linea = ds.linea; await render(); return; }
    if (ds.open) { const ex = { partida: null }; if (ds.dest === 'aprobacion') ex.apr = ds.open; else if (ds.dest === 'pdf') ex.pdf = ds.open; else ex.sel = ds.open; await go(ds.dest, ex); return; }
    if (ds.tab) { S.tab = ds.tab; await render(); return; }
    if (ds.partida) { S.partida = S.partida === ds.partida ? null : ds.partida; await render(); const el = R.querySelector('.box h2'); if (el && S.partida) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (ds.apr) { S.apr = ds.apr; await render(); return; }
    if (ds.delcli) { ev.stopPropagation(); await borrarCliente(ds.delcli); return; }
    if (ds.selrev) { ev.preventDefault(); S.sel = ds.selrev; S.partida = null; await render(); return; }
    if (ds.dec) { const p = ds.dec.split('|'); await decidir(p[0], p[1]); return; }
    if (ds.rg) { S.rg = ds.rg; S.rlimit = 60; R.querySelectorAll('[data-rg]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rg === S.rg))); buscarRecursos(); return; }
    if (ds.item) { frappe.set_route('Form', 'Item', ds.item); return; }
    if (ds.cli) { frappe.set_route('Form', 'Customer', ds.cli); return; }
    const a = ds.act; if (!a) return;
    if (a === 'refrescar') { DOCS = {}; await loadProps(); await render(); }
    else if (a === 'nueva') await nuevaSolicitud();
    else if (a === 'abrir') { if (ds.tabcom) { await datosComerciales(ds.name); return; } try { sessionStorage.setItem('ot_open', JSON.stringify({ name: ds.name, tab: ds.ppartida ? 'apu' : 'partidas', partida: ds.ppartida || null })); } catch (e) { /* sin almacenamiento */ } frappe.set_route('Workspaces', 'Oficina Tecnica'); }
    else if (a === 'docs') await editarDocs(ds.name); else if (a === 'csv') await exportCSV();
    else if (a === 'enviar') await enviarAprobacion();
    else if (a === 'emitir') await emitir();
    else if (a === 'ganada') await resultado(true); else if (a === 'enviarpry') { if (await enviarAProyectos(S.pdf)) { toast('Enviada a Proyectos'); await loadProps(); await render(); } }
    else if (a === 'perdida') await resultado(false);
      else if (a === 'declinar') await declinar();
    else if (a === 'cambios') await revCliente();
    else if (a === 'guardarcli') await guardarCliente();
    
    else if (a === 'limpiarcli') { S.cform = null; S.cerr = []; await render(); }
    else if (a === 'mas') { S.rlimit += 60; await buscarRecursos(); }
    else if (a === 'plantillacli') plantillaClientes();
    else if (a === 'alta') { const r = await nuevoRecurso({ modo: 'catalogo', motivo: 'Alta desde Comercial' }); if (r) { frappe.show_alert({ message: 'Recurso ' + r.code + ' creado · alta solicitada', indicator: 'green' }, 5); try { await buscarRecursos(); } catch (e) { } } }
    
  } catch (e) { console.error(e); frappe.msgprint('Error: ' + esc(e.message || e)); }
});
host.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.dataset.pick === 'sel') { S.sel = t.value; S.partida = null; await render(); }
  else if (t.dataset.pick === 'pdf') { S.pdf = t.value; await render(); }
  else if (t.dataset.cf) { S.cform[t.dataset.cf] = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.cf === 'ruc' || t.dataset.cf === 'cod') await render(); }
});
host.addEventListener('input', (ev) => { const t = ev.target; if (t.id === 'cm-cq') { S.cq = t.value; filtrarClientes(); return; } if (t.dataset.cf && S.cform && t.type !== 'checkbox') S.cform[t.dataset.cf] = t.value; });
function filtrarClientes() {
  const q = normH(S.cq || ''); let n = 0;
  R.querySelectorAll('tr[data-q]').forEach((tr) => { const ok = !q || tr.dataset.q.indexOf(q) >= 0; tr.style.display = ok ? '' : 'none'; if (ok) n++; });
  const none = R.getElementById('cm-cnone'); if (none) none.style.display = n ? 'none' : '';
  const ct = R.getElementById('cm-ccount'); if (ct) ct.textContent = (q ? n + ' de ' : '') + R.querySelectorAll('tr[data-q]').length + ' clientes';
}

(async () => { try { await loadProps(); } catch (e) { console.error(e); } await render(); })();
})();
