// ===== METASIL ERP · Módulo Cotizaciones de proveedores (2026-11-16) =====
// Por cotizar → solicitud de cotización a proveedores → registro de respuestas → cuadro comparativo → elección → OC.
// Solo los compradores (usuario con «Es comprador») pueden pedir, registrar y elegir. Los demás solo consultan.
(function () {
const R = root_element;
const host = R.querySelector('#cq-app');
if (!host) return;
if (!document.getElementById('cq-global')) {
  const st = document.createElement('style'); st.id = 'cq-global';
  st.textContent = 'body.cq-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('cq-wide', /\/cotizaciones/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('cq-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0].slice(2) : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const toast = (m, i) => frappe.show_alert({ message: m, indicator: i || 'green' }, 6);
const BT = String.fromCharCode(96); const CH = (t, f) => BT + 'tab' + t + BT + '.' + f;
const hoy = () => frappe.datetime.get_today();
const dias = (a, b) => Math.round((new Date(String(a).slice(0, 10)) - new Date(String(b).slice(0, 10))) / 86400000);
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const flink = (dt, n, t) => '<a class="lk" href="' + esc(frappe.utils.get_form_link(dt, n)) + '" target="_blank">' + esc(t || n) + '</a>';
const EPS = 1e-9, CIA = 'Metasil', MIN_COT = 3;
function dlg(title, fields, label, size) { return new Promise((res) => { const d = new frappe.ui.Dialog({ title: title, fields: fields, size: size || 'small', primary_action_label: label || 'Aceptar', primary_action: (x) => { res(x); d.hide(); } }); d.onhide = () => res(null); d.show(); }); }
const S = { view: 'pend', sel: {}, rfq: null, busy: false, loaded: false, q: '', fOt: '', todas: false, esComp: false, esAprob: false, err: '', win: {} };
const D = { lines: [], byMri: {}, rfqs: [], sqBy: {}, ots: {}, nom: {}, at: null, cmp: {}, opts: [] };
const nom = (u) => D.nom[u] || u || '—';
const otNom = (p) => (p && D.ots[p] && D.ots[p].project_name) || p || 'Stock / sin OT';

// ---------- datos ----------
async function cargar() {
  const me = await call('frappe.client.get_value', { doctype: 'User', filters: { name: frappe.session.user }, fieldname: ['metasil_es_comprador', 'metasil_aprueba_excepciones'] });
  S.esComp = !!(me && me.metasil_es_comprador); S.esAprob = !!(me && me.metasil_aprueba_excepciones);
  const mr = await list('Material Request', { filters: [['docstatus', '=', 1], ['material_request_type', '=', 'Purchase'], ['status', 'not in', ['Stopped', 'Cancelled']]],
    fields: ['name', 'transaction_date', 'metasil_ot', 'metasil_prioridad', 'metasil_critico', 'owner', CH('Material Request Item', 'name') + ' as mri', CH('Material Request Item', 'item_code') + ' as item_code', CH('Material Request Item', 'item_name') + ' as item_name', CH('Material Request Item', 'stock_qty') + ' as stock_qty', CH('Material Request Item', 'ordered_qty') + ' as ordered_qty', CH('Material Request Item', 'uom') + ' as uom', CH('Material Request Item', 'stock_uom') + ' as stock_uom', CH('Material Request Item', 'conversion_factor') + ' as cf', CH('Material Request Item', 'schedule_date') + ' as req', CH('Material Request Item', 'project') + ' as project', CH('Material Request Item', 'warehouse') + ' as warehouse'],
    order_by: 'transaction_date asc' });
  D.byMri = {}; D.lines = mr.filter((r) => r.mri).map((r) => { const l = { mr: r.name, mri: r.mri, fecha: r.transaction_date, ot: r.metasil_ot || r.project || '', prio: r.metasil_prioridad || 'Normal', crit: !!r.metasil_critico, solicita: r.owner, code: r.item_code, nomb: r.item_name, q: N(r.stock_qty), ord: N(r.ordered_qty), uom: r.uom, suom: r.stock_uom, cf: N(r.cf) || 1, req: r.req, wh: r.warehouse, rfqs: [] }; l.falta = Math.max(0, l.q - l.ord); D.byMri[l.mri] = l; return l; });
  const rf = await list('Request for Quotation', { filters: [['docstatus', '<', 2]], fields: ['name', 'docstatus', 'transaction_date', 'metasil_fecha_limite', 'metasil_motivo_eleccion', 'metasil_excepcion_minimo', 'metasil_excepcion_estado', 'owner', 'status', CH('Request for Quotation Item', 'material_request_item') + ' as mri', CH('Request for Quotation Supplier', 'supplier') + ' as sup'], order_by: 'transaction_date desc' });
  const rmap = {};
  rf.forEach((x) => { const r = rmap[x.name] || (rmap[x.name] = { name: x.name, ds: x.docstatus, fecha: x.transaction_date, lim: x.metasil_fecha_limite, motivo: x.metasil_motivo_eleccion, exc: x.metasil_excepcion_minimo, excEst: x.metasil_excepcion_estado, owner: x.owner, mris: new Set(), sups: new Set() }); if (x.mri) r.mris.add(x.mri); if (x.sup) r.sups.add(x.sup); });
  D.rfqs = Object.values(rmap);
  D.rfqs.forEach((r) => { r.mris.forEach((m) => { const l = D.byMri[m]; if (l && l.rfqs.indexOf(r.name) < 0) l.rfqs.push(r.name); }); r.cerrada = r.mris.size > 0 && [...r.mris].every((m) => !D.byMri[m] || D.byMri[m].falta <= EPS); });
  const names = D.rfqs.map((r) => r.name); D.sqBy = {};
  for (const part of chunk(names, 300)) {
    (await list('Supplier Quotation', { filters: [['docstatus', '<', 2], ['Supplier Quotation Item', 'request_for_quotation', 'in', part]], fields: ['name', 'supplier', 'docstatus', 'grand_total', 'net_total', 'currency', 'transaction_date', 'valid_till', 'metasil_plazo_entrega', 'metasil_condicion_pago', CH('Supplier Quotation Item', 'request_for_quotation') + ' as rfq'] }))
      .forEach((x) => { const m = D.sqBy[x.rfq] || (D.sqBy[x.rfq] = {}); if (!m[x.supplier] || m[x.supplier].docstatus < x.docstatus) m[x.supplier] = x; });
  }
  const ots = [...new Set(D.lines.map((l) => l.ot).filter(Boolean))];
  D.ots = {}; if (ots.length) (await list('Project', { filters: [['name', 'in', ots]], fields: ['name', 'project_name'] }).catch(() => [])).forEach((p) => D.ots[p.name] = p);
  const us = [...new Set(D.rfqs.map((r) => r.owner).concat(D.lines.map((l) => l.solicita)))].filter((u) => u && !D.nom[u]);
  if (us.length) (await list('User', { filters: [['name', 'in', us]], fields: ['name', 'full_name'] }).catch(() => [])).forEach((u) => D.nom[u.name] = u.full_name || u.name);
  us.forEach((u) => { if (!D.nom[u]) { const f = frappe.user.full_name(u); if (f && f !== u) D.nom[u] = f; } });
  if (!D.opts.length) { try { await frappe.model.with_doctype('Purchase Order'); const df = frappe.meta.get_docfield('Purchase Order', 'metasil_condicion_pago'); D.opts = String((df && df.options) || '').split('\n'); } catch (e) { D.opts = []; } if (D.opts.length < 2) D.opts = ['', 'Contado', 'Contra entrega', 'Crédito 7 días', 'Crédito 15 días', 'Crédito 30 días', 'Crédito 45 días', 'Crédito 60 días', 'Crédito 90 días', 'Adelanto 50% y saldo contra entrega', 'Adelanto 50% y saldo a 30 días', 'Otro (ver observaciones)']; }
  D.at = new Date(); S.loaded = true;
}

// ---------- marco ----------
const pendientes = () => D.lines.filter((l) => l.falta > EPS && !l.rfqs.length);
const enCurso = () => D.rfqs.filter((r) => !r.cerrada);
function shell(inner) {
  const nP = pendientes().length, nE = enCurso().length, nA = D.rfqs.filter((x) => x.excEst === 'Pendiente de aprobación').length;
  const nav = [['pend', 'Por cotizar' + (nP ? ' <span class="badge">' + nP + '</span>' : '')], ['esp', 'Solicitudes en curso' + (nE ? ' <span class="badge">' + nE + '</span>' : '')], ['cer', 'Cerradas']].concat(S.esAprob || nA ? [['apr', 'Excepciones por aprobar' + (nA ? ' <span class="badge">' + nA + '</span>' : '')]] : []);
  return '<div class="app"><nav class="nav" aria-label="Cotizaciones"><div class="brand"><div class="logo">C</div><div><b>METASIL</b><small>Cotizaciones</small></div></div>' +
    nav.map((n) => '<button data-v="' + n[0] + '"' + (S.view === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</button>').join('') +
    (S.rfq ? '<span class="navh">Cuadro comparativo</span><button data-v="cmp"' + (S.view === 'cmp' ? ' aria-current="page"' : '') + '>' + esc(S.rfq) + '</button>' : '') +
    '<span class="navh">Cómo funciona</span><div style="padding:0 10px;font-size:12px;line-height:1.6;color:#A9B2BC">1. Marca lo que vas a cotizar y pide cotización a varios proveedores.<br>2. Registra lo que responde cada uno.<br>3. Con al menos 3 cotizaciones (o excepción aprobada por la jefatura de Logística), compara, elige al ganador y genera la OC.</div>' +
    '<span class="navh">Ir a</span><a class="soft" href="/desk/metasil/logistica">Status de procura</a><a class="soft" href="/desk/purchase-order">Órdenes de compra</a>' +
    '</nav><main class="main">' + (S.err ? '<div class="msg r">' + esc(S.err) + '</div>' : '') + (S.loaded && !S.esComp ? '<div class="msg a">' + (S.esAprob ? 'Como jefatura de Logística puedes aprobar o rechazar excepciones al mínimo de 3 cotizaciones. Lo demás es solo consulta.' : 'Solo consulta: tu usuario no está marcado como comprador, así que no puedes pedir, registrar ni elegir cotizaciones.') + '</div>' : '') + inner + '</main></div>';
}
function head(t, sub, btns) {
  const at = D.at ? D.at.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : '—';
  return '<div class="head"><div class="t"><div class="crumb">Cotizaciones › ' + esc(t) + '</div><h1>' + esc(t) + '</h1><div class="sub">' + sub + '</div></div><div class="row">' + (btns || '') + '<span class="sub">Actualizado ' + at + '</span><button class="btn" data-a="recargar">Actualizar</button></div></div>';
}
const semaforo = (fecha, txtSin) => { if (!fecha) return '<span class="sub">' + (txtSin || '—') + '</span>'; const d = dias(fecha, hoy()); return d < 0 ? '<b class="trd">' + (-d) + ' d vencido</b>' : d <= 1 ? '<b class="tam">' + (d === 0 ? 'vence hoy' : 'vence mañana') + '</b>' : '<span>faltan ' + d + ' d</span>'; };

// ---------- 1 · por cotizar ----------
function vPend() {
  const base = D.lines.filter((l) => l.falta > EPS && (S.todas || !l.rfqs.length));
  const q = S.q.toLowerCase();
  const ls = base.filter((l) => (!S.fOt || (l.ot || '') === S.fOt) && (!q || (l.code + ' ' + l.nomb + ' ' + l.mr).toLowerCase().indexOf(q) >= 0))
    .sort((a, b) => (b.prio === 'Emergencia') - (a.prio === 'Emergencia') || (b.crit - a.crit) || String(a.req || '9').localeCompare(String(b.req || '9')));
  const nsel = Object.keys(S.sel).filter((k) => S.sel[k] && D.byMri[k]).length;
  let h = head('Por cotizar', 'Ítems de requerimientos aprobados que todavía no tienen solicitud de cotización. Marca los que vas a cotizar juntos y pide cotización a varios proveedores.', S.esComp ? '<button class="btn pri" data-a="pedir"' + (nsel ? '' : ' disabled') + '>Pedir cotización' + (nsel ? ' (' + nsel + ')' : '') + '</button>' : '');
  const ots = [...new Set(base.map((l) => l.ot || ''))];
  h += '<div class="toolbar"><div class="row"><input class="inp" data-f="q" placeholder="Buscar código, artículo o requerimiento" value="' + esc(S.q) + '"><select data-f="fOt"><option value="">Todo proyecto</option>' + ots.map((o) => '<option value="' + esc(o) + '"' + (S.fOt === o ? ' selected' : '') + '>' + esc(otNom(o)) + '</option>').join('') + '</select><label class="sub" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="todas"' + (S.todas ? ' checked' : '') + '> Incluir los que ya tienen solicitud</label></div></div>';
  if (!ls.length) return shell(h + '<div class="empty">No hay ítems por cotizar' + (S.q || S.fOt ? ' con estos filtros' : '') + '.</div>');
  h += '<div class="tw"><table><thead><tr>' + (S.esComp ? '<th><input type="checkbox" data-selall aria-label="Marcar todos"></th>' : '') + '<th>Requerimiento</th><th>OT</th><th>Artículo</th><th class="n">Por comprar</th><th>Requerido para</th><th>Prioridad</th><th>Solicitud</th></tr></thead><tbody>' + ls.map((l) =>
    '<tr>' + (S.esComp ? '<td><input type="checkbox" data-sel="' + esc(l.mri) + '"' + (S.sel[l.mri] ? ' checked' : '') + '></td>' : '') +
    '<td>' + flink('Material Request', l.mr) + '<small>' + fdate(l.fecha) + ' · ' + esc(nom(l.solicita)) + '</small></td><td>' + esc(otNom(l.ot)) + '</td>' +
    '<td><span class="mono">' + esc(l.code) + '</span><small>' + esc(l.nomb) + '</small></td><td class="n">' + fmt(l.falta / l.cf, 2) + ' ' + esc(l.uom) + '</td>' +
    '<td>' + fdate(l.req) + '<small>' + semaforo(l.req) + '</small></td><td>' + (l.prio === 'Emergencia' ? '<b class="trd">⚡ Emergencia</b>' : esc(l.prio)) + (l.crit ? '<small class="trd">Crítico</small>' : '') + '</td>' +
    '<td>' + (l.rfqs.length ? l.rfqs.map((r) => '<button class="btn" style="min-height:26px;padding:0 8px" data-rfq="' + esc(r) + '">' + esc(r) + '</button>').join(' ') : '<span class="sub">—</span>') + '</td></tr>').join('') + '</tbody></table></div>';
  return shell(h);
}
async function pedir() {
  const ls = Object.keys(S.sel).filter((k) => S.sel[k] && D.byMri[k]).map((k) => D.byMri[k]);
  if (!ls.length) return;
  await frappe.model.with_doctype('Request for Quotation');
  const v = await dlg('Pedir cotización · ' + ls.length + ' ítem(s)', [
    { fieldname: 'sup', label: 'Proveedores a invitar', fieldtype: 'Table MultiSelect', options: 'Request for Quotation Supplier', reqd: 1, description: 'Pide a varios para poder comparar.' },
    { fieldname: 'lim', label: 'Fecha límite para responder', fieldtype: 'Date', reqd: 1, default: frappe.datetime.add_days(hoy(), 3) },
    { fieldname: 'msg', label: 'Mensaje para el proveedor', fieldtype: 'Small Text', default: 'Agradeceremos cotizar los siguientes ítems, indicando precio unitario, moneda, plazo de entrega, condición de pago y validez de la oferta. Adjuntar ficha técnica y certificados de calidad cuando corresponda.' }], 'Crear solicitud');
  if (!v) return;
  const sups = [...new Set((v.sup || []).map((s) => s.supplier).filter(Boolean))];
  if (!sups.length) { frappe.msgprint('Elige al menos un proveedor.'); return; }
  if (sups.length < MIN_COT && !(await new Promise((res) => frappe.confirm('Invitaste a ' + sups.length + ' proveedor(es). Para generar la OC se necesitan al menos ' + MIN_COT + ' cotizaciones (salvo excepción justificada). ¿Crear la solicitud igual?', () => res(true), () => res(false))))) return;
  S.busy = true; render();
  try {
    const ots = [...new Set(ls.map((l) => otNom(l.ot)))];
    const doc = await call('frappe.client.insert', { doc: { doctype: 'Request for Quotation', company: CIA, transaction_date: hoy(), metasil_fecha_limite: v.lim, subject: 'Solicitud de cotización · ' + ots.join(', '), message_for_supplier: v.msg || 'Agradeceremos cotizar los siguientes ítems.',
      suppliers: sups.map((s) => ({ supplier: s, send_email: 0 })),
      items: ls.map((l) => ({ item_code: l.code, item_name: l.nomb, description: l.nomb, qty: l.falta / l.cf, uom: l.uom, stock_uom: l.suom, conversion_factor: l.cf, schedule_date: l.req && l.req > hoy() ? l.req : hoy(), warehouse: l.wh, material_request: l.mr, material_request_item: l.mri, project_name: l.ot || null })) } });
    let ok = true; try { await call('frappe.client.submit', { doc: doc }); } catch (e) { ok = false; }
    toast('Solicitud ' + doc.name + (ok ? ' creada para ' + sups.length + ' proveedor(es)' : ' guardada en borrador (no se pudo validar)'), ok ? 'green' : 'orange');
    S.sel = {}; await cargar(); S.rfq = doc.name; S.view = 'cmp'; D.cmp = {};
  } catch (e) { frappe.msgprint('No se pudo crear la solicitud: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// ---------- 2 · solicitudes ----------
function vSolicitudes(cerradas) {
  const rs = D.rfqs.filter((r) => !!r.cerrada === !!cerradas);
  let h = head(cerradas ? 'Solicitudes cerradas' : 'Solicitudes en curso', cerradas ? 'Solicitudes cuyos ítems ya tienen orden de compra.' : 'Solicitudes de cotización enviadas y qué proveedores ya respondieron. Abre una para registrar respuestas y comparar.', '');
  if (!rs.length) return shell(h + '<div class="empty">' + (cerradas ? 'Todavía no hay solicitudes cerradas.' : 'No hay solicitudes en curso. Créalas desde «Por cotizar».') + '</div>');
  h += '<div class="tw"><table><thead><tr><th>Solicitud</th><th>Comprador</th><th>Ítems</th><th>Responder hasta</th><th>Proveedores</th><th></th></tr></thead><tbody>' + rs.map((r) => {
    const m = D.sqBy[r.name] || {}; const resp = [...r.sups].filter((s) => m[s]).length;
    return '<tr><td>' + flink('Request for Quotation', r.name) + '<small>' + fdate(r.fecha) + (r.ds === 0 ? ' · <b class="tam">borrador</b>' : '') + (r.excEst ? ' · <b class="' + (r.excEst === 'Aprobada' ? '' : r.excEst === 'Rechazada' ? 'trd' : 'tam') + '">excepción ' + esc(r.excEst.toLowerCase()) + '</b>' : '') + '</small></td><td>' + esc(nom(r.owner)) + '</td><td>' + r.mris.size + '</td>' +
      '<td>' + fdate(r.lim) + (cerradas ? '' : '<small>' + (resp >= r.sups.size ? 'todos respondieron' : semaforo(r.lim, 'sin fecha')) + '</small>') + '</td>' +
      '<td>' + [...r.sups].map((s) => m[s] ? '<span class="tag" style="background:#E7F4EC;color:#1F5F3D">✓ ' + esc(s) + ' · ' + esc(m[s].currency) + ' ' + fmt(m[s].net_total) + '</span>' : '<span class="tag">… ' + esc(s) + '</span>').join(' ') + '<small>' + resp + ' de ' + r.sups.size + ' respondieron</small></td>' +
      '<td><button class="btn pri" data-rfq="' + esc(r.name) + '">Abrir cuadro</button></td></tr>';
  }).join('') + '</tbody></table></div>';
  return shell(h);
}

// ---------- 3 · cuadro comparativo ----------
async function cargarCmp(name) {
  const rfq = await call('frappe.client.get', { doctype: 'Request for Quotation', name: name });
  const sqn = await list('Supplier Quotation', { filters: [['docstatus', '<', 2], ['Supplier Quotation Item', 'request_for_quotation', '=', name]], fields: ['name'] });
  const sqs = []; for (const n of [...new Set(sqn.map((x) => x.name))]) sqs.push(await call('frappe.client.get', { doctype: 'Supplier Quotation', name: n }));
  const ref = {}; const codes = [...new Set(rfq.items.map((i) => i.item_code))];
  if (codes.length) (await list('Item', { filters: [['name', 'in', codes]], fields: ['name', 'metasil_precio_ref'] })).forEach((x) => ref[x.name] = N(x.metasil_precio_ref));
  const ult = {};
  if (codes.length) (await list('Purchase Order', { filters: [['docstatus', '=', 1], ['Purchase Order Item', 'item_code', 'in', codes]], fields: ['name', 'supplier', 'transaction_date', CH('Purchase Order Item', 'item_code') + ' as code', CH('Purchase Order Item', 'base_rate') + ' as rate'], order_by: 'transaction_date desc' })).forEach((x) => { if (!ult[x.code]) ult[x.code] = x; });
  const win = {};
  sqs.forEach((sq) => sq.items.forEach((it) => { if (it.metasil_elegido) win[it.request_for_quotation_item || it.item_code] = sq.name + '|' + it.name; }));
  D.cmp[name] = { rfq: rfq, sqs: sqs, ref: ref, ult: ult }; S.win = win;
}
function celda(sq, ri) { return (sq.items || []).find((it) => it.request_for_quotation_item === ri.name) || (sq.items || []).find((it) => !it.request_for_quotation_item && it.item_code === ri.item_code); }
function vCmp() {
  if (!S.rfq) return shell(head('Cuadro comparativo', '', '') + '<div class="empty">Abre una solicitud.</div>');
  const c = D.cmp[S.rfq];
  if (!c) { cargarCmp(S.rfq).then(render).catch((e) => { S.err = 'No se pudo abrir ' + S.rfq + ': ' + ((e && e.message) || e); render(); }); return shell(head('Cuadro comparativo', '', '') + '<div class="load">Cargando cuadro…</div>'); }
  const r = c.rfq, sqs = c.sqs.filter((s) => s.docstatus === 1);
  const faltan = (r.suppliers || []).map((s) => s.supplier).filter((s) => !sqs.find((q) => q.supplier === s));
  let h = head('Cuadro comparativo · ' + r.name, esc(r.subject || '') + ' · responder hasta ' + fdate(r.metasil_fecha_limite) + ' · comprador ' + esc(nom(r.owner)) + ' · ' + flink('Request for Quotation', r.name, 'abrir solicitud'),
    S.esComp ? '<button class="btn" data-a="otro">+ Registrar cotización</button>' : '');
  if (faltan.length) h += '<div class="msg a">Falta respuesta de: ' + faltan.map((s) => '<b>' + esc(s) + '</b>' + (S.esComp ? ' <button class="btn" style="min-height:26px;padding:0 8px" data-resp="' + esc(s) + '">Registrar respuesta</button>' : '')).join(' · ') + '</div>';
  if (!sqs.length) return shell(h + '<div class="empty">Todavía no hay cotizaciones registradas para esta solicitud.</div>');
  const best = {};
  r.items.forEach((ri) => { let m = null; sqs.forEach((sq) => { const it = celda(sq, ri); if (it && N(it.base_rate) > 0 && (m === null || N(it.base_rate) < m)) m = N(it.base_rate); }); best[ri.name] = m; });
  h += '<div class="tw"><table><thead><tr><th>Ítem</th><th class="n">Cant.</th><th class="n">Ref. catálogo</th><th class="n">Última compra</th>' + sqs.map((sq) => '<th class="n" style="min-width:150px">' + esc(sq.supplier) + '<small>' + flink('Supplier Quotation', sq.name) + ' · ' + esc(sq.currency) + '</small></th>').join('') + '</tr></thead><tbody>' +
    r.items.map((ri) => {
      const u = c.ult[ri.item_code];
      return '<tr><td><span class="mono">' + esc(ri.item_code) + '</span><small>' + esc(ri.item_name || '') + '</small></td><td class="n">' + fmt(ri.qty, 2) + ' ' + esc(ri.uom) + '</td><td class="n">' + (c.ref[ri.item_code] ? fmt(c.ref[ri.item_code]) : '—') + '</td><td class="n">' + (u ? fmt(u.rate) + '<small>' + esc(u.supplier) + ' · ' + fdate(u.transaction_date) + '</small>' : '—') + '</td>' +
        sqs.map((sq) => { const it = celda(sq, ri); if (!it) return '<td class="n"><span class="sub">no cotizó</span></td>'; const k = sq.name + '|' + it.name; const isB = best[ri.name] !== null && Math.abs(N(it.base_rate) - best[ri.name]) < 1e-6; const chosen = S.win[ri.name] === k;
          return '<td class="n" style="' + (chosen ? 'background:#DCEBFF;' : isB ? 'background:#E7F4EC;' : '') + '"><b>' + fmt(it.rate, 3) + '</b><small>total ' + fmt(it.amount) + (isB ? ' · <b style="color:#1F7A4D">mejor precio</b>' : '') + '</small>' + (S.esComp ? '<label class="sub" style="display:flex;gap:4px;justify-content:flex-end;align-items:center;margin-top:4px"><input type="radio" name="w-' + esc(ri.name) + '" data-win="' + esc(ri.name) + '" value="' + esc(k) + '"' + (chosen ? ' checked' : '') + '> elegir</label>' : (chosen ? '<small><b>elegido</b></small>' : '')) + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody><tfoot>' +
    '<tr><td colspan="4"><b>Total sin IGV</b></td>' + sqs.map((sq) => '<td class="n"><b>' + esc(sq.currency) + ' ' + fmt(sq.net_total) + '</b></td>').join('') + '</tr>' +
    '<tr><td colspan="4">Plazo de entrega</td>' + sqs.map((sq) => '<td class="n">' + (sq.metasil_plazo_entrega ? sq.metasil_plazo_entrega + ' días' : '—') + '</td>').join('') + '</tr>' +
    '<tr><td colspan="4">Condición de pago</td>' + sqs.map((sq) => '<td class="n">' + esc(sq.metasil_condicion_pago || '—') + '</td>').join('') + '</tr>' +
    '<tr><td colspan="4">Válida hasta</td>' + sqs.map((sq) => '<td class="n">' + (sq.valid_till ? fdate(sq.valid_till) + (dias(sq.valid_till, hoy()) < 0 ? ' <b class="trd">vencida</b>' : '') : '—') + '</td>').join('') + '</tr>' +
    '<tr><td colspan="4">N.° cotización / PDF</td>' + sqs.map((sq) => '<td class="n">' + esc(sq.metasil_cotizacion_proveedor || '—') + (sq.metasil_archivo ? ' · <a class="lk" href="' + esc(sq.metasil_archivo) + '" target="_blank">PDF</a>' : '') + '</td>').join('') + '</tr>' +
    '</tfoot></table></div>';
  if (r.metasil_motivo_eleccion) h += '<div class="msg b"><b>Sustento de la elección:</b> ' + esc(r.metasil_motivo_eleccion) + '</div>';
  const nCot = sqs.length, est = r.metasil_excepcion_estado || '', okMin = nCot >= MIN_COT || est === 'Aprobada';
  const quien = r.metasil_excepcion_aprobador ? ' por ' + esc(nom(r.metasil_excepcion_aprobador)) : '';
  if (nCot >= MIN_COT) h += '<div class="msg g" style="margin-top:12px">' + nCot + ' cotizaciones registradas: cumple el mínimo de ' + MIN_COT + '.</div>';
  else if (est === 'Aprobada') h += '<div class="msg g" style="margin-top:12px"><b>Excepción aprobada' + quien + '</b> (' + nCot + ' de ' + MIN_COT + ' cotizaciones): ' + esc(r.metasil_excepcion_minimo || '') + (r.metasil_excepcion_respuesta ? '<br>Comentario: ' + esc(r.metasil_excepcion_respuesta) : '') + '</div>';
  else if (est === 'Pendiente de aprobación') h += '<div class="msg a" style="margin-top:12px"><b>Excepción pendiente de aprobación de la jefatura de Logística</b> (' + nCot + ' de ' + MIN_COT + ' cotizaciones): ' + esc(r.metasil_excepcion_minimo || '') + (S.esAprob ? '<div class="row" style="margin-top:8px"><button class="btn pri" data-a="aprobar">Aprobar excepción</button><button class="btn" data-a="rechazar">Rechazar</button></div>' : '<br>Cuando la apruebe, podrás elegir ganador y generar la OC.') + '</div>';
  else h += '<div class="msg r" style="margin-top:12px">' + (est === 'Rechazada' ? '<b>Excepción rechazada' + quien + '.</b> ' + esc(r.metasil_excepcion_respuesta || '') + '<br>' : '') + 'Hay ' + nCot + ' de ' + MIN_COT + ' cotizaciones. No se puede elegir ganador ni generar la OC hasta tener ' + MIN_COT + ', salvo una excepción aprobada por la jefatura de Logística (proveedor único, emergencia).' + (S.esComp ? ' <button class="btn" style="min-height:28px" data-a="excepcion">' + (est === 'Rechazada' ? 'Volver a pedir excepción' : 'Pedir excepción') + '</button>' : '') + '</div>';
  if (S.esComp && okMin) {
    const guardado = c.sqs.some((sq) => sq.items.some((it) => it.metasil_elegido));
    h += '<div class="row" style="margin-top:12px"><button class="btn" data-a="barato">Elegir el mejor precio en todo</button><button class="btn pri" data-a="guardar">Guardar elección</button></div>';
    if (guardado) h += '<div class="msg g" style="margin-top:12px">Elección guardada. Genera la OC de cada proveedor ganador: ' + c.sqs.filter((sq) => sq.items.some((it) => it.metasil_elegido)).map((sq) => '<button class="btn pri" style="min-height:28px" data-oc="' + esc(sq.name) + '">OC a ' + esc(sq.supplier) + ' (' + sq.items.filter((it) => it.metasil_elegido).length + ' ítems)</button>').join(' ') + '</div>';
  }
  return shell(h);
}
async function excepcion() {
  const c = D.cmp[S.rfq];
  const v = await dlg('Pedir excepción al mínimo de ' + MIN_COT + ' cotizaciones', [{ fieldname: 't', fieldtype: 'Select', label: 'Motivo', reqd: 1, options: ['', 'Proveedor único / exclusivo', 'Emergencia', 'Pocos proveedores en el mercado', 'Repuesto original del fabricante', 'Otro'].join('\n') }, { fieldname: 'd', fieldtype: 'Small Text', label: 'Detalle', reqd: 1, description: 'Queda registrado con tu nombre y la fecha. Lo aprueba la jefatura de Logística.' }], 'Enviar a aprobación');
  if (!v) return;
  S.busy = true; render();
  try { await arreglarRFQ(c.rfq.name, { metasil_excepcion_minimo: v.t + ': ' + v.d + ' (' + (frappe.session.user_fullname || frappe.session.user) + ', ' + frappe.datetime.str_to_user(hoy()) + ')', metasil_excepcion_estado: 'Pendiente de aprobación', metasil_excepcion_aprobador: null, metasil_excepcion_respuesta: '' }); toast('Excepción enviada a aprobación de la jefatura de Logística'); await cargar(); delete D.cmp[S.rfq]; }
  catch (e) { frappe.msgprint('No se pudo registrar la excepción: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}
async function resolver(aprobar) {
  const c = D.cmp[S.rfq];
  const v = await dlg((aprobar ? 'Aprobar' : 'Rechazar') + ' excepción · ' + c.rfq.name, [{ fieldname: 'm', fieldtype: 'Small Text', label: 'Comentario', reqd: aprobar ? 0 : 1, description: aprobar ? 'Opcional.' : 'Explica por qué se rechaza; el comprador lo verá.' }], aprobar ? 'Aprobar' : 'Rechazar');
  if (!v) return;
  S.busy = true; render();
  try { await arreglarRFQ(c.rfq.name, { metasil_excepcion_estado: aprobar ? 'Aprobada' : 'Rechazada', metasil_excepcion_aprobador: frappe.session.user, metasil_excepcion_respuesta: v.m ? v.m + ' (' + frappe.datetime.str_to_user(hoy()) + ')' : '' }); toast(aprobar ? 'Excepción aprobada' : 'Excepción rechazada', aprobar ? 'green' : 'orange'); delete D.cmp[S.rfq]; await cargar(); }
  catch (e) { frappe.msgprint('No se pudo guardar: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}
function vAprobar() {
  const rs = D.rfqs.filter((x) => x.excEst === 'Pendiente de aprobación');
  let h = head('Excepciones por aprobar', 'Compras con menos de ' + MIN_COT + ' cotizaciones que piden excepción. Abre el cuadro para ver las cotizaciones y aprobar o rechazar.', '');
  if (!rs.length) return shell(h + '<div class="empty">No hay excepciones pendientes.</div>');
  h += '<div class="tw"><table><thead><tr><th>Solicitud</th><th>Comprador</th><th>Cotizaciones</th><th>Motivo</th><th></th></tr></thead><tbody>' + rs.map((x) => { const m = D.sqBy[x.name] || {}; const n = Object.values(m).filter((q) => q.docstatus === 1).length; return '<tr><td>' + flink('Request for Quotation', x.name) + '<small>' + fdate(x.fecha) + '</small></td><td>' + esc(nom(x.owner)) + '</td><td>' + n + ' de ' + MIN_COT + '</td><td>' + esc(x.exc || '') + '</td><td><button class="btn pri" data-rfq="' + esc(x.name) + '">Abrir cuadro</button></td></tr>'; }).join('') + '</tbody></table></div>';
  return shell(h);
}
function elegirBarato() {
  const c = D.cmp[S.rfq]; const sqs = c.sqs.filter((s) => s.docstatus === 1); S.win = {};
  c.rfq.items.forEach((ri) => { let m = null, k = null; sqs.forEach((sq) => { const it = celda(sq, ri); if (it && N(it.base_rate) > 0 && (m === null || N(it.base_rate) < m)) { m = N(it.base_rate); k = sq.name + '|' + it.name; } }); if (k) S.win[ri.name] = k; });
  render();
}
async function guardarEleccion() {
  const c = D.cmp[S.rfq]; const sqs = c.sqs.filter((s) => s.docstatus === 1);
  { const nC = c.sqs.filter((x) => x.docstatus === 1).length; if (nC < MIN_COT && c.rfq.metasil_excepcion_estado !== 'Aprobada') { frappe.msgprint('Se necesitan al menos ' + MIN_COT + ' cotizaciones (hay ' + nC + ') o una excepción aprobada por la jefatura de Logística.'); return; } }
  if (!Object.keys(S.win).length) { frappe.msgprint('Elige al menos un ganador.'); return; }
  const caros = c.rfq.items.filter((ri) => { const k = S.win[ri.name]; if (!k) return false; let m = null; sqs.forEach((sq) => { const it = celda(sq, ri); if (it && N(it.base_rate) > 0 && (m === null || N(it.base_rate) < m)) m = N(it.base_rate); }); const sq = sqs.find((q) => q.name === k.split('|')[0]); const it = sq && sq.items.find((x) => x.name === k.split('|')[1]); return it && m !== null && N(it.base_rate) > m + 1e-6; });
  let motivo = c.rfq.metasil_motivo_eleccion || '';
  if (caros.length) {
    const v = await dlg('Sustento de la elección', [{ fieldname: 'm', fieldtype: 'Small Text', label: 'Por qué no elegiste el menor precio en ' + caros.length + ' ítem(s)', reqd: 1, default: motivo, description: 'Ejemplo: mejor plazo de entrega, cumple especificación, proveedor homologado, incluye certificados.' }], 'Guardar');
    if (!v) return; motivo = v.m;
  }
  S.busy = true; render();
  try {
    const elegidos = new Set(Object.values(S.win).map((k) => k.split('|')[1]));
    for (const sq of sqs) for (const it of sq.items) { const val = elegidos.has(it.name) ? 1 : 0; if (N(it.metasil_elegido) !== val) await call('frappe.client.set_value', { doctype: 'Supplier Quotation Item', name: it.name, fieldname: 'metasil_elegido', value: val }); }
    if (motivo !== (c.rfq.metasil_motivo_eleccion || '')) await arreglarRFQ(c.rfq.name, { metasil_motivo_eleccion: motivo });
    toast('Elección guardada'); delete D.cmp[S.rfq];
  } catch (e) { frappe.msgprint('No se pudo guardar la elección: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}
async function generarOC(sqName) {
  const c = D.cmp[S.rfq]; const sq = c.sqs.find((x) => x.name === sqName); if (!sq) return;
  { const nC = c.sqs.filter((x) => x.docstatus === 1).length; if (nC < MIN_COT && c.rfq.metasil_excepcion_estado !== 'Aprobada') { frappe.msgprint('Se necesitan al menos ' + MIN_COT + ' cotizaciones (hay ' + nC + ') o una excepción aprobada por la jefatura de Logística.'); return; } }

  const elegidos = new Set(sq.items.filter((it) => it.metasil_elegido).map((it) => it.name));
  S.busy = true; render();
  try {
    const po = await call('erpnext.buying.doctype.supplier_quotation.supplier_quotation.make_purchase_order', { source_name: sqName });
    po.items = (po.items || []).filter((it) => elegidos.has(it.supplier_quotation_item));
    const mrs = [...new Set(po.items.map((i) => i.material_request).filter(Boolean))]; const mri = {};
    for (const m of mrs) (await call('frappe.client.get', { doctype: 'Material Request', name: m })).items.forEach((x) => mri[x.name] = x);
    po.items.forEach((it, i) => { const x = mri[it.material_request_item] || {}; it.idx = i + 1; ['project', 'item_ot', 'fase_de_ejecucion', 'partida_de_control', 'partida_ot', 'articulo_ot', 'metasil_no_previsto', 'warehouse', 'expense_account', 'cost_center'].forEach((f) => { if (x[f] && !it[f]) it[f] = x[f]; }); if (!it.schedule_date || it.schedule_date < hoy()) it.schedule_date = x.schedule_date && x.schedule_date > hoy() ? x.schedule_date : hoy(); });
    if (!po.schedule_date || po.schedule_date < hoy()) po.schedule_date = po.items.map((i) => i.schedule_date).sort()[0] || hoy();
    po.metasil_cotizacion_proveedor = sq.metasil_cotizacion_proveedor || po.metasil_cotizacion_proveedor;
    if (sq.metasil_condicion_pago && D.opts.indexOf(sq.metasil_condicion_pago) >= 0) po.metasil_condicion_pago = sq.metasil_condicion_pago;
    const docs = frappe.model.sync(po);
    if (S.noRoute) { S.lastPO = docs[0]; } else frappe.set_route('Form', 'Purchase Order', docs[0].name);
  } catch (e) { frappe.msgprint('No se pudo generar la OC: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// ERPNext guarda el estado del proveedor traducido («Recibido») y luego la solicitud no se puede guardar: se corrige aquí.
async function arreglarRFQ(name, cambios) {
  const d = await call('frappe.client.get', { doctype: 'Request for Quotation', name: name });
  const MAP = { 'Recibido': 'Received', 'Pendiente': 'Pending' }; let tocar = false;
  (d.suppliers || []).forEach((x) => { if (MAP[x.quote_status]) { x.quote_status = MAP[x.quote_status]; tocar = true; } });
  Object.keys(cambios || {}).forEach((k) => { if (d[k] !== cambios[k]) { d[k] = cambios[k]; tocar = true; } });
  if (tocar) await call('frappe.client.save', { doc: d });
}

// ---------- registrar respuesta ----------
async function registrar(supplier) {
  const c = D.cmp[S.rfq]; const r = c.rfq;
  if (!supplier) { const v0 = await dlg('Registrar cotización', [{ fieldname: 's', fieldtype: 'Link', options: 'Supplier', label: 'Proveedor', reqd: 1, description: 'Puede ser un proveedor que no estaba invitado.' }], 'Seguir'); if (!v0) return; supplier = v0.s; }
  const v = await dlg('Cotización de ' + supplier, [
    { fieldname: 'nro', fieldtype: 'Data', label: 'N.° de cotización del proveedor' },
    { fieldname: 'fecha', fieldtype: 'Date', label: 'Fecha de la cotización', reqd: 1, default: hoy() },
    { fieldname: 'cb1', fieldtype: 'Column Break' },
    { fieldname: 'mon', fieldtype: 'Link', options: 'Currency', label: 'Moneda', reqd: 1, default: 'PEN' },
    { fieldname: 'igv', fieldtype: 'Check', label: 'Los precios incluyen IGV', description: 'Si lo marcas, se registran sin IGV (÷ 1.18).' },
    { fieldname: 'sb1', fieldtype: 'Section Break' },
    { fieldname: 'cond', fieldtype: 'Select', options: D.opts.join('\n'), label: 'Condición de pago ofrecida', reqd: 1 },
    { fieldname: 'plazo', fieldtype: 'Int', label: 'Plazo de entrega (días)', reqd: 1 },
    { fieldname: 'cb2', fieldtype: 'Column Break' },
    { fieldname: 'valida', fieldtype: 'Date', label: 'Válida hasta', default: frappe.datetime.add_days(hoy(), 15) },
    { fieldname: 'pdf', fieldtype: 'Attach', label: 'PDF de la cotización' },
    { fieldname: 'sb2', fieldtype: 'Section Break', label: 'Precio unitario por ítem (deja en 0 lo que no cotizó)' },
    { fieldname: 'items', fieldtype: 'Table', cannot_add_rows: true, cannot_delete_rows: true, in_place_edit: true, data: r.items.map((ri) => ({ rfqi: ri.name, item: ri.item_code + ' · ' + (ri.item_name || ''), qty: ri.qty, uom: ri.uom, rate: 0 })),
      fields: [{ fieldname: 'rfqi', fieldtype: 'Data', hidden: 1 }, { fieldname: 'item', fieldtype: 'Data', label: 'Ítem', read_only: 1, in_list_view: 1, columns: 5 }, { fieldname: 'qty', fieldtype: 'Float', label: 'Cantidad', in_list_view: 1, columns: 2 }, { fieldname: 'uom', fieldtype: 'Data', label: 'Und', read_only: 1, in_list_view: 1, columns: 1 }, { fieldname: 'rate', fieldtype: 'Float', label: 'Precio unitario', in_list_view: 1, columns: 2 }] }], 'Registrar', 'large');
  if (!v) return;
  const rows = (v.items || []).filter((x) => N(x.rate) > 0 && N(x.qty) > 0);
  if (!rows.length) { frappe.msgprint('Escribe el precio de al menos un ítem.'); return; }
  S.busy = true; render();
  try {
    let tasa = 1;
    try { const co = await call('frappe.client.get_value', { doctype: 'Company', filters: { name: CIA }, fieldname: ['default_currency'] }); if (co && co.default_currency && co.default_currency !== v.mon) tasa = N(await call('erpnext.setup.utils.get_exchange_rate', { from_currency: v.mon, to_currency: co.default_currency, transaction_date: v.fecha })) || 1; } catch (e) { tasa = 1; }
    let taxes = [];
    try { const t = await call('frappe.client.get', { doctype: 'Purchase Taxes and Charges Template', name: 'Peru Tax - M' }); taxes = (t.taxes || []).map((x) => ({ charge_type: x.charge_type, account_head: x.account_head, description: x.description, rate: x.rate, category: x.category || 'Total', add_deduct_tax: x.add_deduct_tax || 'Add' })); } catch (e) { taxes = []; }
    const byRi = {}; r.items.forEach((ri) => byRi[ri.name] = ri);
    const doc = await call('frappe.client.insert', { doc: { doctype: 'Supplier Quotation', supplier: supplier, company: CIA, transaction_date: v.fecha, valid_till: v.valida || null, currency: v.mon, conversion_rate: tasa,
      metasil_cotizacion_proveedor: v.nro || '', metasil_condicion_pago: v.cond, metasil_plazo_entrega: N(v.plazo), metasil_archivo: v.pdf || null,
      taxes_and_charges: taxes.length ? 'Peru Tax - M' : null, taxes: taxes,
      items: rows.map((x) => { const ri = byRi[x.rfqi]; const rate = v.igv ? N(x.rate) / 1.18 : N(x.rate); return { item_code: ri.item_code, item_name: ri.item_name, description: ri.description || ri.item_name, qty: N(x.qty), uom: ri.uom, stock_uom: ri.stock_uom, conversion_factor: N(ri.conversion_factor) || 1, rate: rate, warehouse: ri.warehouse, request_for_quotation: r.name, request_for_quotation_item: ri.name, material_request: ri.material_request, material_request_item: ri.material_request_item, lead_time_days: N(v.plazo), project: ri.project_name || null }; }) } });
    await call('frappe.client.submit', { doc: doc });
    try { await arreglarRFQ(r.name, {}); } catch (e) { console.warn(e); }
    toast('Cotización de ' + supplier + ' registrada (' + doc.name + ')');
    delete D.cmp[S.rfq]; await cargar();
  } catch (e) { frappe.msgprint('No se pudo registrar la cotización: ' + esc((e && e.message) || e)); }
  S.busy = false; render();
}

// ---------- render y eventos ----------
function render() {
  if (!S.loaded) { host.innerHTML = shell('<div class="load">Cargando cotizaciones…</div>'); return; }
  host.innerHTML = ({ pend: vPend, esp: () => vSolicitudes(false), cer: () => vSolicitudes(true), cmp: vCmp, apr: vAprobar }[S.view] || vPend)();
}
async function recargar() { S.err = ''; try { await cargar(); } catch (e) { S.err = 'No se pudo cargar: ' + ((e && e.message) || e); } render(); }
host.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-v],[data-a],[data-rfq],[data-resp],[data-oc]'); if (!t || S.busy) return;
  if (t.dataset.v) { S.view = t.dataset.v; render(); return; }
  if (t.dataset.rfq) { S.rfq = t.dataset.rfq; S.view = 'cmp'; delete D.cmp[S.rfq]; S.win = {}; render(); return; }
  if (S.esAprob && (t.dataset.a === 'aprobar' || t.dataset.a === 'rechazar')) { try { await resolver(t.dataset.a === 'aprobar'); } catch (e) { S.busy = false; render(); } return; }
  if (!S.esComp && t.dataset.a !== 'recargar') return;
  try {
    if (t.dataset.resp) await registrar(t.dataset.resp);
    else if (t.dataset.oc) await generarOC(t.dataset.oc);
    else if (t.dataset.a === 'recargar') { D.cmp = {}; await recargar(); }
    else if (t.dataset.a === 'pedir') await pedir();
    else if (t.dataset.a === 'otro') await registrar(null);
    else if (t.dataset.a === 'barato') elegirBarato();
    else if (t.dataset.a === 'excepcion') await excepcion();
    else if (t.dataset.a === 'guardar') await guardarEleccion();
  } catch (e) { console.error(e); frappe.msgprint('No se pudo completar: ' + esc((e && e.message) || e)); S.busy = false; render(); }
});
host.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.sel) { S.sel[t.dataset.sel] = t.checked; render(); }
  else if (t.hasAttribute('data-selall')) { host.querySelectorAll('[data-sel]').forEach((c) => { S.sel[c.dataset.sel] = t.checked; }); render(); }
  else if (t.dataset.win) { S.win[t.dataset.win] = t.value; }
  else if (t.dataset.f === 'fOt') { S.fOt = t.value; render(); }
  else if (t.dataset.f === 'todas') { S.todas = t.checked; render(); }
});
host.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset.f === 'q') { S.q = t.value; clearTimeout(S.qt); S.qt = setTimeout(() => { render(); const i = host.querySelector('[data-f="q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350); } });
const p = new URLSearchParams(location.search); if (p.get('rfq')) { S.rfq = p.get('rfq'); S.view = 'cmp'; }
window.__cqTest = { S: S, D: D };
render(); recargar();
})();
