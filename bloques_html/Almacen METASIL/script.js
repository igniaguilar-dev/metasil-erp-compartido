// ===== METASIL ERP · Módulo Almacén (bloque del espacio "Almacen") =====
// Recepción de compras, envío a obra, salida a partida (consumo) y devolución. Control de stock: kardex, mínimos, ubicación e inventario físico. Cada salida queda cargada a su partida y artículo de la OT.
(function () {
const R = root_element;
const host = R.querySelector('#al-app');
if (!host) return;
if (!document.getElementById('al-global')) {
  const st = document.createElement('style'); st.id = 'al-global';
  st.textContent = 'body.al-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('al-wide', /\/almacen/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('al-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const toast = (m, i) => frappe.show_alert({ message: m, indicator: i || 'green' }, 5);
const LIMA = 'METASIL CENTRAL - M', GRUPO = 'Todos los almacenes - M', CIA = 'Metasil';
const S = { view: 'recibir', po: null, ot: null, src: LIMA, pot: null, wh: LIMA, q: {}, busy: false, loaded: false, qs: '', art: null, kwh: '', cwh: LIMA, cap: false };
const D = { pos: [], ots: [], whs: [], pot: {}, art: {}, stock: {}, items: {}, reo: null, min: null, ubic: {}, kx: {}, cnt: {} };

// ---------- datos ----------
async function cargar() {
  D.pos = await list('Purchase Order', { filters: [['docstatus', '=', 1], ['per_received', '<', 100], ['status', 'not in', ['Closed', 'On Hold', 'Completed']]], fields: ['name', 'supplier', 'transaction_date', 'schedule_date', 'per_received', 'grand_total', 'currency'], order_by: 'schedule_date asc' });
  D.ots = (await list('Project', { filters: [['status', '=', 'Open'], ['metasil_propuesta', 'is', 'set']], fields: ['name', 'project_name', 'customer', 'metasil_almacen', 'metasil_tipo_ot'], order_by: 'project_name asc' }));
  D.whs = (await list('Warehouse', { filters: [['is_group', '=', 0], ['company', '=', CIA], ['disabled', '=', 0]], fields: ['name'] })).map((w) => w.name);
  try { await cargarMin(); } catch (e) { D.min = []; D.reo = {}; }
  S.loaded = true;
}
async function stockDe(wh, codes) {
  const r = {}; if (!codes.length) return r;
  (await list('Bin', { filters: [['warehouse', '=', wh], ['item_code', 'in', codes]], fields: ['item_code', 'actual_qty'] })).forEach((b) => r[b.item_code] = N(b.actual_qty));
  return r;
}
const otNom = (n) => { const o = D.ots.find((x) => x.name === n); return o ? o.project_name : (n || '—'); };
async function almacenObra(ot) {
  const o = D.ots.find((x) => x.name === ot);
  if (o && o.metasil_almacen) return o.metasil_almacen;
  const nombre = 'Obra ' + (o ? o.project_name : ot);
  let wh = (await list('Warehouse', { filters: { warehouse_name: nombre, company: CIA }, fields: ['name'] }))[0];
  if (!wh) wh = await call('frappe.client.insert', { doc: { doctype: 'Warehouse', warehouse_name: nombre, company: CIA, parent_warehouse: GRUPO } });
  await call('frappe.client.set_value', { doctype: 'Project', name: ot, fieldname: { metasil_almacen: wh.name } });
  if (o) o.metasil_almacen = wh.name; if (D.whs.indexOf(wh.name) < 0) D.whs.push(wh.name);
  return wh.name;
}

// ---------- marco ----------
function head(t, sub, btns) { return '<div class="head"><div class="t"><div class="crumb">Almacén › ' + esc(t) + '</div><h1>' + esc(t) + '</h1><div class="sub">' + sub + '</div></div><div class="row">' + (btns || '') + '</div></div>'; }
function shell(inner) {
  const nav = [['recibir', 'Recibir compras' + (D.pos.length ? ' <span class="badge">' + D.pos.length + '</span>' : '')], ['transferir', 'Enviar a obra'], ['salida', 'Salida a partida'], ['devolucion', 'Devolución de obra'], ['stock', 'Stock por almacén'], ['minimos', 'Bajo mínimo' + (D.min && D.min.length ? ' <span class="badge">' + D.min.length + '</span>' : '')], ['kardex', 'Kardex'], ['conteo', 'Inventario físico']];
  return '<div class="app"><nav class="nav"><div class="brand"><div class="logo">AL</div><div><b>METASIL</b><small>Almacén</small></div></div><div class="navh">Movimientos</div>' +
    nav.map((n) => '<button data-v="' + n[0] + '"' + (S.view === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</button>').join('') +
    '<div class="navh">Cómo se carga</div><div style="padding:0 10px;font-size:12px;line-height:1.6;color:#A9B2BC">Enviar a obra mueve stock y no es consumo. La salida a partida es el consumo: queda cargada a la partida y al artículo de la OT.</div></nav><main class="main">' + inner + '</main></div>';
}
const otSel = (attr) => '<label>OT<select data-' + attr + '><option value="">Elige la OT…</option>' + D.ots.map((o) => '<option value="' + esc(o.name) + '"' + (S.ot === o.name ? ' selected' : '') + '>' + esc(o.project_name) + '</option>').join('') + '</select></label>';
const qIn = (k, max) => '<input type="number" min="0" step="any" style="width:100px;min-height:32px" data-qk="' + esc(k) + '" value="' + esc(S.q[k] || '') + '"' + (max != null ? ' data-max="' + max + '"' : '') + '>';

// ---------- 1 · recibir compras ----------
function vRecibir() {
  let h = head('Recibir compras', 'Órdenes de compra aprobadas que todavía no llegan completas. Registra lo que llegó y en qué almacén.', '<button class="btn" data-a="recargar">Actualizar</button>');
  if (!D.pos.length) return shell(h + '<div class="empty">No hay órdenes de compra por recibir.</div>');
  h += '<div style="display:grid;grid-template-columns:minmax(220px,280px) minmax(0,1fr);gap:16px;align-items:start"><div class="list">' + D.pos.map((p) => '<button class="li" data-po="' + esc(p.name) + '" aria-current="' + (S.po === p.name) + '"><span class="mono">' + esc(p.name) + '</span><b style="font-size:13px">' + esc(p.supplier) + '</b><small>Entrega ' + fdate(p.schedule_date) + ' · recibido ' + fmt(p.per_received, 0) + ' %</small></button>').join('') + '</div><div style="display:flex;flex-direction:column;gap:12px;min-width:0">';
  const d = D.items[S.po];
  if (!S.po) h += '<div class="empty">Elige una orden de compra.</div>';
  else if (!d) { cargarPO(S.po); h += '<div class="empty">Cargando…</div>'; }
  else {
    const pend = d.items.filter((x) => N(x.qty) - N(x.received_qty) > 1e-9);
    h += '<label>Almacén donde llega<select data-wh>' + D.whs.map((w) => '<option' + (S.wh === w ? ' selected' : '') + '>' + esc(w) + '</option>').join('') + '</select></label>';
    h += '<div class="tw"><table><thead><tr><th>Artículo</th><th>OT · partida</th><th class="n">Pedido</th><th class="n">Ya recibido</th><th class="n">Pendiente</th><th>Llegó</th></tr></thead><tbody>' + pend.map((x) => { const pe = N(x.qty) - N(x.received_qty); return '<tr><td><span class="mono">' + esc(x.item_code) + '</span><small>' + esc(x.item_name) + '</small></td><td>' + esc(otNom(x.project)) + '<small>' + esc(x.partida_ot || '') + '</small></td><td class="n">' + fmt(x.qty, 2) + ' ' + esc(x.uom) + '</td><td class="n">' + fmt(x.received_qty, 2) + '</td><td class="n">' + fmt(pe, 2) + '</td><td>' + qIn('r|' + x.name, pe) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="row"><button class="btn" data-a="todo">Llegó todo lo pendiente</button><button class="btn pri" data-a="recibir">Registrar recepción</button></div>';
  }
  return shell(h + '</div></div>');
}
async function cargarPO(n) { if (D.busyPO) return; D.busyPO = true; try { D.items[n] = await call('frappe.client.get', { doctype: 'Purchase Order', name: n }); } catch (e) { D.items[n] = { items: [] }; } D.busyPO = false; render(); }
async function recibir() {
  const d = D.items[S.po]; const sel = d.items.filter((x) => N(S.q['r|' + x.name]) > 0);
  if (!sel.length) { frappe.msgprint('Escribe cuánto llegó de al menos un artículo.'); return; }
  for (const x of sel) if (N(S.q['r|' + x.name]) > N(x.qty) - N(x.received_qty) + 1e-9) { frappe.msgprint('De ' + esc(x.item_name) + ' llegó más de lo pendiente. Corrige la cantidad.'); return; }
  S.busy = true;
  try {
    const pr = await call('erpnext.buying.doctype.purchase_order.purchase_order.make_purchase_receipt', { source_name: S.po });
    const qd = {}; sel.forEach((x) => qd[x.name] = N(S.q['r|' + x.name]));
    pr.items = pr.items.filter((i) => qd[i.purchase_order_item]).map((i) => Object.assign(i, { qty: qd[i.purchase_order_item], received_qty: qd[i.purchase_order_item], stock_qty: qd[i.purchase_order_item] * N(i.conversion_factor || 1), warehouse: S.wh }));
    pr.set_warehouse = S.wh;
    const doc = await call('frappe.client.insert', { doc: pr });
    await call('frappe.client.submit', { doc: doc });
    toast('Recepción ' + doc.name + ' registrada en ' + S.wh);
    S.q = {}; delete D.items[S.po]; await cargar();
  } catch (e) { frappe.msgprint('No se pudo registrar la recepción: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// ---------- artículos de la OT con stock ----------
async function cargarPartidas(ot) { D.pot[ot] = await list('Partida de OT', { filters: [['ot', '=', ot], ['tipo', 'in', ['APU', 'Sin APU']]], fields: ['name', 'clave', 'descripcion', 'item_ot', 'fase'], order_by: 'clave asc' }); }
async function cargarArts(ot, pot, wh) {
  const f = [['ot', '=', ot], ['es_mano_obra', '=', 0], ['recurso', 'is', 'set']]; if (pot) f.push(['partida_ot', '=', pot]);
  let A = (await list('Articulo de OT', { filters: f, fields: ['name', 'partida_ot', 'recurso', 'denominacion', 'und', 'cantidad_meta', 'partida_control'] })).filter((a) => ['HH', '%MO'].indexOf(String(a.und || '').toUpperCase()) < 0);
  const st = await stockDe(wh, [...new Set(A.map((a) => a.recurso))]);
  return { A: A, st: st };
}

// ---------- 2 · enviar a obra (transferencia) ----------
function vTransferir() {
  let h = head('Enviar a obra', 'Mueve material del almacén de Lima al almacén de la obra. No es consumo: el consumo se registra en «Salida a partida».', '');
  h += '<div class="form">' + otSel('ot') + '</div>';
  if (!S.ot) return shell(h + '<div class="empty">Elige la OT.</div>');
  const k = 'tr|' + S.ot; const d = D.art[k];
  if (!d) { (async () => { if (!D.pot[S.ot]) await cargarPartidas(S.ot); D.art[k] = await cargarArts(S.ot, null, LIMA); render(); })(); return shell(h + '<div class="empty">Cargando…</div>'); }
  const items = {}; d.A.forEach((a) => { if (N(d.st[a.recurso]) > 0) { const x = items[a.recurso] || (items[a.recurso] = { recurso: a.recurso, den: a.denominacion, und: a.und, meta: 0 }); x.meta += N(a.cantidad_meta); } });
  const L = Object.values(items);
  const o = D.ots.find((x) => x.name === S.ot) || {};
  h += '<div class="msg b">Destino: <b>' + esc(o.metasil_almacen || 'Obra ' + (o.project_name || '')) + '</b>' + (o.metasil_almacen ? '' : ' (se crea al primer envío)') + '. Se listan los artículos del presupuesto de esta OT que hay en Lima.</div>';
  if (!L.length) return shell(h + '<div class="empty">No hay en Lima artículos del presupuesto de esta OT.</div>');
  h += '<div class="tw"><table><thead><tr><th>Artículo</th><th>Und</th><th class="n">META de la OT</th><th class="n">Stock en Lima</th><th>Enviar</th></tr></thead><tbody>' + L.map((x) => '<tr><td><span class="mono">' + esc(x.recurso) + '</span><small>' + esc(x.den) + '</small></td><td>' + esc(x.und) + '</td><td class="n">' + fmt(x.meta, 2) + '</td><td class="n">' + fmt(d.st[x.recurso], 2) + '</td><td>' + qIn('t|' + x.recurso, d.st[x.recurso]) + '</td></tr>').join('') + '</tbody></table></div>';
  return shell(h + '<div class="row"><button class="btn pri" data-a="transferir">Enviar a la obra</button></div>');
}
async function transferir() {
  const d = D.art['tr|' + S.ot]; const sel = Object.keys(S.q).filter((k) => k.indexOf('t|') === 0 && N(S.q[k]) > 0).map((k) => ({ code: k.slice(2), qty: N(S.q[k]) }));
  if (!sel.length) { frappe.msgprint('Escribe cuánto envías de al menos un artículo.'); return; }
  for (const x of sel) if (x.qty > N(d.st[x.code]) + 1e-9) { frappe.msgprint('No hay suficiente stock en Lima de ' + esc(x.code) + '.'); return; }
  S.busy = true;
  try {
    const dest = await almacenObra(S.ot);
    const doc = await call('frappe.client.insert', { doc: { doctype: 'Stock Entry', stock_entry_type: 'Material Transfer', company: CIA, from_warehouse: LIMA, to_warehouse: dest, project: S.ot, items: sel.map((x) => ({ item_code: x.code, qty: x.qty, s_warehouse: LIMA, t_warehouse: dest, project: S.ot })) } });
    await call('frappe.client.submit', { doc: doc });
    toast('Enviado a ' + dest + ' (' + doc.name + ')'); S.q = {}; delete D.art['tr|' + S.ot];
  } catch (e) { frappe.msgprint('No se pudo enviar: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// ---------- 3 · salida a partida (consumo) ----------
function vSalida(dev) {
  const t = dev ? 'Devolución de obra' : 'Salida a partida';
  let h = head(t, dev ? 'Lo que vuelve de la obra sin usar. Descuenta el consumo de la partida y regresa al almacén.' : 'Entrega material para una partida. Queda como consumo de esa partida y de su artículo en el control de la PMO.', '');
  const o = D.ots.find((x) => x.name === S.ot) || {};
  const whs = [LIMA].concat(o.metasil_almacen ? [o.metasil_almacen] : []);
  if (whs.indexOf(S.src) < 0) S.src = whs[whs.length - 1];
  h += '<div class="form">' + otSel('ot') + (S.ot ? '<label>' + (dev ? 'Vuelve al almacén' : 'Sale del almacén') + '<select data-src>' + whs.map((w) => '<option' + (S.src === w ? ' selected' : '') + '>' + esc(w) + '</option>').join('') + '</select></label>' : '') + '</div>';
  if (!S.ot) return shell(h + '<div class="empty">Elige la OT.</div>');
  if (!D.pot[S.ot]) { cargarPartidas(S.ot).then(render); return shell(h + '<div class="empty">Cargando partidas…</div>'); }
  h += '<label>Partida<select data-pot><option value="">Elige la partida…</option>' + D.pot[S.ot].map((p) => '<option value="' + esc(p.name) + '"' + (S.pot === p.name ? ' selected' : '') + '>' + esc(p.clave + ' · ' + p.descripcion) + '</option>').join('') + '</select></label>';
  if (!S.pot) return shell(h);
  const k = (dev ? 'dv|' : 'sl|') + S.pot + '|' + S.src; const d = D.art[k];
  if (!d) { cargarArts(S.ot, S.pot, S.src).then((r) => { D.art[k] = r; render(); }); return shell(h + '<div class="empty">Cargando artículos…</div>'); }
  if (!d.A.length) return shell(h + '<div class="empty">Esta partida no tiene materiales ni equipos en su presupuesto.</div>');
  h += '<div class="tw"><table><thead><tr><th>Artículo</th><th>Und</th><th class="n">META</th><th class="n">Stock en ' + esc(S.src) + '</th><th>' + (dev ? 'Devuelve' : 'Entrega') + '</th></tr></thead><tbody>' + d.A.map((a) => '<tr><td><span class="mono">' + esc(a.recurso) + '</span><small>' + esc(a.denominacion) + '</small></td><td>' + esc(a.und) + '</td><td class="n">' + fmt(a.cantidad_meta, 2) + '</td><td class="n">' + fmt(d.st[a.recurso], 2) + '</td><td>' + (dev || N(d.st[a.recurso]) > 0 ? qIn((dev ? 'd|' : 's|') + a.name, dev ? null : d.st[a.recurso]) : '<small>Sin stock</small>') + '</td></tr>').join('') + '</tbody></table></div>';
  return shell(h + '<div class="row"><button class="btn pri" data-a="' + (dev ? 'devolver' : 'salida') + '">' + (dev ? 'Registrar devolución' : 'Registrar salida') + '</button></div>');
}
async function salida(dev) {
  const k = (dev ? 'dv|' : 'sl|') + S.pot + '|' + S.src; const d = D.art[k]; const p = D.pot[S.ot].find((x) => x.name === S.pot);
  const sel = d.A.filter((a) => N(S.q[(dev ? 'd|' : 's|') + a.name]) > 0);
  if (!sel.length) { frappe.msgprint('Escribe la cantidad de al menos un artículo.'); return; }
  if (!dev) for (const a of sel) if (N(S.q['s|' + a.name]) > N(d.st[a.recurso]) + 1e-9) { frappe.msgprint('No hay suficiente stock de ' + esc(a.denominacion) + ' en ' + esc(S.src) + '.'); return; }
  S.busy = true;
  try {
    // la devolución entra al costo promedio con que salió ese artículo
    let tasa = {};
    if (dev) (await list('Stock Entry Detail', { parent: 'Stock Entry', filters: [['docstatus', '=', 1], ['articulo_ot', 'in', sel.map((a) => a.name)], ['t_warehouse', 'is', 'not set']], fields: ['articulo_ot', 'qty', 'amount'] })).forEach((x) => { const t = tasa[x.articulo_ot] || (tasa[x.articulo_ot] = { q: 0, m: 0 }); t.q += N(x.qty); t.m += N(x.amount); });
    const items = sel.map((a) => Object.assign({ item_code: a.recurso, qty: N(S.q[(dev ? 'd|' : 's|') + a.name]), project: S.ot, item_ot: p.item_ot || null, fase_de_ejecucion: p.fase || null, partida_de_control: a.partida_control || null, partida_ot: p.name, articulo_ot: a.name },
      dev ? { t_warehouse: S.src, basic_rate: tasa[a.name] && tasa[a.name].q ? tasa[a.name].m / tasa[a.name].q : 0, allow_zero_valuation_rate: tasa[a.name] && tasa[a.name].q ? 0 : 1 } : { s_warehouse: S.src }));
    const doc = await call('frappe.client.insert', { doc: Object.assign({ doctype: 'Stock Entry', stock_entry_type: dev ? 'Material Receipt' : 'Material Issue', company: CIA, project: S.ot, remarks: (dev ? 'Devolución de obra · ' : 'Salida a partida · ') + otNom(S.ot) + ' · ' + p.clave, items: items }, dev ? { to_warehouse: S.src } : { from_warehouse: S.src }) });
    await call('frappe.client.submit', { doc: doc });
    toast((dev ? 'Devolución ' : 'Salida ') + doc.name + ' cargada a ' + p.clave); S.q = {}; delete D.art[k];
  } catch (e) { frappe.msgprint('No se pudo registrar: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// ---------- 4 · control de stock (2026-11-13: traído de la app de procura: kardex, mínimos, ubicación, inventario físico) ----------
const VT = { 'Purchase Receipt': 'Recepción de compra', 'Stock Reconciliation': 'Inventario físico', 'Delivery Note': 'Despacho', 'Purchase Invoice': 'Factura de compra', 'Sales Invoice': 'Factura de venta' };
const SET = { 'Material Transfer': 'Envío a obra', 'Material Issue': 'Salida a partida', 'Material Receipt': 'Ingreso / devolución', 'Manufacture': 'Fabricación', 'Material Transfer for Manufacture': 'Envío a producción', 'Repack': 'Reempaque' };
const nrm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const flink = (dt, n) => '<a href="' + esc(frappe.utils.get_form_link(dt, n)) + '" target="_blank">' + esc(n) + '</a>';
const whSel = (attr, val, todos) => '<label>Almacén<select data-' + attr + '>' + (todos ? '<option value="">Todos</option>' : '') + D.whs.map((w) => '<option value="' + esc(w) + '"' + (val === w ? ' selected' : '') + '>' + esc(w) + '</option>').join('') + '</select></label>';
const kpi = (t, v, c) => '<div style="border:1px solid #d9dee3;border-radius:8px;padding:8px 14px;min-width:130px;background:#fff"><small style="display:block;color:#5b6670">' + t + '</small><b style="font-size:18px' + (c ? ';color:' + c : '') + '">' + v + '</b></div>';
const kpis = (a) => '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:4px 0 12px">' + a.join('') + '</div>';
function dlg(title, fields, label) { return new Promise((res) => { const d = new frappe.ui.Dialog({ title: title, fields: fields, primary_action_label: label || 'Guardar', primary_action: (x) => { res(x); d.hide(); } }); d.onhide = () => res(null); d.show(); }); }
async function nombres(codes) {
  const n = {}; const u = [...new Set(codes)].filter(Boolean);
  for (let i = 0; i < u.length; i += 400) (await list('Item', { filters: [['name', 'in', u.slice(i, i + 400)]], fields: ['name', 'item_name', 'stock_uom', 'valuation_rate', 'metasil_precio_ref', 'is_stock_item'] })).forEach((x) => n[x.name] = x);
  return n;
}
async function cargarMin() {
  const R = await list('Item Reorder', { parent: 'Item', fields: ['name', 'parent', 'warehouse', 'warehouse_reorder_level', 'warehouse_reorder_qty'] });
  D.reo = {}; R.forEach((r) => D.reo[r.parent + '|' + r.warehouse] = r);
  const codes = [...new Set(R.map((r) => r.parent))];
  const bins = {};
  if (codes.length) (await list('Bin', { filters: [['item_code', 'in', codes]], fields: ['item_code', 'warehouse', 'actual_qty', 'ordered_qty', 'indented_qty'] })).forEach((b) => bins[b.item_code + '|' + b.warehouse] = b);
  const nm = await nombres(codes);
  D.min = R.map((r) => { const b = bins[r.parent + '|' + r.warehouse] || {}; const it = nm[r.parent] || {}; const act = N(b.actual_qty), ped = N(b.ordered_qty) + N(b.indented_qty); return { code: r.parent, nombre: it.item_name || '', und: it.stock_uom || '', wh: r.warehouse, min: N(r.warehouse_reorder_level), rq: N(r.warehouse_reorder_qty), act: act, ped: ped, falta: Math.max(0, N(r.warehouse_reorder_level) - act - ped) }; })
    .filter((x) => x.min > 0 && x.act < x.min).sort((a, b) => (b.falta > 0) - (a.falta > 0) || a.wh.localeCompare(b.wh) || a.code.localeCompare(b.code));
}
const minDefaults = () => (D.min || []).forEach((x) => { const k = 'm|' + x.code + '|' + x.wh; if (S.q[k] === undefined && x.falta > 0) S.q[k] = String(Math.max(x.rq, x.falta)); });
async function cargarUbic(wh) { const m = {}; (await list('Ubicacion de Articulo', { filters: [['almacen', '=', wh]], fields: ['name', 'articulo', 'posicion'] })).forEach((u) => m[u.articulo] = u); D.ubic[wh] = m; return m; }

// 4a · stock por almacén
function vStock() {
  let h = head('Stock por almacén', 'Existencias, ubicación en el almacén, stock mínimo y valor. «Kardex» muestra todos los movimientos del artículo.', '<button class="btn" data-a="restock">Actualizar</button>');
  h += '<div class="form">' + whSel('wh', S.wh) + '<label>Buscar<input data-qs placeholder="Código, nombre o ubicación…" value="' + esc(S.qs || '') + '"></label></div>';
  const d = D.stock[S.wh];
  if (!d) {
    (async () => {
      const b = await list('Bin', { filters: [['warehouse', '=', S.wh], ['actual_qty', '!=', 0]], fields: ['item_code', 'actual_qty', 'stock_value', 'valuation_rate', 'stock_uom'], order_by: 'item_code asc' });
      const nm = await nombres(b.map((x) => x.item_code)); await cargarUbic(S.wh); if (!D.reo) await cargarMin();
      D.stock[S.wh] = b.map((x) => Object.assign({ nombre: (nm[x.item_code] || {}).item_name || '' }, x)); render();
    })();
    return shell(h + '<div class="empty">Cargando…</div>');
  }
  const U = D.ubic[S.wh] || {}; const reo = D.reo || {};
  const tot = d.reduce((t, x) => t + N(x.stock_value), 0);
  const bajo = d.filter((x) => { const r = reo[x.item_code + '|' + S.wh]; return r && N(r.warehouse_reorder_level) > 0 && N(x.actual_qty) < N(r.warehouse_reorder_level); }).length;
  const sinUb = d.filter((x) => !U[x.item_code]).length;
  h += kpis([kpi('Artículos con stock', fmt(d.length, 0)), kpi('Valor del almacén', 'S/ ' + fmt(tot)), kpi('Bajo mínimo', fmt(bajo, 0), bajo ? '#c0392b' : ''), kpi('Sin ubicación', fmt(sinUb, 0), sinUb ? '#b9770e' : '')]);
  if (!d.length) return shell(h + '<div class="empty">Este almacén no tiene existencias. Para cargar el stock inicial usa «Inventario físico».</div>');
  h += '<div class="tw"><table><thead><tr><th>Artículo</th><th>Ubicación</th><th class="n">Cantidad</th><th>Und</th><th class="n">Mínimo</th><th class="n">Costo prom.</th><th class="n">Valor</th><th></th></tr></thead><tbody>' + d.map((x) => {
    const u = U[x.item_code]; const r = reo[x.item_code + '|' + S.wh]; const mn = r ? N(r.warehouse_reorder_level) : 0; const low = mn > 0 && N(x.actual_qty) < mn;
    return '<tr data-txt="' + esc(nrm(x.item_code + ' ' + x.nombre + ' ' + (u ? u.posicion : ''))) + '"><td><span class="mono">' + esc(x.item_code) + '</span><small>' + esc(x.nombre) + '</small></td>' +
      '<td><button class="btn" style="min-height:28px;padding:2px 8px" data-ub="' + esc(x.item_code) + '">' + (u ? esc(u.posicion) : '<span style="color:#8a949e">+ ubicar</span>') + '</button></td>' +
      '<td class="n"' + (low ? ' style="color:#c0392b;font-weight:600"' : '') + '>' + fmt(x.actual_qty, 2) + '</td><td>' + esc(x.stock_uom || '') + '</td>' +
      '<td class="n"><button class="btn" style="min-height:28px;padding:2px 8px" data-mn="' + esc(x.item_code) + '">' + (mn ? fmt(mn, 2) : '<span style="color:#8a949e">definir</span>') + '</button></td>' +
      '<td class="n">' + fmt(x.valuation_rate) + '</td><td class="n">' + fmt(x.stock_value) + '</td><td><button class="btn" style="min-height:28px;padding:2px 8px" data-k="' + esc(x.item_code) + '">Kardex</button></td></tr>';
  }).join('') + '</tbody><tfoot><tr><td colspan="6"><b>Total</b></td><td class="n"><b>' + fmt(tot) + '</b></td><td></td></tr></tfoot></table></div>';
  return shell(h);
}
async function editUbic(code) {
  const U = D.ubic[S.wh] || {}; const u = U[code];
  const v = await dlg('Ubicación de ' + code + ' en ' + S.wh, [{ fieldname: 'posicion', fieldtype: 'Data', label: 'Estante / posición', default: u ? u.posicion : '', description: 'Ejemplo: E-03 · nivel 2 · caja 14. Déjalo vacío para quitar la ubicación.' }]);
  if (!v) return;
  const pos = String(v.posicion || '').trim();
  try {
    if (u && !pos) await call('frappe.client.delete', { doctype: 'Ubicacion de Articulo', name: u.name });
    else if (u) await call('frappe.client.set_value', { doctype: 'Ubicacion de Articulo', name: u.name, fieldname: 'posicion', value: pos });
    else if (pos) await call('frappe.client.insert', { doc: { doctype: 'Ubicacion de Articulo', articulo: code, almacen: S.wh, posicion: pos } });
    await cargarUbic(S.wh); toast('Ubicación guardada');
  } catch (e) { frappe.msgprint('No se pudo guardar la ubicación: ' + esc((e && e.message) || e)); }
  render();
}
async function editMin(code, wh) {
  if (!D.reo) await cargarMin();
  const r = D.reo[code + '|' + wh];
  const v = await dlg('Stock mínimo de ' + code + ' en ' + wh, [
    { fieldname: 'min', fieldtype: 'Float', label: 'Stock mínimo', default: r ? N(r.warehouse_reorder_level) : 0, description: 'Cuando el stock baje de aquí, el artículo aparece en «Bajo mínimo». Pon 0 para quitarlo.' },
    { fieldname: 'rq', fieldtype: 'Float', label: 'Cantidad a pedir para reponer', default: r ? N(r.warehouse_reorder_qty) : 0 }]);
  if (!v) return;
  try {
    if (r) await call('frappe.client.set_value', { doctype: 'Item Reorder', name: r.name, fieldname: { warehouse_reorder_level: N(v.min), warehouse_reorder_qty: N(v.rq) } });
    else if (N(v.min) > 0) await call('frappe.client.insert', { doc: { doctype: 'Item Reorder', parenttype: 'Item', parentfield: 'reorder_levels', parent: code, warehouse: wh, warehouse_reorder_level: N(v.min), warehouse_reorder_qty: N(v.rq), material_request_type: 'Purchase' } });
    await cargarMin(); toast('Mínimo guardado');
  } catch (e) { frappe.msgprint('No se pudo guardar el mínimo: ' + esc((e && e.message) || e)); }
  render();
}

// 4b · bajo mínimo → requerimiento de reposición
function vMinimos() {
  let h = head('Bajo mínimo', 'Artículos con stock por debajo del mínimo de su almacén. «Ya pedido» suma requerimientos y órdenes de compra abiertas. Ajusta cuánto pedir y crea el requerimiento: luego aparece en el Status de Procura.', '<button class="btn" data-a="remin">Actualizar</button>');
  if (!D.min) { cargarMin().then(render); return shell(h + '<div class="empty">Cargando…</div>'); }
  if (!D.min.length) return shell(h + '<div class="empty">Ningún artículo está bajo su mínimo. El mínimo se define en «Stock por almacén», columna Mínimo.</div>');
  minDefaults();
  h += '<div class="tw"><table><thead><tr><th>Artículo</th><th>Almacén</th><th class="n">Stock</th><th class="n">Mínimo</th><th class="n">Ya pedido</th><th class="n">Falta</th><th>Pedir</th></tr></thead><tbody>' + D.min.map((x) => '<tr><td><span class="mono">' + esc(x.code) + '</span><small>' + esc(x.nombre) + '</small></td><td>' + esc(x.wh) + '</td><td class="n" style="color:#c0392b;font-weight:600">' + fmt(x.act, 2) + ' ' + esc(x.und) + '</td><td class="n">' + fmt(x.min, 2) + '</td><td class="n">' + fmt(x.ped, 2) + '</td><td class="n">' + (x.falta > 0 ? '<b>' + fmt(x.falta, 2) + '</b>' : '<small>cubierto</small>') + '</td><td>' + qIn('m|' + x.code + '|' + x.wh) + '</td></tr>').join('') + '</tbody></table></div>';
  return shell(h + '<div class="row"><button class="btn pri" data-a="mr">Crear requerimiento de reposición</button></div>');
}
async function crearMR() {
  const sel = (D.min || []).filter((x) => N(S.q['m|' + x.code + '|' + x.wh]) > 0);
  if (!sel.length) { frappe.msgprint('Escribe cuánto pedir de al menos un artículo.'); return; }
  S.busy = true;
  try {
    const hoy = frappe.datetime.get_today(), fe = frappe.datetime.add_days(hoy, 7);
    const doc = await call('frappe.client.insert', { doc: { doctype: 'Material Request', material_request_type: 'Purchase', company: CIA, transaction_date: hoy, schedule_date: fe, metasil_prioridad: 'Normal', items: sel.map((x) => ({ item_code: x.code, item_name: x.nombre, description: x.nombre, qty: N(S.q['m|' + x.code + '|' + x.wh]), uom: x.und, stock_uom: x.und, conversion_factor: 1, warehouse: x.wh, schedule_date: fe })) } });
    toast('Requerimiento ' + doc.name + ' creado en borrador. Revísalo y valídalo.');
    sel.forEach((x) => delete S.q['m|' + x.code + '|' + x.wh]); D.min = null; S.lastDoc = doc.name;
    if (!S.noSubmit) frappe.set_route('Form', 'Material Request', doc.name);
  } catch (e) { frappe.msgprint('No se pudo crear el requerimiento: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// 4c · kardex
async function elegirArt(soloStock) {
  const v = await dlg('Elegir artículo', [{ fieldname: 'it', fieldtype: 'Link', options: 'Item', label: 'Artículo', reqd: 1, get_query: () => ({ filters: soloStock ? { is_stock_item: 1, disabled: 0 } : { disabled: 0 } }) }], 'Elegir');
  return v && v.it ? v.it : null;
}
function vKardex() {
  let h = head('Kardex', 'Todos los movimientos de un artículo con entradas, salidas, saldo y costo, tomados de los documentos del ERP.', '<button class="btn" data-a="kpick">Elegir artículo</button>');
  h += '<div class="form">' + whSel('kwh', S.kwh || '', true) + '</div>';
  if (!S.art) return shell(h + '<div class="empty">Elige un artículo, o abre su kardex desde «Stock por almacén».</div>');
  const k = S.art + '|' + (S.kwh || ''); const d = D.kx[k];
  if (!d) {
    (async () => {
      const f = [['item_code', '=', S.art], ['is_cancelled', '=', 0]]; if (S.kwh) f.push(['warehouse', '=', S.kwh]);
      const L = await list('Stock Ledger Entry', { filters: f, fields: ['posting_date', 'posting_time', 'voucher_type', 'voucher_no', 'warehouse', 'actual_qty', 'qty_after_transaction', 'valuation_rate', 'stock_value_difference', 'project'], order_by: 'posting_date asc, posting_time asc, creation asc' });
      const se = [...new Set(L.filter((x) => x.voucher_type === 'Stock Entry').map((x) => x.voucher_no))]; const tipos = {};
      if (se.length) (await list('Stock Entry', { filters: [['name', 'in', se]], fields: ['name', 'stock_entry_type'] })).forEach((s) => tipos[s.name] = s.stock_entry_type);
      let run = 0, val = 0; L.forEach((x) => { run += N(x.actual_qty); val += N(x.stock_value_difference); x._saldo = run; x._val = val; });
      D.kx[k] = { L: L, tipos: tipos, it: (await nombres([S.art]))[S.art] || {} }; render();
    })();
    return shell(h + '<div class="empty">Cargando…</div>');
  }
  const it = d.it, L = d.L;
  const ent = L.reduce((t, x) => t + Math.max(0, N(x.actual_qty)), 0), sal = L.reduce((t, x) => t + Math.max(0, -N(x.actual_qty)), 0);
  const saldo = L.length ? L[L.length - 1]._saldo : 0, valor = L.length ? L[L.length - 1]._val : 0;
  h += '<div class="msg b"><span class="mono">' + esc(S.art) + '</span> · <b>' + esc(it.item_name || '') + '</b> · ' + esc(it.stock_uom || '') + (S.kwh ? ' · ' + esc(S.kwh) : ' · todos los almacenes') + '</div>';
  h += kpis([kpi('Entradas', fmt(ent, 2)), kpi('Salidas', fmt(sal, 2)), kpi('Saldo', fmt(saldo, 2)), kpi('Valor del saldo', 'S/ ' + fmt(valor))]);
  if (!L.length) return shell(h + '<div class="empty">Este artículo todavía no tiene movimientos' + (S.kwh ? ' en este almacén' : '') + '.</div>');
  h += '<div class="tw"><table><thead><tr><th>Fecha</th><th>Movimiento</th>' + (S.kwh ? '' : '<th>Almacén</th>') + '<th>OT</th><th class="n">Entrada</th><th class="n">Salida</th><th class="n">Saldo</th><th class="n">Costo unit.</th><th class="n">Valor mov.</th><th class="n">Valor saldo</th></tr></thead><tbody>' + L.map((x) => {
    const q = N(x.actual_qty); const tipo = x.voucher_type === 'Stock Entry' ? (SET[d.tipos[x.voucher_no]] || d.tipos[x.voucher_no] || 'Movimiento') : (VT[x.voucher_type] || x.voucher_type);
    return '<tr><td>' + fdate(x.posting_date) + '<small>' + esc(String(x.posting_time || '').slice(0, 5)) + '</small></td><td>' + esc(tipo) + '<small>' + flink(x.voucher_type, x.voucher_no) + '</small></td>' + (S.kwh ? '' : '<td>' + esc(x.warehouse) + '</td>') + '<td>' + esc(x.project ? otNom(x.project) : '') + '</td><td class="n">' + (q > 0 ? fmt(q, 2) : '') + '</td><td class="n">' + (q < 0 ? fmt(-q, 2) : '') + '</td><td class="n"><b>' + fmt(S.kwh ? x.qty_after_transaction : x._saldo, 2) + '</b></td><td class="n">' + fmt(x.valuation_rate) + '</td><td class="n">' + fmt(x.stock_value_difference) + '</td><td class="n">' + fmt(x._val) + '</td></tr>';
  }).join('') + '</tbody></table></div>';
  return shell(h);
}

// 4d · inventario físico (conteo y stock inicial)
function vConteo() {
  let h = head('Inventario físico', 'Registra lo que contaste en un almacén. El ERP ajusta el stock a lo contado y deja el ajuste valorizado. También sirve para cargar el stock inicial de un almacén.', '<button class="btn" data-a="cadd">Agregar artículo</button>');
  h += '<div class="form">' + whSel('cwh', S.cwh) + '<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-cap' + (S.cap ? ' checked' : '') + '> Es stock inicial (apertura)</label><label>Buscar<input data-qs placeholder="Código o nombre…" value="' + esc(S.qs || '') + '"></label></div>';
  const d = D.cnt[S.cwh];
  if (!d) {
    (async () => {
      const b = await list('Bin', { filters: [['warehouse', '=', S.cwh], ['actual_qty', '!=', 0]], fields: ['item_code', 'actual_qty', 'valuation_rate', 'stock_uom'], order_by: 'item_code asc' });
      const nm = await nombres(b.map((x) => x.item_code));
      D.cnt[S.cwh] = b.map((x) => ({ code: x.item_code, nombre: (nm[x.item_code] || {}).item_name || '', und: x.stock_uom || '', sys: N(x.actual_qty), vr: N(x.valuation_rate) })); render();
    })();
    return shell(h + '<div class="empty">Cargando…</div>');
  }
  h += '<div class="msg b">' + (S.cap ? 'Stock inicial: se registra como apertura contra la cuenta «Apertura temporal». Escribe la cantidad y el costo unitario de cada artículo.' : 'Escribe solo lo que contaste. Los artículos que dejes en blanco no se tocan. Si un artículo no tiene costo, escribe su costo unitario.') + '</div>';
  if (!d.length) return shell(h + '<div class="empty">Este almacén no tiene stock registrado. Usa «Agregar artículo» para contar o cargar artículos.</div>');
  h += '<div class="tw"><table><thead><tr><th>Artículo</th><th>Und</th><th class="n">En sistema</th><th>Contado</th><th class="n">Diferencia</th><th>Costo unit.</th></tr></thead><tbody>' + d.map((x) => {
    const c = S.q['c|' + x.code]; const dif = c === undefined || c === '' ? '' : fmt(N(c) - x.sys, 2);
    return '<tr data-sys="' + x.sys + '" data-txt="' + esc(nrm(x.code + ' ' + x.nombre)) + '"><td><span class="mono">' + esc(x.code) + '</span><small>' + esc(x.nombre) + '</small></td><td>' + esc(x.und) + '</td><td class="n">' + fmt(x.sys, 2) + '</td><td>' + qIn('c|' + x.code) + '</td><td class="n" data-dif>' + dif + '</td><td><input type="number" min="0" step="any" style="width:100px;min-height:32px" data-qk="v|' + esc(x.code) + '" placeholder="' + (x.vr ? fmt(x.vr) : 'costo') + '" value="' + esc(S.q['v|' + x.code] || '') + '"></td></tr>';
  }).join('') + '</tbody></table></div>';
  return shell(h + '<div class="row"><button class="btn pri" data-a="conteo">' + (S.cap ? 'Registrar stock inicial' : 'Registrar inventario') + '</button></div>');
}
async function agregarConteo() {
  const code = await elegirArt(true); if (!code) return;
  const d = D.cnt[S.cwh] || (D.cnt[S.cwh] = []);
  if (!d.find((x) => x.code === code)) { const it = (await nombres([code]))[code] || {}; d.unshift({ code: code, nombre: it.item_name || '', und: it.stock_uom || '', sys: 0, vr: N(it.valuation_rate) || N(it.metasil_precio_ref) }); }
  render();
}
async function registrarConteo() {
  const d = D.cnt[S.cwh] || [];
  const sel = d.filter((x) => S.q['c|' + x.code] !== undefined && S.q['c|' + x.code] !== '' && (S.cap || Math.abs(N(S.q['c|' + x.code]) - x.sys) > 1e-9 || N(S.q['v|' + x.code]) > 0));
  if (!sel.length) { frappe.msgprint('No hay diferencias que registrar. Escribe la cantidad contada de al menos un artículo.'); return; }
  const sinCosto = sel.filter((x) => !(N(S.q['v|' + x.code]) || x.vr) && N(S.q['c|' + x.code]) > 0);
  if (sinCosto.length && !(await new Promise((res) => frappe.confirm(sinCosto.length + ' artículo(s) no tienen costo unitario (' + esc(sinCosto.slice(0, 5).map((x) => x.code).join(', ')) + (sinCosto.length > 5 ? '…' : '') + '). Se registrarán con costo cero. ¿Continuar?', () => res(true), () => res(false))))) return;
  S.busy = true;
  try {
    let acc = 'Ajuste de existencias - M';
    const primero = !S.cap && !(await call('frappe.client.get_count', { doctype: 'Stock Ledger Entry' }));
    if (S.cap || primero) { const t = await list('Account', { filters: [['company', '=', CIA], ['account_type', '=', 'Temporary'], ['is_group', '=', 0]], fields: ['name'] }); if (!t.length) throw new Error('La empresa no tiene cuenta de apertura temporal.'); acc = t[0].name; }
    else { const co = await call('frappe.client.get_value', { doctype: 'Company', filters: { name: CIA }, fieldname: ['stock_adjustment_account'] }); if (co && co.stock_adjustment_account) acc = co.stock_adjustment_account; }
    const doc = await call('frappe.client.insert', { doc: { doctype: 'Stock Reconciliation', company: CIA, purpose: S.cap ? 'Opening Stock' : 'Stock Reconciliation', expense_account: acc, posting_date: frappe.datetime.get_today(), items: sel.map((x) => { const rate = N(S.q['v|' + x.code]) || x.vr; return Object.assign({ item_code: x.code, warehouse: S.cwh, qty: N(S.q['c|' + x.code]) }, rate ? { valuation_rate: rate } : { allow_zero_valuation_rate: 1 }); }) } });
    if (S.noSubmit) { toast('Borrador ' + doc.name + ' creado'); S.lastDoc = doc.name; }
    else { await call('frappe.client.submit', { doc: doc }); toast((S.cap ? 'Stock inicial ' : 'Inventario ') + doc.name + ' registrado en ' + S.cwh); }
    sel.forEach((x) => { delete S.q['c|' + x.code]; delete S.q['v|' + x.code]; }); delete D.cnt[S.cwh]; delete D.stock[S.cwh]; D.kx = {}; D.min = null;
  } catch (e) { frappe.msgprint('No se pudo registrar: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}
function aplicarFiltro() { const i = host.querySelector('[data-qs]'); if (!i) return; const q = nrm(i.value); host.querySelectorAll('tr[data-txt]').forEach((r) => { r.style.display = !q || r.dataset.txt.indexOf(q) >= 0 ? '' : 'none'; }); }

function render() {
  if (!S.loaded) { host.innerHTML = shell('<div class="empty">Cargando almacén…</div>'); return; }
  host.innerHTML = { recibir: vRecibir, transferir: vTransferir, salida: () => vSalida(false), devolucion: () => vSalida(true), stock: vStock, minimos: vMinimos, kardex: vKardex, conteo: vConteo }[S.view]();
  aplicarFiltro();
}
async function recargar() { S.busy = true; try { await cargar(); } catch (e) { frappe.msgprint('No se pudo cargar: ' + esc((e && e.message) || e)); } S.busy = false; render(); }
host.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-v],[data-po],[data-a],[data-k],[data-ub],[data-mn]'); if (!t || S.busy) return;
  if (t.dataset.v) { S.view = t.dataset.v; S.q = {}; render(); return; }
  if (t.dataset.po) { S.po = t.dataset.po; S.q = {}; render(); return; }
  if (t.dataset.k) { S.art = t.dataset.k; S.kwh = S.wh; S.view = 'kardex'; render(); return; }
  if (t.dataset.ub) { editUbic(t.dataset.ub); return; }
  if (t.dataset.mn) { editMin(t.dataset.mn, S.wh); return; }
  const a = t.dataset.a;
  if (a === 'recargar') { D.items = {}; S.loaded = false; render(); recargar(); }
  else if (a === 'todo') { (D.items[S.po].items || []).forEach((x) => { const pe = N(x.qty) - N(x.received_qty); if (pe > 0) S.q['r|' + x.name] = pe; }); render(); }
  else if (a === 'restock') { delete D.stock[S.wh]; D.reo = null; render(); }
  else if (a === 'remin') { D.min = null; render(); }
  else if (a === 'mr') crearMR();
  else if (a === 'kpick') { elegirArt(false).then((c) => { if (c) { S.art = c; render(); } }); }
  else if (a === 'cadd') agregarConteo();
  else if (a === 'conteo') registrarConteo();
  else if (a === 'recibir') recibir();
  else if (a === 'transferir') transferir();
  else if (a === 'salida') salida(false);
  else if (a === 'devolver') salida(true);
});
host.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.qk) { S.q[t.dataset.qk] = t.value; if (t.dataset.qk.indexOf('c|') === 0) { const tr = t.closest('tr'); const c = tr && tr.querySelector('[data-dif]'); if (c) c.textContent = t.value === '' ? '' : fmt(N(t.value) - N(tr.dataset.sys), 2); } }
  if (t.hasAttribute('data-qs')) { S.qs = t.value; aplicarFiltro(); }
});
host.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.hasAttribute('data-ot')) { S.ot = t.value; S.pot = null; S.q = {}; render(); }
  else if (t.hasAttribute('data-src')) { S.src = t.value; S.q = {}; render(); }
  else if (t.hasAttribute('data-pot')) { S.pot = t.value; S.q = {}; render(); }
  else if (t.hasAttribute('data-wh')) { S.wh = t.value; render(); }
  else if (t.hasAttribute('data-kwh')) { S.kwh = t.value; render(); }
  else if (t.hasAttribute('data-cwh')) { S.cwh = t.value; render(); }
  else if (t.hasAttribute('data-cap')) { S.cap = t.checked; render(); }
});
render();
recargar();
})();
