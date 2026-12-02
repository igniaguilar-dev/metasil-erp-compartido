// Buscador de recursos en ventana emergente (formulario de la Propuesta, uso del administrador)
function ms_buscador(frm, tabla) {
  const e = frappe.utils.escape_html;
  const claves = (frm.doc.partidas || []).map(p => p.clave).filter(Boolean);
  const sel = new Map(); let rows = [], timer = null;
  const d = new frappe.ui.Dialog({ title: 'Buscar recurso del catálogo', size: 'extra-large', fields: [
    tabla === 'apu' ? { fieldname: 'clave', fieldtype: 'Select', label: 'Agregar a la partida', options: claves.join('\n'), default: claves[0] } : { fieldname: 'fase', fieldtype: 'Select', label: 'Fase', options: (frm.doc.fases || []).map(f => f.codigo).join('\n'), default: 'GG' },
    { fieldtype: 'Column Break' },
    { fieldname: 'grupo', fieldtype: 'Select', label: 'Grupo', options: 'Todos\n10 · Personal\n20 · Materiales\n30 · Equipos de procura\n40 · Servicios de terceros\n50 · Servicios internos\n60 · Equipos propios\n70 · Campo y movilización\n80 · Seguros', default: 'Todos', onchange: () => buscar() },
    { fieldtype: 'Section Break' },
    { fieldname: 'q', fieldtype: 'Data', label: 'Buscar por nombre o código', placeholder: 'soldador, plancha 1/2, 2001…' },
    { fieldname: 'res', fieldtype: 'HTML' } ],
    primary_action_label: 'Agregar seleccionados', primary_action: () => {
      if (!sel.size) { frappe.show_alert({ message: 'Marca al menos un recurso', indicator: 'orange' }); return; }
      const v = d.get_values();
      sel.forEach((cant, code) => {
        if (tabla === 'apu') frm.add_child('apu', { clave: v.clave, recurso: code, cuadrilla: 0, cantidad: flt(cant) });
        else frm.add_child('sin_apu', { cotizacion: 'MADRE', fase: v.fase || 'GG', recurso: code, cantidad: flt(cant) || 1 });
      });
      frm.refresh_field(tabla); frm.dirty(); d.hide();
      frappe.show_alert({ message: sel.size + ' recurso(s) agregados. Guarda para recalcular.', indicator: 'green' });
    } });
  const pintar = () => {
    const precio = r => r.metasil_tarifa_rg || r.metasil_tarifa_cc ? 'S/ ' + format_number(r.metasil_tarifa_rg || r.metasil_tarifa_cc, null, 2) + ' /h' : (r.metasil_tarifa_equipo ? 'S/ ' + format_number(r.metasil_tarifa_equipo, null, 2) + ' /h' : (r.metasil_precio_ref ? (r.metasil_moneda_ref || 'S/') + ' ' + format_number(r.metasil_precio_ref, null, 2) : '—'));
    let h = '<div style="max-height:55vh;overflow:auto"><table class="table table-sm table-hover" style="font-size:12.5px"><thead><tr><th></th><th>Código</th><th>Denominación</th><th>Und</th><th>Partida</th><th class="text-right">Precio ref.</th><th style="width:110px">Cantidad</th></tr></thead><tbody>';
    h += rows.length ? rows.map(r => '<tr data-c="' + e(r.item_code) + '" style="cursor:pointer' + (sel.has(r.item_code) ? ';background:var(--subtle-accent)' : '') + '"><td><input type="checkbox"' + (sel.has(r.item_code) ? ' checked' : '') + ' style="pointer-events:none"></td><td>' + e(r.item_code) + '</td><td>' + e(r.item_name) + '</td><td>' + e(r.stock_uom) + '</td><td>' + e(r.metasil_partida_control || '') + '</td><td class="text-right">' + precio(r) + '</td><td>' + (sel.has(r.item_code) ? '<input class="form-control input-xs" data-q="' + e(r.item_code) + '" value="' + e(sel.get(r.item_code)) + '" placeholder="0">' : '') + '</td></tr>').join('') : '<tr><td colspan="7" class="text-muted">Escribe para buscar.</td></tr>';
    h += '</tbody></table></div><div class="text-muted small">' + sel.size + ' seleccionados · toca una fila para marcarla</div>';
    d.fields_dict.res.$wrapper.html(h);
  };
  const buscar = async () => {
    const raw = (d.get_value('q') || '').trim(), q = raw.replace(/\./g, ''), g = (d.get_value('grupo') || 'Todos').slice(0, 2);
    const args = { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_partida_control', 'metasil_precio_ref', 'metasil_moneda_ref', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_tarifa_equipo'], filters: g === 'To' ? [] : [['item_code', 'like', g + '%']], order_by: 'item_code asc', limit_page_length: 80 };
    if (raw) args.or_filters = [['item_name', 'like', '%' + raw.replace(/\s+/g, '%') + '%'], ['item_code', 'like', q + '%']];
    rows = await frappe.xcall('frappe.client.get_list', args); pintar();
  };
  d.fields_dict.q.$input.on('input', () => { clearTimeout(timer); timer = setTimeout(buscar, 280); });
  d.fields_dict.res.$wrapper.on('click', 'tr[data-c]', (ev) => { if ($(ev.target).is('input[data-q]')) return; const c = $(ev.currentTarget).attr('data-c'); if (sel.has(c)) sel.delete(c); else sel.set(c, ''); pintar(); d.fields_dict.res.$wrapper.find('input[data-q="' + c + '"]').focus(); });
  d.fields_dict.res.$wrapper.on('input', 'input[data-q]', (ev) => sel.set($(ev.target).attr('data-q'), ev.target.value));
  d.show(); pintar(); setTimeout(() => d.fields_dict.q.$input.focus(), 300); buscar();
}
frappe.ui.form.on('Propuesta', {
  refresh(frm) {
    if (frm.doc.docstatus !== 0) return;
    frm.fields_dict.apu.grid.add_custom_button('Buscar recursos (catálogo)', () => ms_buscador(frm, 'apu'));
    frm.fields_dict.sin_apu.grid.add_custom_button('Buscar recursos (catálogo)', () => ms_buscador(frm, 'sin_apu'));
  }
});
