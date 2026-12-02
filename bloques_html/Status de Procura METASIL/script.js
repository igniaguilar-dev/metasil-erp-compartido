// ===== METASIL ERP · Status de Procura (Logística / Compras / Proyectos) =====
// En vivo: requerimiento → cotización → OC/OS → almacén → despachado a obra → entregado a partida.
(function () {
const R = root_element;
const host = R.querySelector('#sp-app');
if (!host) return;
if (!document.getElementById('sp-global')) {
  const st = document.createElement('style'); st.id = 'sp-global';
  st.textContent = 'body.sp-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('sp-wide', /\/logistica/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('sp-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0].slice(2); };
const call = (m, a) => frappe.xcall(m, a);
const list = (dt, o) => call('frappe.client.get_list', Object.assign({ doctype: dt, limit_page_length: 0 }, o || {}));
const hoy = () => frappe.datetime.get_today();
const dias = (a, b) => Math.round((new Date(String(b).slice(0, 10)) - new Date(String(a).slice(0, 10))) / 86400000);
const EPS = 1e-6;
const BT = String.fromCharCode(96);
const CH = (t, f) => BT + 'tab' + t + BT + '.' + f;

const EST = [
  ['PENDIENTE', 'Pendiente', 'gy', 'Requerimiento aprobado, todavía sin cotización ni OC.'],
  ['COTIZACION', 'En cotización', 'am', 'Hay pedido de cotización, cotización de proveedor u OC en borrador.'],
  ['OC', 'OC/OS', 'bl', 'Orden de compra o de servicio emitida; falta que llegue.'],
  ['ALMACEN', 'En almacén', 'bl', 'Llegó al almacén (recibo de compra).'],
  ['DESPACHADO', 'Despachado a obra', 'ok', 'Enviado del almacén al almacén de la obra.'],
  ['ENTREGADO', 'Entregado', 'ok', 'Entregado a la partida en obra (o servicio recibido).'],
  ['ANULADO', 'Anulado', 'rd', 'Requerimiento anulado o detenido.']
];
const ESTN = {}; EST.forEach((e, i) => { ESTN[e[0]] = { i: i, t: e[1], c: e[2], h: e[3] }; });
const PRIO = { Emergencia: 0, Urgente: 1, Normal: 2 };

const S = { view: 'resumen', ot: null, q: '', fPrio: '', fComp: '', fOt: '', fEst: '', sel: {}, loaded: false, busy: false, t: null, err: '' };
try { const u = new URLSearchParams(location.search); if (u.get('ot')) { S.ot = u.get('ot'); S.view = 'ot'; } } catch (e) { /* sin parámetros */ }
const D = { lines: [], ots: {}, at: null };

async function cargar() {
  const mr = await list('Material Request', {
    filters: [['docstatus', 'in', [1, 2]], ['material_request_type', '=', 'Purchase']],
    fields: ['name', 'transaction_date', 'docstatus', 'status', 'metasil_ot', 'metasil_para_stock', 'metasil_prioridad', 'metasil_critico', 'metasil_comprador', 'owner',
      CH('Material Request Item', 'name') + ' as mri', CH('Material Request Item', 'item_code'), CH('Material Request Item', 'item_name'), CH('Material Request Item', 'stock_qty'),
      CH('Material Request Item', 'qty'), CH('Material Request Item', 'uom'), CH('Material Request Item', 'stock_uom'), CH('Material Request Item', 'schedule_date'),
      CH('Material Request Item', 'ordered_qty'), CH('Material Request Item', 'received_qty'), CH('Material Request Item', 'project'), CH('Material Request Item', 'partida_ot'), CH('Material Request Item', 'idx') + ' as ix'],
    order_by: 'transaction_date asc'
  });
  const ids = mr.map((r) => r.mri).filter(Boolean);
  const cot = new Set(); const poBy = {};
  if (ids.length) {
    const ch = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
    D.cotBy = {};
    for (const part of ch(ids, 400)) {
      const [rfq, sq, po] = await Promise.all([
        list('Request for Quotation', { filters: [['docstatus', '<', 2], ['Request for Quotation Item', 'material_request_item', 'in', part]], fields: ['name', 'owner', CH('Request for Quotation Item', 'material_request_item') + ' as mri'] }).catch(() => []),
        list('Supplier Quotation', { filters: [['docstatus', '<', 2], ['Supplier Quotation Item', 'material_request_item', 'in', part]], fields: ['name', 'supplier', 'owner', CH('Supplier Quotation Item', 'material_request_item') + ' as mri'] }).catch(() => []),
        list('Purchase Order', { filters: [['docstatus', '<', 2], ['Purchase Order Item', 'material_request_item', 'in', part]], fields: ['name', 'supplier', 'supplier_name', 'transaction_date', 'docstatus', 'status', 'metasil_responsable', 'owner', CH('Purchase Order Item', 'material_request_item') + ' as mri', CH('Purchase Order Item', 'schedule_date') + ' as llega', CH('Purchase Order Item', 'stock_qty') + ' as q', CH('Purchase Order Item', 'received_qty') + ' as rq'] }).catch(() => [])
      ]);
      rfq.concat(sq).forEach((x) => { cot.add(x.mri); if (!D.cotBy[x.mri]) D.cotBy[x.mri] = x.owner; });
      po.forEach((x) => { (poBy[x.mri] = poBy[x.mri] || []).push(x); });
    }
  }
  const ots = [...new Set(mr.map((r) => r.metasil_ot || r.project).filter(Boolean))];
  const se = ots.length ? await list('Stock Entry', { filters: [['docstatus', '=', 1], ['project', 'in', ots], ['stock_entry_type', 'in', ['Material Transfer', 'Material Issue', 'Material Receipt']]], fields: ['name', 'posting_date', 'stock_entry_type', 'project', CH('Stock Entry Detail', 'item_code'), CH('Stock Entry Detail', 'transfer_qty') + ' as q'] }).catch(() => []) : [];
  const codes = [...new Set(mr.map((r) => r.item_code).filter(Boolean))];
  const stockItem = {};
  for (let i = 0; i < codes.length; i += 400) (await list('Item', { filters: [['name', 'in', codes.slice(i, i + 400)]], fields: ['name', 'is_stock_item'] })).forEach((x) => { stockItem[x.name] = !!x.is_stock_item; });
  const pj = ots.length ? await list('Project', { filters: [['name', 'in', ots]], fields: ['name', 'project_name', 'customer'] }) : [];
  D.ots = {}; pj.forEach((p) => { D.ots[p.name] = p; });
  const pool = {};
  se.forEach((x) => { const k = x.project + '|' + x.item_code; const p = pool[k] = pool[k] || { t: 0, i: 0 }; if (x.stock_entry_type === 'Material Transfer') p.t += N(x.q); else if (x.stock_entry_type === 'Material Issue') p.i += N(x.q); else p.i -= N(x.q); });
  Object.values(pool).forEach((p) => { p.i = Math.max(0, p.i); p.d = Math.max(p.t, p.i); });
  const t0 = hoy();
  D.lines = mr.filter((r) => r.mri).map((r) => {
    const q = N(r.stock_qty) || N(r.qty);
    const ot = r.metasil_ot || r.project || '';
    return { mr: r.name, mri: r.mri, fecha: r.transaction_date, ot: ot, stock: !!r.metasil_para_stock || !ot, prio: r.metasil_prioridad || 'Normal', crit: !!r.metasil_critico, comp: ((poBy[r.mri] || []).map((p) => p.metasil_responsable || p.owner)[0]) || D.cotBy[r.mri] || '', solicita: r.owner,
      code: r.item_code, nom: r.item_name, und: r.stock_uom || r.uom, q: q, ord: N(r.ordered_qty), rec: N(r.received_qty), req: r.schedule_date, partida: r.partida_ot || '', pos: poBy[r.mri] || [], cot: cot.has(r.mri), servicio: stockItem[r.item_code] === false, anul: r.docstatus === 2 || r.status === 'Stopped' || r.status === 'Cancelled' };
  });
  D.lines.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach((l) => {
    l.desp = 0; l.entr = 0;
    if (l.anul || !l.ot) return;
    const p = pool[l.ot + '|' + l.code]; if (!p) return;
    const e = Math.min(p.i, l.q); p.i -= e; l.entr = e;
    const d = Math.min(p.d, l.q); p.d -= d; l.desp = d;
  });
  D.lines.forEach((l) => {
    const q = l.q - EPS;
    let e;
    if (l.anul) e = 'ANULADO';
    else if (l.servicio && l.rec >= q) e = 'ENTREGADO';
    else if (l.entr >= q) e = 'ENTREGADO';
    else if (l.desp >= q) e = 'DESPACHADO';
    else if (l.rec >= q) e = 'ALMACEN';
    else if (l.ord >= q) e = 'OC';
    else if (l.cot || l.pos.some((p) => p.docstatus === 0)) e = 'COTIZACION';
    else e = 'PENDIENTE';
    l.est = e;
    l.falta = l.anul ? 0 : Math.max(0, l.q - l.ord);
    const abierto = ['PENDIENTE', 'COTIZACION', 'OC'].indexOf(e) >= 0;
    l.atraso = (abierto && l.req) ? dias(l.req, t0) : null;
    l.sem = !abierto ? '' : (l.atraso == null ? '' : (l.atraso > 0 ? 'rd' : (l.atraso >= -3 ? 'am' : 'ok')));
    l.edad = dias(l.fecha, t0);
    const po = l.pos.filter((p) => p.docstatus === 1);
    l.oc = po.map((p) => p.name).join(', ');
    l.prov = [...new Set(po.map((p) => p.supplier_name || p.supplier))].join(', ');
    l.llega = po.map((p) => p.llega).filter(Boolean).sort()[0] || '';
  });
  const us = [...new Set(D.lines.map((l) => l.comp).filter(Boolean))]; D.nom = D.nom || {};
  const faltan = us.filter((u) => !D.nom[u]);
  if (faltan.length) (await list('User', { filters: [['name', 'in', faltan]], fields: ['name', 'full_name'] }).catch(() => [])).forEach((u) => { D.nom[u.name] = u.full_name || u.name; });
  D.at = new Date();
  S.loaded = true;
}

function agrupar(lines) {
  const g = { total: 0, PENDIENTE: 0, COTIZACION: 0, OC: 0, ALMACEN: 0, DESPACHADO: 0, ENTREGADO: 0, ANULADO: 0, emer: 0, crit: 0, atr: 0, falta: 0 };
  lines.forEach((l) => { g.total++; g[l.est]++; if (l.est !== 'ANULADO') { if (l.prio === 'Emergencia') g.emer++; if (l.crit) g.crit++; if (l.sem === 'rd') g.atr++; if (l.falta > EPS) g.falta++; } });
  const act = g.total - g.ANULADO;
  g.aten = act ? Math.round((g.OC + g.ALMACEN + g.DESPACHADO + g.ENTREGADO) / act * 100) : 0;
  return g;
}
const otNom = (ot) => !ot ? 'Stock (sin OT)' : ((D.ots[ot] && D.ots[ot].project_name) || ot);
const st = (e) => '<span class="st ' + ESTN[e].c + '" title="' + esc(ESTN[e].h) + '">' + esc(ESTN[e].t) + '</span>';
const semTxt = (l) => l.atraso == null || !l.sem ? '' : (l.atraso > 0 ? '<span class="st rd">' + l.atraso + ' d atrasado</span>' : (l.atraso === 0 ? '<span class="st am">vence hoy</span>' : '<span class="st ' + l.sem + '">faltan ' + (-l.atraso) + ' d</span>'));
const prioTxt = (l) => (l.prio === 'Emergencia' ? '<span class="st rd">⚡ Emergencia</span>' : l.prio === 'Urgente' ? '<span class="st am">Urgente</span>' : '') + (l.crit ? ' <span class="st rd">Crítico</span>' : '');
const ordenUrg = (a, b) => (PRIO[a.prio] - PRIO[b.prio]) || ((b.crit ? 1 : 0) - (a.crit ? 1 : 0)) || String(a.req || '9').localeCompare(String(b.req || '9')) || String(a.fecha).localeCompare(String(b.fecha));

function head(t, sub, btns) {
  const at = D.at ? D.at.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  return '<div class="head"><div class="t"><div class="crumb">Logística › ' + esc(t) + '</div><h1>' + esc(t) + '</h1><div class="sub">' + sub + '</div></div><div class="row">' + (btns || '') + '<span class="sub" aria-live="polite">En vivo · actualizado ' + at + '</span><button class="btn" data-a="recargar">Actualizar</button></div></div>';
}
function shell(inner) {
  const g = agrupar(D.lines);
  const nav = [['resumen', 'Resumen por proyecto'], ['falta', 'Falta comprar' + (g.falta ? ' <span class="badge">' + g.falta + '</span>' : '')], ['todos', 'Todos los ítems']];
  return '<div class="app"><nav class="nav" aria-label="Status de procura"><div class="brand"><div class="logo">M</div><div><b>METASIL</b><small>Status de procura</small></div></div>' +
    nav.map((n) => '<button data-v="' + n[0] + '"' + (S.view === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</button>').join('') +
    (S.ot ? '<span class="navh">Proyecto abierto</span><button data-v="ot"' + (S.view === 'ot' ? ' aria-current="page"' : '') + '>' + esc(otNom(S.ot === '__stock' ? '' : S.ot)) + '</button>' : '') +
    '<span class="navh">Ir a</span><a class="soft" href="/desk/material-request">Requerimientos</a><a class="soft" href="/desk/purchase-order">Órdenes de compra</a><a class="soft" href="/desk/metasil/almacen">Almacén</a>' +
    '</nav><main class="main">' + (S.err ? '<div class="msg r">' + esc(S.err) + '</div>' : '') + inner + '</main></div>';
}
function kpis(g) {
  const k = (t, v, s, cls) => '<div class="kpi' + (cls ? ' ' + cls : '') + '"><span>' + t + '</span><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
  return '<div class="kpis">' + k('Total de requerimientos', g.total, 'ítems pedidos') + k('Pendientes', g.PENDIENTE + g.COTIZACION, g.COTIZACION + ' en cotización') + k('OC/OS', g.OC, 'falta que llegue') + k('En almacén', g.ALMACEN, 'por despachar') +
    k('Despachado / entregado', g.DESPACHADO + g.ENTREGADO, g.ENTREGADO + ' entregados a partida') + k('⚡ Emergencias', g.emer, g.crit + ' críticos', g.emer ? 'hi' : '') + k('Atrasados', g.atr, 'pasó la fecha requerida y no llegó') +
    k('🎯 Atención global', g.aten + ' %', '(OC + almacén + obra) ÷ (total − anulados)', 'hi') + '</div>';
}

function vResumen() {
  const g = agrupar(D.lines);
  let h = head('Resumen por proyecto', 'Lo pedido por cada OT y en qué etapa está. Clic en un proyecto para ver sus ítems.', '');
  h += kpis(g);
  const by = {}; D.lines.forEach((l) => { const k = l.ot || ''; (by[k] = by[k] || []).push(l); });
  const keys = Object.keys(by).sort((a, b) => otNom(a).localeCompare(otNom(b)));
  if (!keys.length) return h + '<div class="empty">Todavía no hay requerimientos de compra validados. Cuando Proyectos o Almacén validen uno, aparece aquí al instante.</div>';
  h += '<div class="tw"><table><thead><tr><th>Proyecto (OT)</th><th class="n">Total</th><th class="n">Pendiente</th><th class="n">Cotización</th><th class="n">OC/OS</th><th class="n">Almacén</th><th class="n">Despachado</th><th class="n">Entregado</th><th class="n">Anulado</th><th class="n">⚡ Emerg.</th><th class="n">Atrasados</th><th>Atención</th></tr></thead><tbody>';
  keys.forEach((k) => {
    const x = agrupar(by[k]);
    h += '<tr class="pick" data-ot="' + esc(k || '__stock') + '"><td><a data-ot="' + esc(k || '__stock') + '">' + esc(otNom(k)) + '</a><small>' + esc(k && D.ots[k] && D.ots[k].customer || '') + '</small></td>' +
      ['total', 'PENDIENTE', 'COTIZACION', 'OC', 'ALMACEN', 'DESPACHADO', 'ENTREGADO', 'ANULADO'].map((c) => '<td class="n">' + (x[c] || '·') + '</td>').join('') +
      '<td class="n' + (x.emer ? ' trd' : '') + '">' + (x.emer || '·') + '</td><td class="n' + (x.atr ? ' trd' : '') + '">' + (x.atr || '·') + '</td>' +
      '<td class="pb"><b>' + x.aten + ' %</b><div class="bar"><i class="' + (x.aten >= 80 ? 'ok' : x.aten >= 50 ? 'am' : 'rd') + '" style="width:' + x.aten + '%"></i></div></td></tr>';
  });
  h += '</tbody><tfoot><tr><td>Todos</td>' + ['total', 'PENDIENTE', 'COTIZACION', 'OC', 'ALMACEN', 'DESPACHADO', 'ENTREGADO', 'ANULADO', 'emer', 'atr'].map((c) => '<td class="n">' + g[c] + '</td>').join('') + '<td><b>' + g.aten + ' %</b></td></tr></tfoot></table></div>';
  return h;
}
function filtros(lines, conEstado, conOt) {
  const otsF = [...new Set(lines.map((l) => l.ot || ''))];
  const comps = [...new Set(lines.map((l) => l.comp).filter(Boolean))];
  return '<div class="toolbar"><div class="row">' +
    '<input class="inp" data-f="q" placeholder="Buscar código, artículo, requerimiento u OC" value="' + esc(S.q) + '" aria-label="Buscar">' +
    (conOt ? '<select data-f="fOt" aria-label="Proyecto" style="max-width:240px"><option value="">Todos los proyectos</option>' + otsF.map((o) => '<option value="' + esc(o || '__stock') + '"' + (S.fOt === (o || '__stock') ? ' selected' : '') + '>' + esc(otNom(o)) + '</option>').join('') + '</select>' : '') +
    '<select data-f="fPrio" aria-label="Prioridad" style="max-width:170px"><option value="">Toda prioridad</option>' + ['Emergencia', 'Urgente', 'Normal'].map((p) => '<option' + (S.fPrio === p ? ' selected' : '') + '>' + p + '</option>').join('') + '<option value="crit"' + (S.fPrio === 'crit' ? ' selected' : '') + '>Solo críticos</option></select>' +
    '<select data-f="fComp" aria-label="Comprador" style="max-width:220px"><option value="">Todo comprador</option><option value="__sin"' + (S.fComp === '__sin' ? ' selected' : '') + '>Sin comprador</option>' + comps.map((c) => '<option value="' + esc(c) + '"' + (S.fComp === c ? ' selected' : '') + '>' + esc((D.nom && D.nom[c]) || c) + '</option>').join('') + '</select>' +
    (conEstado ? '<select data-f="fEst" aria-label="Estado" style="max-width:190px"><option value="">Todo estado</option>' + EST.map((e) => '<option value="' + e[0] + '"' + (S.fEst === e[0] ? ' selected' : '') + '>' + e[1] + '</option>').join('') + '</select>' : '') +
    '</div></div>';
}
function aplicar(lines, sinOt) {
  const q = S.q.toLowerCase();
  return lines.filter((l) => (!q || (l.code + ' ' + l.nom + ' ' + l.mr + ' ' + l.oc + ' ' + l.prov).toLowerCase().indexOf(q) >= 0) &&
    (sinOt || !S.fOt || (l.ot || '__stock') === S.fOt) && (!S.fPrio || (S.fPrio === 'crit' ? l.crit : l.prio === S.fPrio)) &&
    (!S.fComp || (S.fComp === '__sin' ? !l.comp : l.comp === S.fComp)) && (!S.fEst || l.est === S.fEst));
}
function tabla(lines, conSel) {
  if (!lines.length) return '<div class="empty">No hay ítems con estos filtros.</div>';
  let h = '<div class="tw"><table><thead><tr>' + (conSel ? '<th><input type="checkbox" data-selall aria-label="Marcar todos"></th>' : '') + '<th>Requerimiento</th><th>Proyecto · partida</th><th>Artículo</th><th class="n">Pedido</th><th class="n">Falta comprar</th><th>Estado</th><th>Requerido</th><th>Prioridad</th><th>OC · proveedor</th><th>Comprador</th></tr></thead><tbody>';
  h += lines.map((l) => '<tr' + (S.sel[l.mri] ? ' class="sel"' : '') + '>' + (conSel ? '<td><input type="checkbox" data-sel="' + esc(l.mri) + '"' + (S.sel[l.mri] ? ' checked' : '') + ' aria-label="Marcar ' + esc(l.code) + '"></td>' : '') +
    '<td><a href="/desk/material-request/' + encodeURIComponent(l.mr) + '" target="_blank" rel="noopener" class="lk">' + esc(l.mr) + '</a><small>' + fdate(l.fecha) + ' · hace ' + l.edad + ' d</small></td>' +
    '<td>' + esc(otNom(l.ot)) + (l.partida ? '<small>' + esc(l.partida) + '</small>' : '') + '</td>' +
    '<td><b class="mono">' + esc(l.code) + '</b><small>' + esc(l.nom || '') + '</small></td>' +
    '<td class="n">' + fmt(l.q, 2) + ' <small>' + esc(l.und || '') + '</small></td>' +
    '<td class="n' + (l.falta > EPS ? ' tam' : '') + '">' + (l.falta > EPS ? fmt(l.falta, 2) : '—') + '</td>' +
    '<td>' + st(l.est) + (l.est !== 'ANULADO' && l.ord > EPS && l.ord < l.q - EPS ? '<small>OC parcial ' + fmt(l.ord, 2) + '</small>' : '') + (l.rec > EPS && l.rec < l.q - EPS ? '<small>llegó ' + fmt(l.rec, 2) + '</small>' : '') + '</td>' +
    '<td>' + fdate(l.req) + '<div>' + semTxt(l) + '</div></td>' +
    '<td>' + (prioTxt(l) || '<span class="sub">Normal</span>') + '</td>' +
    '<td>' + (l.oc ? l.oc.split(', ').map((o) => '<a href="/desk/purchase-order/' + encodeURIComponent(o) + '" target="_blank" rel="noopener" class="lk">' + esc(o) + '</a>').join(', ') + '<small>' + esc(l.prov) + (l.llega ? ' · llega ' + fdate(l.llega) : '') + '</small>' : '—') + '</td>' +
    '<td>' + (l.comp ? esc((D.nom && D.nom[l.comp]) || l.comp) : '<span class="sub">—</span>') + '</td></tr>').join('');
  return h + '</tbody></table></div>';
}
function vFalta() {
  const base = D.lines.filter((l) => l.falta > EPS).sort(ordenUrg);
  const ls = aplicar(base);
  let h = head('Falta comprar', 'Ítems con cantidad sin OC, de lo más urgente a lo menos: emergencias, críticos y luego por fecha requerida. Es solo de consulta: la cotización y la OC se hacen en el módulo de Compras.', '');
  const g = agrupar(base);
  h += '<div class="kpis"><div class="kpi hi"><span>Ítems por comprar</span><b>' + base.length + '</b></div><div class="kpi"><span>⚡ Emergencias</span><b' + (g.emer ? ' class="trd"' : '') + '>' + g.emer + '</b></div><div class="kpi"><span>Críticos</span><b>' + g.crit + '</b></div><div class="kpi"><span>Atrasados</span><b' + (g.atr ? ' class="trd"' : '') + '>' + g.atr + '</b><small>pasó la fecha requerida</small></div><div class="kpi"><span>Sin comprador aún</span><b>' + base.filter((l) => !l.comp).length + '</b></div></div>';
  h += filtros(base, false, true) + tabla(ls, false);
  return h;
}
function vTodos() {
  const ls = aplicar(D.lines.slice().sort(ordenUrg));
  return head('Todos los ítems', 'Cada ítem pedido con su etapa actual. Filtra por proyecto, estado, prioridad o comprador.', '') + filtros(D.lines, true, true) + tabla(ls, false);
}
function vOt() {
  const key = S.ot === '__stock' ? '' : S.ot;
  const ls = D.lines.filter((l) => (l.ot || '') === key);
  const g = agrupar(ls);
  let h = head(otNom(key), (key && D.ots[key] && D.ots[key].customer ? esc(D.ots[key].customer) + ' · ' : '') + 'Status de procura del proyecto. Se actualiza solo cada minuto.', '<button class="btn" data-v="resumen">← Resumen</button>');
  h += kpis(g) + filtros(ls, true, false) + tabla(aplicar(ls.slice().sort(ordenUrg), true), false);
  return h;
}

const marcadas = () => D.lines.filter((l) => S.sel[l.mri] && l.falta > EPS);
async function leerMR(ls) { const full = {}; for (const mr of [...new Set(ls.map((l) => l.mr))]) full[mr] = await call('frappe.client.get', { doctype: 'Material Request', name: mr }); return full; }
function pedir(titulo, campos, boton) { return new Promise((res) => { const d = new frappe.ui.Dialog({ title: titulo, fields: campos, primary_action_label: boton, primary_action: (x) => { res(x); d.hide(); } }); d.onhide = () => res(null); d.show(); }); }
async function crearOC() {
  const ls = marcadas(); if (!ls.length) return;
  const v = await pedir('Crear OC con ' + ls.length + ' ítem(s)', [{ fieldname: 'supplier', label: 'Proveedor', fieldtype: 'Link', options: 'Supplier', reqd: 1 }, { fieldname: 'h', fieldtype: 'HTML', options: '<p class="text-muted">Se abre la OC en borrador con la cantidad que falta comprar de cada ítem, su OT y su partida. Completa precios y condiciones, guarda y valida.</p>' }], 'Abrir OC');
  if (!v) return;
  const full = await leerMR(ls);
  await frappe.model.with_doctype('Purchase Order');
  const po = frappe.model.get_new_doc('Purchase Order');
  po.supplier = v.supplier; po.company = full[ls[0].mr].company; po.schedule_date = ls.map((l) => l.req).filter((x) => x && x > hoy()).sort()[0] || hoy();
  if (ls[0].ot && ls.every((l) => l.ot === ls[0].ot)) po.project = ls[0].ot;
  ls.forEach((l) => {
    const it = (full[l.mr].items || []).find((x) => x.name === l.mri) || {};
    const row = frappe.model.add_child(po, 'items');
    const cf = it.conversion_factor || 1;
    Object.assign(row, { item_code: it.item_code, item_name: it.item_name, description: it.description, uom: it.uom, stock_uom: it.stock_uom, conversion_factor: cf, qty: l.falta / cf, stock_qty: l.falta, schedule_date: (it.schedule_date && it.schedule_date > hoy()) ? it.schedule_date : hoy(), warehouse: it.warehouse, project: it.project || l.ot || null,
      material_request: l.mr, material_request_item: l.mri, item_ot: it.item_ot, fase_de_ejecucion: it.fase_de_ejecucion, partida_de_control: it.partida_de_control, partida_ot: it.partida_ot, articulo_ot: it.articulo_ot, metasil_no_previsto: it.metasil_no_previsto, expense_account: it.expense_account, cost_center: it.cost_center });
  });
  S.sel = {};
  frappe.set_route('Form', 'Purchase Order', po.name);
}
async function crearRFQ() {
  const ls = marcadas(); if (!ls.length) return;
  const v = await pedir('Pedir cotización · ' + ls.length + ' ítem(s)', [{ fieldname: 'sup', label: 'Proveedores a invitar', fieldtype: 'Table MultiSelect', options: 'Request for Quotation Supplier', reqd: 1 }], 'Abrir pedido de cotización');
  if (!v) return;
  const full = await leerMR(ls);
  await frappe.model.with_doctype('Request for Quotation');
  const rfq = frappe.model.get_new_doc('Request for Quotation');
  rfq.company = full[ls[0].mr].company; rfq.message_for_supplier = 'Agradeceremos cotizar los siguientes ítems.';
  (v.sup || []).forEach((s) => { const r = frappe.model.add_child(rfq, 'suppliers'); r.supplier = s.supplier; });
  ls.forEach((l) => {
    const it = (full[l.mr].items || []).find((x) => x.name === l.mri) || {};
    const row = frappe.model.add_child(rfq, 'items');
    const cf = it.conversion_factor || 1;
    Object.assign(row, { item_code: it.item_code, item_name: it.item_name, description: it.description, uom: it.uom, stock_uom: it.stock_uom, conversion_factor: cf, qty: l.falta / cf, stock_qty: l.falta, schedule_date: (it.schedule_date && it.schedule_date > hoy()) ? it.schedule_date : hoy(), warehouse: it.warehouse, project_name: it.project || l.ot || null, material_request: l.mr, material_request_item: l.mri });
  });
  S.sel = {};
  frappe.set_route('Form', 'Request for Quotation', rfq.name);
}
async function asignar() {
  const ls = marcadas(); if (!ls.length) return;
  const v = await pedir('Asignar comprador', [{ fieldname: 'u', label: 'Comprador', fieldtype: 'Link', options: 'User', reqd: 1, get_query: () => ({ filters: { enabled: 1, metasil_es_comprador: 1 } }) }, { fieldname: 'h', fieldtype: 'HTML', options: '<p class="text-muted">Se asigna al requerimiento completo de cada ítem marcado.</p>' }], 'Asignar');
  if (!v) return;
  S.busy = true;
  try { for (const mr of [...new Set(ls.map((l) => l.mr))]) await call('frappe.client.set_value', { doctype: 'Material Request', name: mr, fieldname: 'metasil_comprador', value: v.u }); frappe.show_alert({ message: 'Comprador asignado', indicator: 'green' }); S.sel = {}; await cargar(); }
  catch (e) { frappe.msgprint('No se pudo asignar: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

function render() {
  if (!S.loaded) { host.innerHTML = shell('<div class="load">Cargando status de procura…</div>'); return; }
  const f = { resumen: vResumen, falta: vFalta, todos: vTodos, ot: vOt }[S.view] || vResumen;
  const ae = R.activeElement; const fk = ae && ae.dataset && ae.dataset.f; const pos = fk && ae.selectionStart;
  host.innerHTML = shell(f());
  if (fk) { const el = R.querySelector('[data-f="' + fk + '"]'); if (el) { el.focus(); try { if (pos != null && el.setSelectionRange) el.setSelectionRange(pos, pos); } catch (e) { /* no aplica */ } } }
}
async function recargar(silencioso) {
  if (S.busy) return; S.busy = true;
  try { await cargar(); S.err = ''; } catch (e) { console.error(e); S.err = 'No se pudo actualizar: ' + ((e && e.message) || e); }
  S.busy = false;
  if (silencioso) { const ae = R.activeElement; if (ae && ae.tagName === 'INPUT' && ae.dataset.f === 'q') return; }
  render();
}
host.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-v],[data-ot],[data-a]'); if (!t) return;
  if (t.dataset.v) { S.view = t.dataset.v; render(); return; }
  if (t.dataset.ot) { ev.preventDefault(); S.ot = t.dataset.ot; S.view = 'ot'; render(); return; }
  const a = t.dataset.a; if (S.accion) return;
  if (a === 'recargar') { await recargar(false); return; }
  S.accion = true;
  try { /* 2026-11-16: el status es solo de consulta */  }
  catch (e) { console.error(e); frappe.msgprint('No se pudo completar: ' + esc((e && e.message) || e)); }
  S.accion = false;
});
host.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.sel) { S.sel[t.dataset.sel] = t.checked; render(); return; }
  if (t.hasAttribute('data-selall')) { aplicar(D.lines.filter((l) => l.falta > EPS)).forEach((l) => { S.sel[l.mri] = t.checked; }); render(); return; }
  if (t.dataset.f && t.tagName === 'SELECT') { S[t.dataset.f] = t.value; render(); }
});
host.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset.f === 'q') { S.q = t.value; clearTimeout(S.t); S.t = setTimeout(render, 250); } });
clearInterval(window.__spLive);
window.__spLive = setInterval(() => { if (!host.isConnected) { clearInterval(window.__spLive); return; } if (document.visibilityState === 'visible') recargar(true); }, 60000);
render();
recargar(false);
})();
