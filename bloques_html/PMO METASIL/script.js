// ===== METASIL ERP · Módulo Proyectos (bloque del espacio "Proyectos") =====
// Cartera de OT y ficha de cada OT: Presupuesto META contra lo real (OC, salidas, facturas y tareo).
// Ideas de control tomadas de BuildSuite (github.com/BuildSuite-io/buildsuite_core, licencia MIT).
(function () {
const MODE = 'PMO'; // PROY = ejecución en campo · PMO = control desde Lima (decisión del 10.11.2026)
const MODE_OCULTA = MODE === 'PMO' ? ['crearmr', 'noprev', 'nuevotareo', 'parteequipo', 'guardaravance', 'tareoadd', 'tareodel', 'registrartareo'] : ['recibir', 'aprobmr', 'rechmr', 'ocambio', 'revisaravance', 'guardarprograma'];
const R = root_element;
const host = R.querySelector('#pr-app');
if (!host) return;
if (!document.getElementById('cm-fonts')) {
  const l = document.createElement('link'); l.id = 'cm-fonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
}
if (!document.getElementById('pr-global')) {
  const st = document.createElement('style'); st.id = 'pr-global';
  st.textContent = 'body.pr-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('pr-wide', /\/(proyectos|pmo)/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('pr-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const sym = (m) => (m === 'USD' || m === 'US$') ? 'US$' : 'S/';
const PUEDE_RECIBIR = (frappe.user_roles || []).some((r) => ['Projects Manager', 'Projects User', 'System Manager'].includes(r));
const porRecibir = (o) => o.metasil_estado_pmo === 'Transferida a PMO';
const S = { pedir: {}, view: 'cartera', ot: null, f: 'activas', q: '', g: 'partida', loaded: false, busy: false, err: [] };
const D = { ots: [], metas: {}, real: {}, cli: {}, part: {}, fase: {}, item: {}, tc: {}, pot: {}, art: {}, ej: {}, pend: [] };

// ---------- carga ----------
async function leer(doctype, parent, amount, ots, extra) {
  const r = await list(doctype, { parent: parent, filters: [['docstatus', '=', 1], ['project', 'in', ots]].concat(extra || []), fields: ['project', 'item_ot', 'fase_de_ejecucion', 'partida_de_control', amount + ' as monto'] });
  const m = {};
  r.forEach((x) => { const p = m[x.project] || (m[x.project] = {}); const k = [x.item_ot, x.fase_de_ejecucion, x.partida_de_control].join('|'); p[k] = (p[k] || 0) + N(x.monto); });
  return m;
}
async function seguro(nombre, fn) { try { return await fn(); } catch (e) { S.err.push(nombre); return {}; } }
async function cargar() {
  S.err = [];
  D.ots = await list('Project', { fields: ['name', 'project_name', 'customer', 'status', 'metasil_linea', 'metasil_tipo_ot', 'metasil_ot_madre', 'metasil_estado_pmo', 'metasil_regimen', 'metasil_propuesta', 'metasil_cotizacion', 'expected_start_date', 'creation', 'metasil_acta', 'metasil_contingencia', 'metasil_linea_negocio', 'metasil_venta'], order_by: 'creation desc' });
  const ots = D.ots.map((o) => o.name);
  const cl = await seguro('clientes', () => list('Customer', { fields: ['name', 'customer_name'] }));
  D.cli = {}; (Array.isArray(cl) ? cl : []).forEach((c) => D.cli[c.name] = c.customer_name);
  const pc = await list('Partida de Control', { fields: ['name', 'codigo_cargo', 'nombre'] });
  D.part = {}; pc.forEach((p) => D.part[p.name] = p);
  const fs = await list('Fase de Ejecucion', { fields: ['name', 'nombre'] });
  D.fase = {}; fs.forEach((f) => D.fase[f.name] = f.nombre);
  const it = await list('Item OT', { fields: ['name', 'ot', 'codigo', 'entregable'] });
  D.item = {}; it.forEach((i) => D.item[i.name] = i);
  const ms = await list('Presupuesto META', { filters: [['docstatus', '=', 1]], fields: ['name', 'ot', 'moneda', 'version', 'fecha', 'propuesta'], order_by: 'version desc' });
  D.metas = {};
  for (const m of ms) { if (D.metas[m.ot]) continue; D.metas[m.ot] = Object.assign({}, m, { lineas: (await call('frappe.client.get', { doctype: 'Presupuesto META', name: m.name })).lineas || [] }); }
  const props = [...new Set(D.ots.map((o) => o.metasil_propuesta).filter(Boolean))];
  D.tc = {};
  D.pest = {}; let leidas = false;
  if (props.length) { const pr = await seguro('propuestas', () => list('Propuesta', { filters: [['name', 'in', props]], fields: ['name', 'tipo_cambio', 'estado_comercial', 'precio_final', 'absorcion', 'moneda'] })); leidas = Array.isArray(pr); D.prop = {}; (leidas ? pr : []).forEach((p) => { D.tc[p.name] = N(p.tipo_cambio); D.pest[p.name] = p.estado_comercial; D.prop[p.name] = p; }); }
  // Solo existen para Proyectos las OT que Comercial envió al ganar la propuesta.
  D.ots = D.ots.filter((o) => o.metasil_propuesta && (!leidas || D.pest[o.metasil_propuesta] === 'Ganada'));
  const [oc, sal, fac, mo] = ots.length ? await Promise.all([
    seguro('órdenes de compra', () => leer('Purchase Order Item', 'Purchase Order', 'base_net_amount', ots)),
    seguro('salidas de almacén', () => leer('Stock Entry Detail', 'Stock Entry', 'amount', ots, [['t_warehouse', 'is', 'not set']])),
    seguro('facturas de compra', () => leer('Purchase Invoice Item', 'Purchase Invoice', 'base_net_amount', ots)),
    seguro('tareos', () => leer('Timesheet Detail', 'Timesheet', 'base_costing_amount', ots)),
  ]) : [{}, {}, {}, {}];
  // las devoluciones de obra (entradas cargadas a una partida) descuentan lo consumido
  const dev = ots.length ? await seguro('devoluciones', () => leer('Stock Entry Detail', 'Stock Entry', 'amount', ots, [['s_warehouse', 'is', 'not set'], ['partida_ot', 'is', 'set']])) : {};
  Object.keys(dev).forEach((p) => { const sp = sal[p] || (sal[p] = {}); Object.keys(dev[p]).forEach((k) => { sp[k] = (sp[k] || 0) - dev[p][k]; }); });
  D.real = { oc: oc, sal: sal, fac: fac, mo: mo };
  D.enc = []; try { D.enc = await list('Partida de OT', { filters: [['tipo', '=', 'Encargo a OT hija']], fields: ['ot', 'ot_hija', 'monto_meta'] }); } catch (e) { D.enc = []; }
  D.ocv = {}; try { (await list('Orden de Cambio OT', { filters: [['docstatus', '=', 1]], fields: ['ot', 'venta_adicional'] })).forEach((x) => { D.ocv[x.ot] = (D.ocv[x.ot] || 0) + N(x.venta_adicional); }); } catch (e) { /* sin acceso */ }
  D.cont = {}; try { (await list('Consumo de Contingencia', { filters: [['docstatus', '=', 1]], fields: ['ot', 'fase', 'partida_control', 'item_ot', 'monto'] })).forEach((c) => { const o = D.cont[c.ot] || (D.cont[c.ot] = []); o.push(c); }); } catch (e) { /* sin acceso */ }
  D.ej = {};
  try { D.pend = await list('Material Request', { filters: [['metasil_aprobacion_pmo', '=', 'Pendiente'], ['docstatus', '=', 0]], fields: ['name', 'metasil_ot', 'transaction_date', 'metasil_sustento', 'owner'], order_by: 'creation asc' }); } catch (e) { D.pend = []; }
  S.loaded = true;
}

// ---------- cálculo META contra real ----------
// Lo real se registra en soles; si el META está en dólares se convierte con el tipo de cambio de la propuesta.
// Lo real está en la moneda de la empresa (dólares); si el META está en soles se convierte con el tipo de cambio de la propuesta.
function factor(ot) { const m = D.metas[ot.name]; if (!m || sym(m.moneda) === 'US$') return 1; const tc = D.tc[ot.metasil_propuesta] || 0; return tc || 1; }
function seguimiento(ot) {
  const m = D.metas[ot.name]; const f = factor(ot);
  const g = (src) => { const o = (D.real[src] || {})[ot.name] || {}; const r = {}; Object.keys(o).forEach((k) => r[k] = o[k] * f); return r; };
  const oc = g('oc'), sal = g('sal'), fac = g('fac'), mo = g('mo');
  const lineas = []; const usadas = new Set();
  (m ? m.lineas : []).forEach((l) => {
    const k = [l.item_ot, l.fase, l.partida].join('|'); usadas.add(k);
    const x = { item_ot: l.item_ot, fase: l.fase, partida: l.partida, desc: l.descripcion, meta: N(l.monto_meta), com: oc[k] || 0, mo: mo[k] || 0, sal: sal[k] || 0, fac: fac[k] || 0 };
    x.eje = x.sal + x.mo; x.saldo = x.meta - x.com - x.mo; lineas.push(x);
  });
  // contingencia consumida: el monto se traslada a la partida de control y fase donde ocurrió la desviación (MS-GG-PO-13 §8)
  lineas.forEach((x) => { x.cont = 0; });
  ((D.cont || {})[ot.name] || []).forEach((c) => {
    let x = lineas.find((l) => l.fase === c.fase && l.partida === c.partida_control && (!c.item_ot || l.item_ot === c.item_ot));
    if (!x) { x = { item_ot: c.item_ot || '', fase: c.fase, partida: c.partida_control, desc: 'Contingencia trasladada', meta: 0, com: 0, mo: 0, sal: 0, fac: 0, eje: 0, cont: 0, saldo: 0 }; lineas.push(x); }
    x.cont += N(c.monto); x.saldo += N(c.monto);
  });
  const fuera = [];
  new Set([].concat(Object.keys(oc), Object.keys(sal), Object.keys(fac), Object.keys(mo))).forEach((k) => {
    if (usadas.has(k)) return; const p = k.split('|');
    const x = { item_ot: p[0], fase: p[1], partida: p[2], com: oc[k] || 0, mo: mo[k] || 0, sal: sal[k] || 0, fac: fac[k] || 0 };
    x.eje = x.sal + x.mo; fuera.push(x);
  });
  const t = { meta: 0, com: 0, mo: 0, sal: 0, fac: 0, eje: 0, saldo: 0, fuera: 0, cont: 0 };
  lineas.forEach((x) => { t.cont += N(x.cont); t.meta += x.meta; t.com += x.com; t.mo += x.mo; t.sal += x.sal; t.fac += x.fac; t.eje += x.eje; t.saldo += x.saldo; });
  fuera.forEach((x) => { t.fuera += x.com + x.mo + x.sal; });
  t.usado = (t.meta + t.cont) ? (t.com + t.mo) / (t.meta + t.cont) : 0;
  t.contConst = N(ot.metasil_contingencia); t.contDisp = t.contConst - t.cont;
  return { meta: m, lineas: lineas, fuera: fuera, t: t, mon: m ? sym(m.moneda) : 'S/' };
}
function semaforo(s) {
  if (!s.meta) return ['gy', 'Sin META'];
  if (s.t.saldo < 0 || s.t.usado > 1) return ['rd', 'Sobre el META'];
  if (s.t.usado >= 0.8 || s.t.fuera > 0) return ['am', s.t.fuera > 0 ? 'Gasto fuera del META' : 'Por revisar'];
  return ['ok', 'En META'];
}
const stag = (c) => '<span class="st ' + c[0] + '">' + esc(c[1]) + '</span>';
const bar = (p) => { const v = Math.max(0, Math.min(1, p)); const c = p > 1 ? 'rd' : p >= 0.8 ? 'am' : 'ok'; return '<div class="bar"><i class="' + c + '" style="width:' + (v * 100).toFixed(1) + '%"></i></div><small>' + fmt(p * 100, 1) + ' %</small>'; };

// ---------- vistas ----------
function head(t, sub, btns, crumb) {
  return '<div class="head"><div class="t"><div class="crumb">Proyectos › ' + (crumb || esc(t)) + '</div><h1>' + esc(t) + '</h1><div class="sub">' + sub + '</div></div><div class="row">' + (btns || '') + '</div></div>';
}
function shell(inner) {
  const nav = MODE === 'PMO' ? [['cartera', 'Cartera de OT'], ['tablero', 'Tablero de OT y carga'], ['resultado', 'Resultado por línea'], ['aprob', 'Aprobaciones PMO' + ((D.pend || []).length ? ' <span class="badge">' + D.pend.length + '</span>' : '')]] : [['cartera', 'Mis OT']];
  return '<div class="app"><nav class="nav"><div class="brand"><div class="logo">' + (MODE === 'PMO' ? 'PMO' : 'PR') + '</div><div><b>METASIL</b><small>' + (MODE === 'PMO' ? 'PMO · Control' : 'Proyectos · Ejecución') + '</small></div></div><div class="navh">' + (MODE === 'PMO' ? 'Control de OT' : 'Ejecución en obra') + '</div>' +
    nav.map((n) => '<button data-v="' + n[0] + '"' + (S.view === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</button>').join('') +
    (S.ot ? '<button data-v="ficha"' + (S.view === 'ficha' ? ' aria-current="page"' : '') + '>' + esc(otNombre(S.ot)) + '</button>' : '') +
    '<div class="navh">Próximamente</div><div style="padding:0 10px;font-size:12px;line-height:1.6;color:#A9B2BC">' + (MODE === 'PMO' ? 'Reportes F-02 · Absorción devengada' : 'Valorización de contratas · Equipos') + '</div></nav><main class="main">' + inner + '</main></div>';
}
const otNombre = (n) => { const o = D.ots.find((x) => x.name === n); return o ? (o.project_name || o.name) : n; };
function filtrar() {
  const q = S.q.trim().toUpperCase();
  return D.ots.filter((o) => (MODE !== 'PROY' || ['Recibida por PMO', 'En ejecución', 'Suspendida', 'Entregada', 'En liquidación'].indexOf(o.metasil_estado_pmo) >= 0) && (S.f === 'todas' || (S.f === 'activas' ? o.status === 'Open' : S.f === 'sinmeta' ? !D.metas[o.name] : true)) &&
    (!q || [o.project_name, o.name, D.cli[o.customer] || o.customer, o.metasil_propuesta].join(' ').toUpperCase().indexOf(q) >= 0));
}
function vCartera() {
  const vis = filtrar(); const set = new Set(vis.map((o) => o.name));
  const madres = vis.filter((o) => o.metasil_tipo_ot !== 'Hija' || !set.has(o.metasil_ot_madre));
  const hijasDe = {}; vis.forEach((o) => { if (o.metasil_tipo_ot === 'Hija' && set.has(o.metasil_ot_madre)) (hijasDe[o.metasil_ot_madre] = hijasDe[o.metasil_ot_madre] || []).push(o); }); Object.values(hijasDe).forEach((l) => l.sort((x, y) => String(x.project_name).localeCompare(String(y.project_name))));
  const all = D.ots.filter((o) => o.status === 'Open').map(seguimiento);
  const k = { rec: D.ots.filter((o) => o.status === 'Open' && porRecibir(o)).length, ots: all.length, sin: all.filter((s) => !s.meta).length, rd: all.filter((s) => semaforo(s)[0] === 'rd').length, am: all.filter((s) => semaforo(s)[0] === 'am').length };
  let h = head('Cartera de OT', 'Cada OT con su Presupuesto META frente a lo real: órdenes de compra, salidas de almacén y tareo. Se calcula al abrir, sin botón.', '<button class="btn" data-a="recargar">Actualizar</button>');
  h += '<div class="kpis"><div class="kpi"><span>OT abiertas</span><b>' + k.ots + '</b></div><div class="kpi"><span>Sobre el META</span><b class="' + (k.rd ? 'trd' : '') + '">' + k.rd + '</b></div><div class="kpi"><span>Por revisar</span><b class="' + (k.am ? 'tam' : '') + '">' + k.am + '</b></div><div class="kpi"><span>Por recibir</span><b class="' + (k.rec ? 'tam' : '') + '">' + k.rec + '</b><small>Enviadas por Comercial</small></div><div class="kpi"><span>Sin Presupuesto META</span><b>' + k.sin + '</b><small>Se crea cuando Comercial la envía</small></div></div>';
  if (S.err.length) h += '<div class="msg r">Sin permiso para leer: ' + esc(S.err.join(', ')) + '. Esos montos se muestran en cero.</div>';
  h += '<div class="toolbar"><div class="chips">' + [['activas', 'Abiertas'], ['sinmeta', 'Sin META'], ['todas', 'Todas']].map((c) => '<button class="chip" data-f="' + c[0] + '" aria-pressed="' + (S.f === c[0]) + '">' + c[1] + '</button>').join('') + '</div><input class="inp" data-q placeholder="Buscar OT, cliente o propuesta" value="' + esc(S.q) + '"></div>';
  const fila = (o, hija) => {
    const s = seguimiento(o); const m = s.mon;
    return '<tr class="pick' + (hija ? ' hija' : '') + '" data-ot="' + esc(o.name) + '"><td><b class="mono">' + (hija ? '↳ ' : '') + esc(o.project_name || o.name) + '</b><small>' + esc(o.metasil_tipo_ot || '—') + ' · ' + esc(o.metasil_linea || 'sin línea') + (o.metasil_regimen ? ' · ' + esc(o.metasil_regimen) : '') + '</small></td>' +
      '<td>' + esc(D.cli[o.customer] || o.customer || '—') + '<small>' + esc(o.metasil_propuesta || '') + '</small></td>' +
      '<td class="n">' + (s.meta ? m + ' ' + fmt(s.t.meta) : '—') + '</td><td class="n">' + fmt(s.t.com) + '</td><td class="n">' + fmt(s.t.mo) + '</td><td class="n">' + fmt(s.t.eje) + '</td>' +
      '<td class="n ' + (s.t.saldo < 0 ? 'trd' : '') + '">' + (s.meta ? fmt(s.t.saldo) : '—') + '</td><td class="pb">' + (s.meta ? bar(s.t.usado) : '') + '</td><td>' + stag(semaforo(s)) + (porRecibir(o) ? '<small><span class="st am">Por recibir</span></small>' : '') + '</td></tr>';
  };
  let rows = '';
  madres.forEach((o) => { rows += fila(o, false); (hijasDe[o.name] || []).forEach((x) => rows += fila(x, true)); });
  h += '<div class="tw"><table><thead><tr><th>OT</th><th>Cliente · propuesta</th><th class="n">META</th><th class="n">Comprometido (OC)</th><th class="n">Mano de obra</th><th class="n">Ejecutado</th><th class="n">Saldo</th><th>Uso del META</th><th>Estado</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="9" class="empty">No hay OT con este filtro.</td></tr>') + '</tbody></table></div>';
  h += '<div class="sub" style="margin-top:10px">Uso del META = (comprometido en OC + mano de obra tareada) ÷ META. Saldo = META − comprometido − mano de obra. Ejecutado = salidas de almacén + mano de obra. Toca una fila para ver su detalle.</div>';
  return shell(h);
}
function agrupar(lineas, g) {
  if (g === 'detalle') return lineas.map((x) => Object.assign({ k: [x.item_ot, x.fase, x.partida].join('|') }, x));
  const m = {};
  lineas.forEach((x) => { const k = g === 'fase' ? x.fase : g === 'item' ? x.item_ot : g === 'pcf' ? x.partida + '|' + x.fase : x.partida; const a = m[k] || (m[k] = { k: k, item_ot: x.item_ot, fase: x.fase, partida: x.partida, desc: x.desc, meta: 0, com: 0, mo: 0, sal: 0, fac: 0, eje: 0, saldo: 0, cont: 0 }); ['meta', 'com', 'mo', 'sal', 'fac', 'eje', 'saldo', 'cont'].forEach((f) => a[f] += N(x[f])); });
  return Object.values(m).sort((a, b) => String(a.k).localeCompare(String(b.k)));
}
const nomPartida = (p) => { const x = D.part[p]; return x ? x.codigo_cargo + ' ' + x.nombre : (p || '—'); };
const nomItem = (i) => { const x = D.item[i]; return x ? x.codigo + (x.entregable ? ' · ' + x.entregable : '') : (i || '—'); };
const nomFase = (f) => (f || '—') + (D.fase[f] ? ' · ' + D.fase[f] : '');
// ---------- partidas de obra y requerimientos por partida ----------
const ALMACEN = 'METASIL CENTRAL - M';
const PUEDE_PMO = (frappe.user_roles || []).some((r) => ['PMO', 'System Manager'].includes(r));
const esMO = (a) => !!a.es_mano_obra || String(a.und || '').toUpperCase() === 'HH';
const pedible = (a) => !!a.recurso && !esMO(a) && String(a.und || '').toUpperCase() !== '%MO';
function ej(ot) { return D.ej[ot] || { ped: {}, com: {}, con: {}, nop: {}, pend: {} }; }
async function cargarEjec(ot) {
  if (D.ejCargando) return; D.ejCargando = true;
  const e = { ped: {}, com: {}, con: {}, nop: {}, pend: {} };
  try {
    const mrs = await list('Material Request', { filters: [['metasil_ot', '=', ot], ['docstatus', '<', 2]], fields: ['name', 'metasil_aprobacion_pmo', 'docstatus'] });
    const est = {}; mrs.forEach((m) => est[m.name] = m);
    const L = await list('Material Request Item', { parent: 'Material Request', filters: [['project', '=', ot], ['docstatus', '<', 2]], fields: ['parent', 'articulo_ot', 'partida_ot', 'item_code', 'item_name', 'qty', 'uom', 'metasil_no_previsto'] });
    L.forEach((x) => {
      const m = est[x.parent] || {}; if (m.metasil_aprobacion_pmo === 'Rechazada') return;
      if (x.articulo_ot) e.ped[x.articulo_ot] = (e.ped[x.articulo_ot] || 0) + N(x.qty);
      if (m.metasil_aprobacion_pmo === 'Pendiente' && x.articulo_ot) e.pend[x.articulo_ot] = true;
      if (x.metasil_no_previsto && x.partida_ot) (e.nop[x.partida_ot] = e.nop[x.partida_ot] || []).push(Object.assign({ estado: m.docstatus === 1 ? 'Enviado' : (m.metasil_aprobacion_pmo || 'Borrador') }, x));
    });
    (await list('Purchase Order Item', { parent: 'Purchase Order', filters: [['project', '=', ot], ['docstatus', '=', 1]], fields: ['articulo_ot', 'qty'] })).forEach((x) => { if (x.articulo_ot) e.com[x.articulo_ot] = (e.com[x.articulo_ot] || 0) + N(x.qty); });
    (await list('Stock Entry Detail', { parent: 'Stock Entry', filters: [['project', '=', ot], ['docstatus', '=', 1], ['t_warehouse', 'is', 'not set']], fields: ['articulo_ot', 'qty'] })).forEach((x) => { if (x.articulo_ot) e.con[x.articulo_ot] = (e.con[x.articulo_ot] || 0) + N(x.qty); });
    (await list('Stock Entry Detail', { parent: 'Stock Entry', filters: [['project', '=', ot], ['docstatus', '=', 1], ['s_warehouse', 'is', 'not set'], ['articulo_ot', 'is', 'set']], fields: ['articulo_ot', 'qty'] })).forEach((x) => { e.con[x.articulo_ot] = (e.con[x.articulo_ot] || 0) - N(x.qty); });
  } catch (err) { console.error(err); }
  D.ej[ot] = e; D.ejCargando = false; render();
}

// ---------- Avance físico semanal por partida (decisión 04.11: % semanal por partida; PMO revisa) ----------
const avLunes = (d) => { const x = new Date((d || frappe.datetime.get_today()) + 'T00:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
async function cargarAv(ot) {
  if (D.avCargando) return; D.avCargando = true; D.av = D.av || {}; D.avdoc = D.avdoc || {};
  try {
    D.av[ot] = await list('Avance Semanal OT', { filters: { ot: ot }, fields: ['name', 'semana_inicio', 'semana_fin', 'estado', 'avance_fisico', 'avance_economico', 'valor_ganado', 'registrado_por', 'revisado_por', 'observacion_pmo'], order_by: 'semana_inicio desc' });
    const ya = D.av[ot].find((x) => x.semana_inicio === avLunes());
    if (ya) D.avdoc[ya.name] = (await call('frappe.client.get', { doctype: 'Avance Semanal OT', name: ya.name }));
  } catch (e) { console.error(e); D.av[ot] = []; }
  D.avCargando = false; render();
}
function avPeso(p) { return N(p.hh_meta) > 0 ? N(p.hh_meta) : N(p.monto_meta); }
function avFilas(o) {
  const L = (D.pot[o.name] || []).filter((p) => p.tipo === 'APU'); const sem = avLunes();
  const ya = (D.av[o.name] || []).find((x) => x.semana_inicio === sem); const doc = ya ? (D.avdoc || {})[ya.name] : null;
  const prev = {}; if (doc) (doc.partidas || []).forEach((r) => { prev[r.partida_ot] = r; });
  return { L: L, ya: ya, doc: doc, sem: sem, filas: L.map((p) => { const r = prev[p.name]; const ant = r ? N(r.acum_anterior) : N(p.pct_avance); const v = (S.avin || {})[p.name]; const act = v !== undefined && v !== '' ? N(v) : (r ? N(r.acum_actual) : ant); return { p: p, ant: ant, act: act, com: (S.avc || {})[p.name] !== undefined ? S.avc[p.name] : (r ? (r.comentario || '') : '') }; }) };
}
function vAvance(o) {
  if (!D.pot[o.name]) { cargarObra(o.name); return '<div class="empty">Cargando partidas de la OT…</div>'; }
  D.av = D.av || {}; if (!D.av[o.name]) { cargarAv(o.name); return '<div class="empty">Cargando avance…</div>'; }
  const X = avFilas(o); const H = D.av[o.name];
  if (!X.L.length) return '<div class="msg b">Esta OT no tiene partidas con APU: su avance se controla por mes (gastos generales) o en su OT hija.</div>';
  const pf = X.L.reduce((t, p) => t + avPeso(p), 0), pm = X.L.reduce((t, p) => t + N(p.monto_meta), 0);
  const fis = pf ? X.filas.reduce((t, f) => t + avPeso(f.p) * f.act, 0) / pf : 0, eco = pm ? X.filas.reduce((t, f) => t + N(f.p.monto_meta) * f.act, 0) / pm : 0;
  const vg = X.filas.reduce((t, f) => t + N(f.p.monto_meta) * f.act / 100, 0);
  let h = '<div class="sub">El residente registra cada semana el <b>avance acumulado</b> de cada partida (0 a 100 %). El avance de la semana es la diferencia con la semana anterior. La PMO lo revisa. Avance físico de la OT: pesado por HH META; avance económico: pesado por monto META.</div>';
  h += '<div class="kpis"><div class="kpi"><span>Avance físico de la OT</span><b>' + fmt(fis, 1) + ' %</b><small>peso por HH META</small></div><div class="kpi"><span>Avance económico</span><b>' + fmt(eco, 1) + ' %</b><small>peso por monto META</small></div><div class="kpi"><span>Valor ganado</span><b>' + fmt(vg) + '</b><small>monto META × avance</small></div><div class="kpi"><span>Semanas registradas</span><b>' + H.length + '</b><small>' + (H[0] ? 'última: ' + esc(frappe.datetime.str_to_user(H[0].semana_inicio)) : 'ninguna') + '</small></div></div>';
  const editable = MODE === 'PROY' && !(X.ya && X.ya.estado === 'Revisado por PMO');
  h += '<h2>Semana del ' + esc(frappe.datetime.str_to_user(X.sem)) + ' al ' + esc(frappe.datetime.str_to_user(frappe.datetime.add_days(X.sem, 6))) + (X.ya ? ' <span class="st ' + (X.ya.estado === 'Revisado por PMO' ? 'ok' : 'am') + '">' + esc(X.ya.estado) + '</span>' : ' <span class="st gy">sin registrar</span>') + '</h2>';
  h += '<div class="tw"><table><thead><tr><th>Clave</th><th>Partida</th><th>Und</th><th class="n">Metrado</th><th class="n">HH META</th><th class="n">Monto META</th><th class="n">Acumulado anterior</th><th class="n">Acumulado a la fecha %</th><th class="n">De la semana</th><th class="n">Metrado ejecutado</th><th>Comentario</th></tr></thead><tbody>' +
    X.filas.map((f) => '<tr><td class="mono">' + esc(f.p.clave) + '</td><td>' + esc(f.p.descripcion) + '</td><td>' + esc(f.p.und || '') + '</td><td class="n">' + fmt(f.p.metrado, 2) + '</td><td class="n">' + (f.p.hh_meta ? fmt(f.p.hh_meta, 1) : '—') + '</td><td class="n">' + fmt(f.p.monto_meta) + '</td><td class="n">' + fmt(f.ant, 1) + ' %</td><td class="n">' + (editable ? '<input type="number" min="0" max="100" step="0.5" style="width:84px;text-align:right" data-avp="' + esc(f.p.name) + '" value="' + esc(f.act) + '">' : fmt(f.act, 1) + ' %') + '</td><td class="n">' + fmt(f.act - f.ant, 1) + ' %</td><td class="n">' + fmt(N(f.p.metrado) * f.act / 100, 2) + '</td><td>' + (editable ? '<input style="width:180px" data-avc="' + esc(f.p.name) + '" value="' + esc(f.com) + '" placeholder="obligatorio si baja">' : esc(f.com)) + '</td></tr>').join('') +
    '</tbody></table></div>';
  if (editable) h += '<div class="row"><button class="btn pri" data-a="guardaravance">Guardar el avance de esta semana</button><span class="sub" style="align-self:center">Escribe el acumulado a la fecha, no el de la semana. Si un acumulado baja (corrección), explica el motivo en el comentario.</span></div>';
  else if (MODE === 'PROY') h += '<div class="msg b">La PMO ya revisó esta semana: no se edita.</div>';
  h += '<h2>Historial</h2><div class="tw"><table><thead><tr><th>Semana</th><th class="n">Avance físico</th><th class="n">Avance económico</th><th class="n">Valor ganado</th><th>Registró</th><th>Estado</th><th>Revisó</th><th></th></tr></thead><tbody>' +
    (H.length ? H.map((x) => '<tr><td>' + esc(frappe.datetime.str_to_user(x.semana_inicio)) + '</td><td class="n">' + fmt(x.avance_fisico, 1) + ' %</td><td class="n">' + fmt(x.avance_economico, 1) + ' %</td><td class="n">' + fmt(x.valor_ganado) + '</td><td>' + esc(x.registrado_por || '') + '</td><td><span class="st ' + (x.estado === 'Revisado por PMO' ? 'ok' : 'am') + '">' + esc(x.estado) + '</span>' + (x.observacion_pmo ? '<small>' + esc(x.observacion_pmo) + '</small>' : '') + '</td><td>' + esc(x.revisado_por || '') + '</td><td>' + (x.estado !== 'Revisado por PMO' ? '<button class="btn" data-a="revisaravance" data-av="' + esc(x.name) + '">Revisar</button>' : '') + '</td></tr>').join('') : '<tr><td colspan="8" class="empty">Todavía no hay semanas registradas.</td></tr>') + '</tbody></table></div>';
  return h;
}
async function guardarAvance(o) {
  const X = avFilas(o); const err = [];
  X.filas.forEach((f) => { if (f.act < 0 || f.act > 100) err.push(f.p.clave + ': el acumulado debe estar entre 0 y 100 %.'); if (f.act < f.ant - 1e-9 && !String(f.com || '').trim()) err.push(f.p.clave + ': el acumulado baja de ' + fmt(f.ant, 1) + ' a ' + fmt(f.act, 1) + ' %; explica el motivo en el comentario.'); });
  if (err.length) { frappe.msgprint({ title: 'Revisa el avance', indicator: 'orange', message: err.join('<br>') }); return; }
  const pf = X.L.reduce((t, p) => t + avPeso(p), 0), pm = X.L.reduce((t, p) => t + N(p.monto_meta), 0);
  const filas = X.filas.map((f) => ({ partida_ot: f.p.name, clave: f.p.clave, descripcion: (f.p.descripcion || '').slice(0, 140), und: f.p.und, metrado: N(f.p.metrado), monto_meta: N(f.p.monto_meta), hh_meta: N(f.p.hh_meta), acum_anterior: f.ant, acum_actual: f.act, avance_semana: f.act - f.ant, metrado_ejecutado: N(f.p.metrado) * f.act / 100, valor_ganado: N(f.p.monto_meta) * f.act / 100, comentario: f.com || '' }));
  const res = { avance_fisico: pf ? X.filas.reduce((t, f) => t + avPeso(f.p) * f.act, 0) / pf : 0, avance_economico: pm ? X.filas.reduce((t, f) => t + N(f.p.monto_meta) * f.act, 0) / pm : 0, valor_ganado: filas.reduce((t, r) => t + r.valor_ganado, 0) };
  S.busy = true;
  try {
    if (X.doc) { const d = await call('frappe.client.get', { doctype: 'Avance Semanal OT', name: X.doc.name }); Object.assign(d, res, { partidas: filas, registrado_por: frappe.session.user_fullname || frappe.session.user }); await call('frappe.client.save', { doc: d }); }
    else await call('frappe.client.insert', { doc: Object.assign({ doctype: 'Avance Semanal OT', ot: o.name, semana_inicio: X.sem, semana_fin: frappe.datetime.add_days(X.sem, 6), estado: 'Registrado', registrado_por: frappe.session.user_fullname || frappe.session.user, partidas: filas }, res) });
    for (const f of X.filas) if (Math.abs(N(f.p.pct_avance) - f.act) > 1e-9) await call('frappe.client.set_value', { doctype: 'Partida de OT', name: f.p.name, fieldname: 'pct_avance', value: f.act });
    S.avin = {}; S.avc = {}; delete D.pot[o.name]; delete D.av[o.name];
    frappe.show_alert({ message: 'Avance de la semana guardado: físico ' + fmt(res.avance_fisico, 1) + ' %', indicator: 'green' });
  } catch (e) { console.error(e); frappe.msgprint('No se pudo guardar el avance: ' + esc(e.message || e)); }
  S.busy = false; render();
}
function revisarAvance(o, name) {
  frappe.prompt([{ fieldname: 'obs', fieldtype: 'Small Text', label: 'Observación de la PMO (opcional)' }], async (v) => {
    await call('frappe.client.set_value', { doctype: 'Avance Semanal OT', name: name, fieldname: { estado: 'Revisado por PMO', revisado_por: frappe.session.user_fullname || frappe.session.user, fecha_revision: frappe.datetime.now_datetime(), observacion_pmo: v.obs || '' } });
    delete D.av[o.name]; frappe.show_alert({ message: 'Semana revisada', indicator: 'green' }); render();
  }, 'Revisar el avance de la semana', 'Marcar como revisado');
}
host.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset && t.dataset.avp) { S.avin = S.avin || {}; S.avin[t.dataset.avp] = t.value; } if (t.dataset && t.dataset.avc) { S.avc = S.avc || {}; S.avc[t.dataset.avc] = t.value; } });
host.addEventListener('click', (ev) => { const t = ev.target.closest('[data-a="guardaravance"],[data-a="revisaravance"]'); if (!t || S.busy) return; const o = D.ots.find((x) => x.name === S.ot) || {}; if (t.dataset.a === 'guardaravance' && MODE === 'PROY') guardarAvance(o); if (t.dataset.a === 'revisaravance' && MODE === 'PMO') revisarAvance(o, t.dataset.av); });

// ---------- Tareo diario por trabajador y partida (decisión 04.11: HH por tareo, a la tarifa del escalafón) ----------
async function cargarTareo(ot) {
  if (D.taCargando) return; D.taCargando = true; D.ta = D.ta || {};
  try {
    const pr = await call('frappe.client.get_value', { doctype: 'Project', filters: { name: ot }, fieldname: ['metasil_regimen', 'metasil_propuesta'] }) || {};
    const r = await Promise.all([
      list('Articulo de OT', { filters: { ot: ot, es_mano_obra: 1 }, fields: ['name', 'partida_ot', 'recurso', 'denominacion', 'cantidad_meta', 'precio_meta', 'regimen', 'partida_control'] }),
      list('Employee', { filters: { status: 'Active' }, fields: ['name', 'employee_name', 'metasil_cargo', 'metasil_categoria'], order_by: 'employee_name asc' }),
      list('Timesheet Detail', { parent: 'Timesheet', filters: [['project', '=', ot], ['docstatus', '=', 1]], fields: ['parent', 'partida_ot', 'articulo_ot', 'metasil_cargo', 'metasil_trabajador', 'metasil_trabajador_nombre', 'hours', 'base_costing_amount', 'from_time', 'metasil_no_previsto', 'metasil_tipo_hora'] }),
      pr.metasil_propuesta ? call('frappe.client.get_value', { doctype: 'Propuesta', filters: { name: pr.metasil_propuesta }, fieldname: ['tipo_cambio'] }) : null,
      list('Timesheet', { filters: [['metasil_ot', '=', ot], ['docstatus', '=', 1]], fields: ['name', 'metasil_fecha', 'total_hours', 'total_costing_amount', 'owner'], order_by: 'metasil_fecha desc', limit_page_length: 30 })
    ]);
    const cods = [...new Set(r[1].map((e) => e.metasil_cargo).filter(Boolean))];
    const its = cods.length ? await list('Item', { filters: [['name', 'in', cods]], fields: ['name', 'item_name', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_partida_control'] }) : [];
    const im = {}; its.forEach((x) => { im[x.name] = x; });
    D.ta[ot] = { art: r[0], emp: r[1], logs: r[2], tc: N((r[3] || {}).tipo_cambio) || 3.75, hojas: r[4], im: im, reg: pr.metasil_regimen || '' };
  } catch (e) { console.error(e); D.ta[ot] = { art: [], emp: [], logs: [], tc: 3.75, hojas: [], im: {}, reg: '', err: true }; }
  D.taCargando = false; render();
}
function taPartidas(o) { const X = D.ta[o.name]; const con = new Set(X.art.map((a) => a.partida_ot)); return (D.pot[o.name] || []).filter((p) => con.has(p.name)); }
function taCargoNom(X, c) { const a = X.art.find((x) => x.recurso === c); return a ? a.denominacion : ((X.im[c] || {}).item_name || c || ''); }
function taTarifa(X, r) {
  const a = X.art.find((x) => x.partida_ot === r.pot && x.recurso === r.cargo);
  if (a) return { usd: N(a.precio_meta), soles: N(a.precio_meta) * X.tc, art: a.name, pc: a.partida_control || '', prev: true };
  const it = X.im[r.cargo] || {}; const cc = N(it.metasil_tarifa_cc), rg = N(it.metasil_tarifa_rg);
  const s = X.reg === 'CC' ? (cc || rg) : (rg || cc);
  return { usd: s / X.tc, soles: s, art: null, pc: it.metasil_partida_control || '', prev: false };
}
const taHora = (f, h) => { const d = new Date(f + 'T07:30:00'); d.setMinutes(d.getMinutes() + Math.round(h * 60)); const z = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':00'; };
function taDelDia(X, f) { const m = {}; X.logs.forEach((l) => { if (String(l.from_time || '').slice(0, 10) === f) m[l.metasil_trabajador] = (m[l.metasil_trabajador] || 0) + N(l.hours); }); return m; }
function vTareo(o) {
  if (!D.pot[o.name]) { cargarObra(o.name); return '<div class="empty">Cargando partidas de la OT…</div>'; }
  D.ta = D.ta || {}; if (!D.ta[o.name]) { cargarTareo(o.name); return '<div class="empty">Cargando tareo…</div>'; }
  const X = D.ta[o.name]; const P = taPartidas(o); const editable = MODE === 'PROY';
  if (!P.length) return '<div class="msg b">Esta OT no tiene mano de obra en su Presupuesto META (ninguna partida con HH): su mano de obra se controla en la OT hija.</div>';
  // --- control HH real contra HH META, por partida ---
  const real = {}, cost = {}, rc = {}, nop = {};
  X.logs.forEach((l) => { const k = l.partida_ot || '—'; real[k] = (real[k] || 0) + N(l.hours); cost[k] = (cost[k] || 0) + N(l.base_costing_amount); const c = l.metasil_cargo || '—'; rc[c] = (rc[c] || 0) + N(l.hours); if (l.metasil_no_previsto) nop[k] = (nop[k] || 0) + N(l.hours); });
  const filas = P.map((p) => { const A = X.art.filter((a) => a.partida_ot === p.name); const hm = A.reduce((t, a) => t + N(a.cantidad_meta), 0); const cm = A.reduce((t, a) => t + N(a.cantidad_meta) * N(a.precio_meta), 0); const hr = real[p.name] || 0; const apu = p.tipo === 'APU'; const gan = apu ? hm * N(p.pct_avance) / 100 : null; return { p: p, hm: hm, cm: cm, hr: hr, cr: cost[p.name] || 0, gan: gan, ip: apu && hr > 0 ? gan / hr : null, nop: nop[p.name] || 0 }; });
  const T = filas.reduce((t, f) => { t.hm += f.hm; t.cm += f.cm; t.hr += f.hr; t.cr += f.cr; if (f.gan != null) { t.gan += f.gan; t.hra += f.hr; } return t; }, { hm: 0, cm: 0, hr: 0, cr: 0, gan: 0, hra: 0 });
  const sinp = real['—'] || 0; const ipg = T.hra > 0 ? T.gan / T.hra : null;
  const ipc = (v) => v == null ? '<span class="sub">—</span>' : '<b class="' + (v < 0.9 ? 'trd' : '') + '">' + fmt(v, 2) + '</b>';
  let h = '<div class="sub">Campo registra cada día las horas de cada trabajador en la partida donde trabajó. La tarifa sale del escalafón (la misma del APU si el cargo estaba previsto; si no, la del cargo según el régimen de la OT, convertida al tipo de cambio de la propuesta). La PMO compara las HH reales contra las HH META y contra el avance: <b>índice de productividad = HH ganadas ÷ HH reales</b> (menor que 1 = se gastan más horas de las que el avance justifica).</div>';
  h += '<div class="kpis"><div class="kpi"><span>HH META</span><b>' + fmt(T.hm, 1) + '</b><small>mano de obra del Presupuesto META</small></div><div class="kpi"><span>HH reales</span><b>' + fmt(T.hr + sinp, 1) + '</b>' + bar(T.hm ? (T.hr + sinp) / T.hm : 0) + '</div><div class="kpi"><span>Índice de productividad</span>' + ipc(ipg) + '<small>partidas con APU</small></div><div class="kpi"><span>Costo mano de obra</span><b>' + fmt(T.cr) + '</b><small>META ' + fmt(T.cm) + '</small></div></div>';
  if (editable) {
    const f = S.taf || frappe.datetime.get_today(); const rows = S.tar || (S.tar = [{}]); const ya = taDelDia(X, f);
    h += '<h2>Registrar el tareo del día</h2><div class="row"><label class="sub" style="align-self:center">Fecha</label><input type="date" data-taf="1" value="' + esc(f) + '" max="' + esc(frappe.datetime.get_today()) + '"></div>';
    h += '<div class="tw"><table><thead><tr><th>Trabajador</th><th>Partida</th><th>Cargo (escalafón)</th><th class="n">HH</th><th>Tipo de hora</th><th class="n">Tarifa S/</th><th class="n">Costo US$</th><th></th></tr></thead><tbody>' + rows.map((r, i) => {
      const e = X.emp.find((x) => x.name === r.emp) || {}; const cs = X.art.filter((a) => a.partida_ot === r.pot); const op = cs.map((a) => [a.recurso, a.denominacion]);
      if (e.metasil_cargo && !op.some((x) => x[0] === e.metasil_cargo)) op.push([e.metasil_cargo, taCargoNom(X, e.metasil_cargo) + ' (no previsto)']);
      const t = r.pot && r.cargo ? taTarifa(X, r) : null;
      return '<tr><td><select data-tr="' + i + '|emp"><option value="">— elige —</option>' + X.emp.map((x) => '<option value="' + esc(x.name) + '"' + (x.name === r.emp ? ' selected' : '') + '>' + esc(x.employee_name) + (x.metasil_cargo ? '' : ' (sin cargo)') + '</option>').join('') + '</select>' + (ya[r.emp] ? '<small>ya tiene ' + fmt(ya[r.emp], 1) + ' HH este día</small>' : '') + '</td>' +
        '<td><select data-tr="' + i + '|pot"><option value="">— elige —</option>' + P.map((p) => '<option value="' + esc(p.name) + '"' + (p.name === r.pot ? ' selected' : '') + '>' + esc(p.clave + ' · ' + (p.descripcion || '').slice(0, 45)) + '</option>').join('') + '</select></td>' +
        '<td><select data-tr="' + i + '|cargo"' + (r.pot ? '' : ' disabled') + '><option value="">— elige —</option>' + op.map((x) => '<option value="' + esc(x[0]) + '"' + (x[0] === r.cargo ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>' + (t && !t.prev ? '<small class="trd">no estaba en el APU de la partida</small>' : '') + '</td>' +
        '<td class="n"><input type="number" min="0" max="24" step="0.5" style="width:70px;text-align:right" data-tr="' + i + '|hh" value="' + esc(r.hh == null ? '' : r.hh) + '"></td>' +
        '<td><select data-tr="' + i + '|th"><option' + (r.th !== 'Extra' ? ' selected' : '') + '>Ordinaria</option><option' + (r.th === 'Extra' ? ' selected' : '') + '>Extra</option></select>' + (r.th === 'Extra' ? '<small>va a la partida 1.03</small>' : '') + '</td>' +
        '<td class="n">' + (t ? fmt(t.soles) : '—') + '</td><td class="n">' + (t && N(r.hh) ? fmt(t.usd * N(r.hh)) : '—') + '</td>' +
        '<td><button class="btn" data-a="tareodel" data-i="' + i + '" title="Quitar fila">×</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    const tot = rows.reduce((t, r) => { const x = r.pot && r.cargo ? taTarifa(X, r) : null; return [t[0] + N(r.hh), t[1] + (x ? x.usd * N(r.hh) : 0)]; }, [0, 0]);
    h += '<div class="row"><button class="btn" data-a="tareoadd">+ Agregar trabajador</button><button class="btn pri" data-a="registrartareo">Registrar el tareo del día</button><span class="sub" style="align-self:center">' + rows.length + ' líneas · ' + fmt(tot[0], 1) + ' HH · US$ ' + fmt(tot[1]) + '. Un trabajador que estuvo en dos partidas va en dos líneas.</span></div>';
  }
  h += '<h2>HH reales contra HH META por partida</h2><div class="tw"><table><thead><tr><th>Clave</th><th>Partida</th><th class="n">HH META</th><th class="n">HH reales</th><th class="n">% consumido</th><th class="n">Avance físico</th><th class="n">HH ganadas</th><th class="n">Índice de productividad</th><th class="n">Costo MO META</th><th class="n">Costo MO real</th></tr></thead><tbody>' +
    filas.map((f) => '<tr><td class="mono">' + esc(f.p.clave) + '</td><td>' + esc(f.p.descripcion) + (f.nop ? '<small class="trd">' + fmt(f.nop, 1) + ' HH de cargos no previstos</small>' : '') + '</td><td class="n">' + fmt(f.hm, 1) + '</td><td class="n">' + fmt(f.hr, 1) + '</td><td class="n' + (f.hm && f.hr > f.hm ? ' trd' : '') + '">' + (f.hm ? fmt(f.hr / f.hm * 100, 1) + ' %' : '—') + '</td><td class="n">' + (f.gan != null ? fmt(f.p.pct_avance, 1) + ' %' : '<span class="sub">por mes</span>') + '</td><td class="n">' + (f.gan != null ? fmt(f.gan, 1) : '—') + '</td><td class="n">' + ipc(f.ip) + '</td><td class="n">' + fmt(f.cm) + '</td><td class="n">' + fmt(f.cr) + '</td></tr>').join('') +
    (sinp ? '<tr><td class="mono">—</td><td>Tareos antiguos sin partida de obra</td><td class="n">—</td><td class="n">' + fmt(sinp, 1) + '</td><td colspan="5"></td><td class="n">' + fmt(cost['—']) + '</td></tr>' : '') +
    '<tr><td></td><td><b>Total</b></td><td class="n"><b>' + fmt(T.hm, 1) + '</b></td><td class="n"><b>' + fmt(T.hr + sinp, 1) + '</b></td><td class="n">' + (T.hm ? fmt((T.hr + sinp) / T.hm * 100, 1) + ' %' : '—') + '</td><td></td><td class="n"><b>' + fmt(T.gan, 1) + '</b></td><td class="n">' + ipc(ipg) + '</td><td class="n"><b>' + fmt(T.cm) + '</b></td><td class="n"><b>' + fmt(T.cr + (cost['—'] || 0)) + '</b></td></tr></tbody></table></div>';
  const cg = {}; X.art.forEach((a) => { const c = cg[a.recurso] || (cg[a.recurso] = { n: a.denominacion, m: 0 }); c.m += N(a.cantidad_meta); }); Object.keys(rc).forEach((c) => { if (!cg[c]) cg[c] = { n: taCargoNom(X, c) || 'Sin cargo', m: 0 }; });
  h += '<h2>Por cargo</h2><div class="tw"><table><thead><tr><th>Cargo</th><th class="n">HH META</th><th class="n">HH reales</th><th class="n">Saldo HH</th></tr></thead><tbody>' + Object.keys(cg).map((c) => '<tr><td>' + esc(cg[c].n) + (cg[c].m ? '' : ' <small class="trd">no previsto</small>') + '</td><td class="n">' + fmt(cg[c].m, 1) + '</td><td class="n">' + fmt(rc[c] || 0, 1) + '</td><td class="n' + (cg[c].m - (rc[c] || 0) < 0 ? ' trd' : '') + '">' + fmt(cg[c].m - (rc[c] || 0), 1) + '</td></tr>').join('') + '</tbody></table></div>';
  h += '<h2>Últimos tareos</h2><div class="tw"><table><thead><tr><th>Fecha</th><th>Tareo</th><th class="n">HH</th><th class="n">Costo</th><th>Registró</th></tr></thead><tbody>' + (X.hojas.length ? X.hojas.map((x) => '<tr><td>' + esc(frappe.datetime.str_to_user(x.metasil_fecha)) + '</td><td><a href="/app/timesheet/' + encodeURIComponent(x.name) + '">' + esc(x.name) + '</a></td><td class="n">' + fmt(x.total_hours, 1) + '</td><td class="n">' + fmt(x.total_costing_amount) + '</td><td>' + esc(x.owner) + '</td></tr>').join('') : '<tr><td colspan="5" class="empty">Todavía no hay tareos de esta OT.</td></tr>') + '</tbody></table></div>';
  return h;
}
async function registrarTareo(o) {
  const X = D.ta[o.name]; const f = S.taf || frappe.datetime.get_today(); const rows = (S.tar || []).filter((r) => r.emp || r.pot || r.cargo || N(r.hh));
  const err = []; const ya = taDelDia(X, f); const dia = Object.assign({}, ya);
  if (f > frappe.datetime.get_today()) err.push('La fecha no puede ser futura.');
  if (!rows.length) err.push('Agrega al menos un trabajador.');
  rows.forEach((r, i) => { const e = X.emp.find((x) => x.name === r.emp) || {}; const n = 'Línea ' + (i + 1) + (e.employee_name ? ' (' + e.employee_name + ')' : '');
    if (!r.emp) err.push(n + ': elige el trabajador.'); if (!r.pot) err.push(n + ': elige la partida.'); if (!r.cargo) err.push(n + ': elige el cargo.');
    if (!(N(r.hh) > 0)) err.push(n + ': las HH deben ser mayores que 0.'); else if (r.cargo && r.pot && !(taTarifa(X, r).usd > 0)) err.push(n + ': el cargo no tiene tarifa en el escalafón.');
    if (r.emp) dia[r.emp] = (dia[r.emp] || 0) + N(r.hh); });
  const TA_JORNADA = 8; const ordDia = {}; X.logs.forEach((l) => { if (String(l.from_time || '').slice(0, 10) === f && l.metasil_tipo_hora !== 'Extra') ordDia[l.metasil_trabajador] = (ordDia[l.metasil_trabajador] || 0) + N(l.hours); }); rows.forEach((r) => { if (r.emp && r.th !== 'Extra') ordDia[r.emp] = (ordDia[r.emp] || 0) + N(r.hh); });
  const nmE = (k) => (X.emp.find((x) => x.name === k) || {}).employee_name || k;
  Object.keys(dia).forEach((k) => { if (dia[k] > 24) err.push(nmE(k) + ': suma ' + fmt(dia[k], 1) + ' HH en el día (máximo 24).'); });
  Object.keys(ordDia).forEach((k) => { if (ordDia[k] > TA_JORNADA + 1e-9) err.push(nmE(k) + ': ' + fmt(ordDia[k], 1) + ' horas ordinarias en el día; la jornada es de ' + TA_JORNADA + ' h. Registra el exceso como hora extra.'); });
  if (err.length) { frappe.msgprint({ title: 'Revisa el tareo', indicator: 'orange', message: err.join('<br>') }); return; }
  const off = Object.assign({}, ya);
  const logs = rows.map((r) => { const e = X.emp.find((x) => x.name === r.emp); const p = (D.pot[o.name] || []).find((x) => x.name === r.pot); const t = taTarifa(X, r); const a = off[r.emp] || 0; off[r.emp] = a + N(r.hh);
    return { activity_type: e.metasil_categoria || null, metasil_trabajador: e.name, metasil_trabajador_nombre: e.employee_name, from_time: taHora(f, a), to_time: taHora(f, a + N(r.hh)), hours: N(r.hh), project: o.name, item_ot: p.item_ot, fase_de_ejecucion: p.fase, partida_de_control: r.th === 'Extra' ? '1003' : (t.pc || '1002'), metasil_tipo_hora: r.th === 'Extra' ? 'Extra' : 'Ordinaria', partida_ot: p.name, articulo_ot: t.art, metasil_cargo: r.cargo, metasil_tarifa_soles: Math.round(t.soles * 1e6) / 1e6, metasil_no_previsto: t.prev ? 0 : 1, costing_rate: Math.round(t.usd * 1e6) / 1e6, is_billable: 0 }; });
  S.busy = true;
  try {
    const d = await call('frappe.client.insert', { doc: { doctype: 'Timesheet', naming_series: 'TAREO-.YYYY.-', company: o.company || 'Metasil', metasil_ot: o.name, metasil_fecha: f, currency: 'USD', exchange_rate: 1, note: 'Tareo diario registrado desde Proyectos', time_logs: logs } });
    await call('frappe.client.submit', { doc: d });
    S.tar = [{}]; delete D.ta[o.name]; if (D.real) delete D.real[o.name];
    frappe.show_alert({ message: 'Tareo ' + d.name + ' registrado: ' + fmt(logs.reduce((t, l) => t + l.hours, 0), 1) + ' HH', indicator: 'green' });
  } catch (e) { console.error(e); frappe.msgprint('No se pudo registrar el tareo: ' + esc(e.message || e)); }
  S.busy = false; render();
}
host.addEventListener('change', (ev) => { const t = ev.target; if (!t.dataset) return;
  if (t.dataset.taf) { S.taf = t.value; render(); return; }
  if (t.dataset.tr) { const p = t.dataset.tr.split('|'); const r = (S.tar = S.tar || [{}])[+p[0]] || {}; r[p[1]] = t.value; const X = (D.ta || {})[S.ot];
    if (X && p[1] === 'emp') { const e = X.emp.find((x) => x.name === r.emp) || {}; r.cargo = e.metasil_cargo || ''; }
    if (X && p[1] === 'pot' && !r.cargo) { const e = X.emp.find((x) => x.name === r.emp) || {}; const cs = X.art.filter((a) => a.partida_ot === r.pot).map((a) => a.recurso); r.cargo = e.metasil_cargo || (cs.length === 1 ? cs[0] : ''); }
    render(); } });
host.addEventListener('click', (ev) => { const t = ev.target.closest('[data-a="tareoadd"],[data-a="tareodel"],[data-a="registrartareo"]'); if (!t || S.busy || MODE !== 'PROY') return; const o = D.ots.find((x) => x.name === S.ot) || {};
  if (t.dataset.a === 'tareoadd') { const L = S.tar = S.tar || [{}]; const u = L[L.length - 1] || {}; L.push({ pot: u.pot, hh: u.hh }); render(); }
  if (t.dataset.a === 'tareodel') { S.tar = S.tar || [{}]; S.tar.splice(+t.dataset.i, 1); if (!S.tar.length) S.tar.push({}); render(); }
  if (t.dataset.a === 'registrartareo') registrarTareo(o); });

host.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset && t.dataset.tr && /\|hh$/.test(t.dataset.tr)) { const p = t.dataset.tr.split('|'); const L = S.tar = S.tar || [{}]; (L[+p[0]] = L[+p[0]] || {}).hh = t.value; } });

// ---------- Programa por partida y curva S (decisión 04.11: la PMO carga el programa; curva al avance y al gasto) ----------
async function cargarCurva(ot) {
  if (D.csCargando) return; D.csCargando = true; D.cs = D.cs || {};
  try {
    const r = await Promise.all([
      list('Avance Semanal OT', { filters: { ot: ot }, fields: ['semana_inicio', 'avance_fisico', 'avance_economico', 'valor_ganado', 'estado'], order_by: 'semana_inicio asc' }),
      list('Timesheet Detail', { parent: 'Timesheet', filters: [['project', '=', ot], ['docstatus', '=', 1]], fields: ['from_time', 'partida_ot', 'base_costing_amount'] }),
      list('Stock Entry Detail', { parent: 'Stock Entry', filters: [['project', '=', ot], ['docstatus', '=', 1], ['t_warehouse', 'is', 'not set']], fields: ['parent', 'partida_ot', 'amount'] }),
      list('Stock Entry Detail', { parent: 'Stock Entry', filters: [['project', '=', ot], ['docstatus', '=', 1], ['s_warehouse', 'is', 'not set'], ['articulo_ot', 'is', 'set']], fields: ['parent', 'partida_ot', 'amount'] })
    ]);
    const ps = [...new Set(r[2].concat(r[3]).map((x) => x.parent))];
    const fe = {}; if (ps.length) (await list('Stock Entry', { filters: [['name', 'in', ps]], fields: ['name', 'posting_date'] })).forEach((x) => { fe[x.name] = x.posting_date; });
    const g = r[1].map((x) => [String(x.from_time || '').slice(0, 10), N(x.base_costing_amount), x.partida_ot]).concat(r[2].map((x) => [fe[x.parent], N(x.amount), x.partida_ot]), r[3].map((x) => [fe[x.parent], -N(x.amount), x.partida_ot]));
    D.cs[ot] = { av: r[0], gasto: g };
  } catch (e) { console.error(e); D.cs[ot] = { av: [], gasto: [], err: true }; }
  D.csCargando = false; render();
}
const csDias = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
function csPlan(p, f) { if (!p.fecha_inicio_plan || !p.fecha_fin_plan) return 0; const t = csDias(p.fecha_inicio_plan, p.fecha_fin_plan) + 1; const d = csDias(p.fecha_inicio_plan, f) + 1; return t > 0 ? Math.max(0, Math.min(1, d / t)) : 0; }
function csSerie(o) {
  const E = (D.pot[o.name] || []).filter((p) => p.tipo === 'APU').map((p) => Object.assign({}, p, (S.csp || {})[p.name] || {}));
  const X = D.cs[o.name]; const con = E.filter((p) => p.fecha_inicio_plan && p.fecha_fin_plan);
  if (!con.length) return { E: E, sem: [] };
  const apu = new Set(E.map((p) => p.name)); const hoy = avLunes();
  let ini = avLunes(con.map((p) => p.fecha_inicio_plan).sort()[0]); let fin = avLunes(con.map((p) => p.fecha_fin_plan).sort().pop());
  if (X.av.length) { if (X.av[0].semana_inicio < ini) ini = X.av[0].semana_inicio; if (X.av[X.av.length - 1].semana_inicio > fin) fin = X.av[X.av.length - 1].semana_inicio; }
  const pf = E.reduce((t, p) => t + avPeso(p), 0), pm = E.reduce((t, p) => t + N(p.monto_meta), 0);
  const G = X.gasto.filter((x) => x[0] && apu.has(x[2]));
  const sem = [];
  for (let d = ini, k = 0; d <= fin && k < 260; d = frappe.datetime.add_days(d, 7), k++) {
    const fs = frappe.datetime.add_days(d, 6); const a = X.av.filter((x) => x.semana_inicio <= d).pop(); const real = d <= hoy;
    sem.push({ d: d, plf: pf ? E.reduce((t, p) => t + avPeso(p) * csPlan(p, fs), 0) / pf * 100 : 0, pv: E.reduce((t, p) => t + N(p.monto_meta) * csPlan(p, fs), 0),
      rf: real ? (a ? N(a.avance_fisico) : 0) : null, ev: real ? (a ? N(a.valor_ganado) : 0) : null, ac: real ? G.filter((x) => x[0] <= fs).reduce((t, x) => t + x[1], 0) : null });
  }
  return { E: E, sem: sem, pm: pm };
}
function csSvg(sem, series, ymax, pct) {
  const W = 760, H = 250, l = 54, r = 14, t = 12, b = 30; const n = sem.length;
  const x = (i) => l + (n <= 1 ? 0 : i * (W - l - r) / (n - 1)); const y = (v) => t + (H - t - b) * (1 - Math.min(v, ymax) / ymax);
  let s = '<div class="tw" style="padding:8px 4px"><svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:980px;height:auto;display:block" role="img" aria-label="Curva S">';
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; s += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="#e5e7eb"/><text x="' + (l - 6) + '" y="' + (y(v) + 3.5).toFixed(1) + '" font-size="10" text-anchor="end" fill="#6b7280">' + (pct ? fmt(v, 0) + ' %' : fmt(v / 1000, 0) + 'k') + '</text>'; }
  const paso = Math.max(1, Math.ceil(n / 14)); sem.forEach((w, i) => { if (i % paso === 0 || i === n - 1) s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 10) + '" font-size="10" text-anchor="middle" fill="#6b7280">' + w.d.slice(8, 10) + '.' + w.d.slice(5, 7) + '</text>'; });
  const ih = sem.findIndex((w) => w.d === avLunes()); if (ih >= 0) s += '<line x1="' + x(ih).toFixed(1) + '" x2="' + x(ih).toFixed(1) + '" y1="' + t + '" y2="' + (H - b) + '" stroke="#9ca3af" stroke-dasharray="3 3"/><text x="' + (x(ih) + 4).toFixed(1) + '" y="' + (t + 10) + '" font-size="10" fill="#6b7280">hoy</text>';
  series.forEach((se) => { const pts = []; sem.forEach((w, i) => { if (w[se.k] != null) pts.push([x(i), y(w[se.k])]); }); if (!pts.length) return;
    s += '<polyline fill="none" stroke="' + se.c + '" stroke-width="2.4" stroke-linejoin="round"' + (se.dash ? ' stroke-dasharray="7 5"' : '') + ' points="' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '"/>';
    if (!se.dash) s += pts.map((p) => '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6" fill="' + se.c + '"/>').join(''); });
  s += '</svg><div style="display:flex;gap:18px;flex-wrap:wrap;padding:4px 10px;font-size:12px">' + series.map((se) => '<span style="display:inline-flex;align-items:center;gap:6px"><i style="display:inline-block;width:22px;border-top:3px ' + (se.dash ? 'dashed ' : 'solid ') + se.c + '"></i>' + esc(se.n) + '</span>').join('') + '</div></div>';
  return s;
}
function vCurva(o) {
  if (!D.pot[o.name]) { cargarObra(o.name); return '<div class="empty">Cargando partidas de la OT…</div>'; }
  D.cs = D.cs || {}; if (!D.cs[o.name]) { cargarCurva(o.name); return '<div class="empty">Cargando la curva S…</div>'; }
  const Z = csSerie(o); const editable = MODE === 'PMO';
  if (!Z.E.length) return '<div class="msg b">Esta OT no tiene partidas con APU: su avance se controla por mes o en su OT hija.</div>';
  let h = '<div class="sub">La PMO carga el <b>programa</b> (inicio y fin de cada partida). La línea base reparte cada partida de forma lineal entre su inicio y su fin. El avance real sale del avance semanal que registra campo; el costo real, del tareo y de los materiales consumidos en las partidas con APU. Avance físico pesado por HH META; económico por monto META.</div>';
  if (Z.sem.length) {
    let ic = -1; Z.sem.forEach((w, i) => { if (w.d <= avLunes()) ic = i; }); const w = Z.sem[ic];
    if (w) { const spi = w.pv > 0 ? w.ev / w.pv : null, cpi = w.ac > 0 ? w.ev / w.ac : null; const kc = (v) => v == null ? '<b>—</b>' : '<b class="' + (v < 0.95 ? 'trd' : '') + '">' + fmt(v, 2) + '</b>';
      h += '<div class="kpis"><div class="kpi"><span>Avance físico</span><b>' + fmt(w.rf, 1) + ' %</b><small>programado ' + fmt(w.plf, 1) + ' %</small></div><div class="kpi"><span>Valor ganado (EV)</span><b>' + fmt(w.ev) + '</b><small>planificado (PV) ' + fmt(w.pv) + '</small></div><div class="kpi"><span>Índice de cronograma (SPI)</span>' + kc(spi) + '<small>EV ÷ PV · menor que 1 = atraso</small></div><div class="kpi"><span>Índice de costo (CPI)</span>' + kc(cpi) + '<small>EV ÷ costo real ' + fmt(w.ac) + '</small></div></div>'; }
    else h += '<div class="msg b">El programa todavía no empieza: la curva real aparecerá desde la primera semana.</div>';
    h += '<h2>Curva S de avance físico</h2>' + csSvg(Z.sem, [{ k: 'plf', c: '#64748b', dash: 1, n: 'Programado (línea base)' }, { k: 'rf', c: '#2563eb', n: 'Real (avance semanal)' }], 100, true);
    const ym = Math.max(Z.pm, ...Z.sem.map((x) => N(x.ac))) * 1.05 || 1;
    h += '<h2>Curva S económica (valor ganado)</h2>' + csSvg(Z.sem, [{ k: 'pv', c: '#64748b', dash: 1, n: 'Valor planificado (PV)' }, { k: 'ev', c: '#16a34a', n: 'Valor ganado (EV)' }, { k: 'ac', c: '#dc2626', n: 'Costo real (AC)' }], ym, false);
    h += '<details><summary class="sub" style="cursor:pointer">Ver la tabla semana por semana</summary><div class="tw"><table><thead><tr><th>Semana</th><th class="n">Físico programado</th><th class="n">Físico real</th><th class="n">PV</th><th class="n">EV</th><th class="n">Costo real</th></tr></thead><tbody>' + Z.sem.map((x) => '<tr><td>' + esc(frappe.datetime.str_to_user(x.d)) + '</td><td class="n">' + fmt(x.plf, 1) + ' %</td><td class="n">' + (x.rf == null ? '—' : fmt(x.rf, 1) + ' %') + '</td><td class="n">' + fmt(x.pv) + '</td><td class="n">' + (x.ev == null ? '—' : fmt(x.ev)) + '</td><td class="n">' + (x.ac == null ? '—' : fmt(x.ac)) + '</td></tr>').join('') + '</tbody></table></div></details>';
  } else h += '<div class="msg b">' + (editable ? 'Carga el inicio y el fin de cada partida para generar la curva S.' : 'La PMO todavía no carga el programa de esta OT: sin programa no hay curva S.') + '</div>';
  h += '<h2>Programa por partida</h2><div class="tw"><table><thead><tr><th>Clave</th><th>Partida</th><th class="n">HH META</th><th class="n">Monto META</th><th>Inicio</th><th>Fin</th><th class="n">Días</th><th class="n">Avance real</th></tr></thead><tbody>' + Z.E.map((p) => '<tr><td class="mono">' + esc(p.clave) + '</td><td>' + esc(p.descripcion) + '</td><td class="n">' + (p.hh_meta ? fmt(p.hh_meta, 1) : '—') + '</td><td class="n">' + fmt(p.monto_meta) + '</td>' +
    (editable ? '<td><input type="date" data-csi="' + esc(p.name) + '" value="' + esc(p.fecha_inicio_plan || '') + '"></td><td><input type="date" data-csf="' + esc(p.name) + '" value="' + esc(p.fecha_fin_plan || '') + '"></td>' : '<td>' + esc(p.fecha_inicio_plan ? frappe.datetime.str_to_user(p.fecha_inicio_plan) : '—') + '</td><td>' + esc(p.fecha_fin_plan ? frappe.datetime.str_to_user(p.fecha_fin_plan) : '—') + '</td>') +
    '<td class="n">' + (p.fecha_inicio_plan && p.fecha_fin_plan ? csDias(p.fecha_inicio_plan, p.fecha_fin_plan) + 1 : '—') + '</td><td class="n">' + fmt(p.pct_avance, 1) + ' %</td></tr>').join('') + '</tbody></table></div>';
  if (editable) h += '<div class="row"><button class="btn pri" data-a="guardarprograma">Guardar el programa</button><span class="sub" style="align-self:center">La curva se redibuja al cambiar las fechas; se guarda con el botón.</span></div>';
  return h;
}
async function guardarPrograma(o) {
  const C = S.csp || {}; const err = []; const E = (D.pot[o.name] || []).filter((p) => C[p.name]);
  E.forEach((p) => { const v = Object.assign({}, p, C[p.name]); if (!v.fecha_inicio_plan !== !v.fecha_fin_plan) err.push(p.clave + ': pon inicio y fin.'); else if (v.fecha_inicio_plan && v.fecha_fin_plan < v.fecha_inicio_plan) err.push(p.clave + ': el fin es antes del inicio.'); });
  if (!E.length) { frappe.show_alert({ message: 'No hay cambios en el programa', indicator: 'blue' }); return; }
  if (err.length) { frappe.msgprint({ title: 'Revisa el programa', indicator: 'orange', message: err.join('<br>') }); return; }
  S.busy = true;
  try { for (const p of E) await call('frappe.client.set_value', { doctype: 'Partida de OT', name: p.name, fieldname: { fecha_inicio_plan: C[p.name].fecha_inicio_plan !== undefined ? C[p.name].fecha_inicio_plan || null : p.fecha_inicio_plan, fecha_fin_plan: C[p.name].fecha_fin_plan !== undefined ? C[p.name].fecha_fin_plan || null : p.fecha_fin_plan } });
    S.csp = {}; delete D.pot[o.name]; frappe.show_alert({ message: 'Programa guardado (' + E.length + ' partidas)', indicator: 'green' }); }
  catch (e) { console.error(e); frappe.msgprint('No se pudo guardar el programa: ' + esc(e.message || e)); }
  S.busy = false; render();
}
host.addEventListener('change', (ev) => { const t = ev.target; if (!t.dataset || !(t.dataset.csi || t.dataset.csf) || MODE !== 'PMO') return; S.csp = S.csp || {}; const k = t.dataset.csi || t.dataset.csf; const c = S.csp[k] = S.csp[k] || {}; c[t.dataset.csi ? 'fecha_inicio_plan' : 'fecha_fin_plan'] = t.value; render(); });
host.addEventListener('click', (ev) => { const t = ev.target.closest('[data-a="guardarprograma"]'); if (!t || S.busy || MODE !== 'PMO') return; guardarPrograma(D.ots.find((x) => x.name === S.ot) || {}); });

function vObra(o) {
  if (!D.pot[o.name]) { cargarObra(o.name); return '<div class="empty">Cargando partidas de la OT…</div>'; }
  if (!D.ej[o.name]) cargarEjec(o.name);
  const L = D.pot[o.name]; const E = ej(o.name);
  if (!L.length) return '<div class="msg b">Esta OT todavía no tiene sus partidas y artículos. Se copian de la propuesta cuando Comercial la envía a Proyectos.</div>';
  const TIPO = { 'APU': 'APU', 'Sin APU': 'Sin APU · por mes', 'Encargo a OT hija': 'Encargo a hija', 'Proporcional': 'Proporcional' };
  let h = '<div class="sub">' + L.length + ' partidas copiadas de la propuesta ' + esc(o.metasil_propuesta || '') + '. Toca una partida para ver sus artículos y pedir lo que necesitas.</div>';
  h += '<div class="tw"><table><thead><tr><th>Clave</th><th>Partida</th><th>Tipo</th><th>Und</th><th class="n">Metrado</th><th class="n">PU META</th><th class="n">Monto META</th><th class="n">HH META</th><th class="n">Avance</th></tr></thead><tbody>' +
    L.map((p) => '<tr class="pick' + (S.pot === p.name ? ' sel' : '') + '" data-pot="' + esc(p.name) + '"><td class="mono">' + esc(p.clave) + '</td><td>' + esc(p.descripcion) + (p.codigo_cliente ? '<small>' + esc(p.codigo_cliente) + '</small>' : '') + '</td><td><span class="st gy">' + esc(TIPO[p.tipo] || p.tipo) + '</span>' + ((E.nop[p.name] || []).length ? '<small><span class="st am">' + E.nop[p.name].length + ' no previsto(s)</span></small>' : '') + '</td><td>' + esc(p.und || '') + '</td><td class="n">' + fmt(p.metrado, 2) + '</td><td class="n">' + fmt(p.pu_meta) + '</td><td class="n">' + fmt(p.monto_meta) + '</td><td class="n">' + (p.hh_meta ? fmt(p.hh_meta, 1) : '—') + '</td><td class="n">' + fmt(p.pct_avance, 0) + ' %</td></tr>').join('') +
    '</tbody><tfoot><tr><td colspan="6"><b>Total</b></td><td class="n"><b>' + fmt(L.reduce((t, p) => t + N(p.monto_meta), 0)) + '</b></td><td class="n"><b>' + fmt(L.reduce((t, p) => t + N(p.hh_meta), 0), 1) + '</b></td><td></td></tr></tfoot></table></div>';
  const p = L.find((x) => x.name === S.pot);
  if (!p) return h;
  h += '<h2 id="pr-arts">Artículos de ' + esc(p.clave) + ' · ' + esc(p.descripcion) + '</h2>';
  const A = D.art[p.name];
  if (!A) { cargarArt(p.name); return h + '<div class="empty">Cargando artículos…</div>'; }
  if (!A.length) return h + '<div class="sub">Esta partida no tiene artículos: ' + (p.tipo === 'Encargo a OT hija' ? 'la ejecuta su OT hija con su propio presupuesto.' : 'es un monto global.') + '</div>';
  h += '<div class="sub">Escribe la cantidad a pedir y presiona «Crear requerimiento». Si pides más que el saldo, el requerimiento queda retenido hasta que la PMO lo apruebe. La mano de obra no se pide: se carga con el tareo.</div>';
  h += '<div class="tw"><table><thead><tr><th>Recurso</th><th>Denominación</th><th>Und</th><th class="n">META</th><th class="n">Precio</th><th class="n">Monto META</th><th class="n">Pedido</th><th class="n">Comprado</th><th class="n">Consumido</th><th class="n">Saldo</th><th>Pedir</th></tr></thead><tbody>' +
    A.map((a) => { const ped = N(E.ped[a.name]); const sal = N(a.cantidad_meta) - ped; const q = S.pedir[a.name] || '';
      return '<tr><td class="mono">' + esc(a.recurso || '') + '</td><td>' + esc(a.denominacion) + (E.pend[a.name] ? ' <span class="st am">Espera PMO</span>' : '') + '</td><td>' + esc(a.und || '') + '</td><td class="n">' + fmt(a.cantidad_meta, 2) + '</td><td class="n">' + fmt(a.precio_meta, 4) + '</td><td class="n">' + fmt(a.monto_meta) + '</td><td class="n">' + fmt(ped, 2) + '</td><td class="n">' + fmt(E.com[a.name], 2) + '</td><td class="n">' + fmt(E.con[a.name], 2) + '</td><td class="n ' + (sal < 0 ? 'trd' : '') + '">' + fmt(sal, 2) + '</td><td>' +
        (pedible(a) ? '<input class="inp" style="width:90px;min-height:32px" type="number" min="0" step="any" data-pq="' + esc(a.name) + '" value="' + esc(q) + '"' + (N(q) > sal ? ' title="Pasa el saldo: irá a aprobación de la PMO"' : '') + '>' : '<small>' + (esMO(a) ? 'Por tareo' : '—') + '</small>') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  h += '<div class="row"><button class="btn pri" data-a="crearmr">Crear requerimiento con lo marcado</button><button class="btn" data-a="noprev">+ Artículo no previsto</button><button class="btn" data-a="verreq">Ver requerimientos de la OT</button></div>';
  const nop = E.nop[p.name] || [];
  if (nop.length) h += '<h2>No previstos pedidos en esta partida</h2><div class="tw"><table><thead><tr><th>Requerimiento</th><th>Artículo</th><th class="n">Cantidad</th><th>Estado</th></tr></thead><tbody>' + nop.map((x) => '<tr><td class="mono">' + esc(x.parent) + '</td><td>' + esc(x.item_code) + ' · ' + esc(x.item_name || '') + '</td><td class="n">' + fmt(x.qty, 2) + ' ' + esc(x.uom || '') + '</td><td><span class="st am">' + esc(x.estado) + '</span></td></tr>').join('') + '</tbody></table></div>';
  return h;
}
async function cargarObra(ot) { if (D.cargando) return; D.cargando = true; try { D.pot[ot] = await list('Partida de OT', { filters: { ot: ot }, fields: ['name', 'clave', 'tipo', 'descripcion', 'codigo_cliente', 'und', 'metrado', 'pu_meta', 'monto_meta', 'hh_meta', 'pct_avance', 'item_ot', 'fase', 'fecha_inicio_plan', 'fecha_fin_plan'], order_by: 'clave asc' }); } catch (e) { D.pot[ot] = []; } D.cargando = false; render(); }
async function cargarArt(p) { if (D.cargando) return; D.cargando = true; try { D.art[p] = await list('Articulo de OT', { filters: { partida_ot: p }, fields: ['name', 'recurso', 'denominacion', 'und', 'cantidad_meta', 'precio_meta', 'monto_meta', 'es_mano_obra', 'partida_control', 'no_previsto'], order_by: 'monto_meta desc' }); } catch (e) { D.art[p] = []; } D.cargando = false; render(); }
const hoyMas = (d) => frappe.datetime.add_days(frappe.datetime.get_today(), d);
async function nuevoMR(ot, lineas, extra) {
  const codes = [...new Set(lineas.map((l) => l.item_code))];
  const um = {}; (await list('Item', { filters: [['name', 'in', codes]], fields: ['name', 'stock_uom'] })).forEach((x) => um[x.name] = x.stock_uom);
  const doc = Object.assign({ doctype: 'Material Request', material_request_type: 'Purchase', transaction_date: frappe.datetime.get_today(), schedule_date: hoyMas(7), set_warehouse: ALMACEN, metasil_ot: ot,
    items: lineas.map((l) => Object.assign({ schedule_date: hoyMas(7), warehouse: ALMACEN, project: ot, uom: um[l.item_code], stock_uom: um[l.item_code], conversion_factor: 1 }, l)) }, extra || {});
  return await call('frappe.client.insert', { doc: doc });
}
async function crearMR(o) {
  if (o.metasil_estado_pmo !== 'Recibida por PMO') { frappe.msgprint('Esta OT todavía no tiene acta de apertura firmada. Antes del acta no se compra ni se moviliza (MS-PMO-PR-03 §4.1).'); return; }
  const p = (D.pot[o.name] || []).find((x) => x.name === S.pot); const A = D.art[S.pot] || []; const E = ej(o.name);
  const sel = A.filter((a) => N(S.pedir[a.name]) > 0 && pedible(a));
  if (!sel.length) { frappe.msgprint('Escribe la cantidad a pedir en al menos un artículo.'); return; }
  const lineas = sel.map((a) => ({ item_code: a.recurso, qty: N(S.pedir[a.name]), item_ot: p.item_ot || null, fase_de_ejecucion: p.fase || null, partida_de_control: a.partida_control || null, partida_ot: p.name, articulo_ot: a.name }));
  // Saldo por partida de control × fase = META − comprometido (OC) − mano de obra − lo pedido que aún no se compra, en la moneda del META
  const sg = seguimiento(o); const BK = {};
  const bk = (fase, part) => { const k = (part || '') + '|' + (fase || ''); return BK[k] || (BK[k] = { k: k, fase: fase, partida: part, meta: 0, cont: 0, saldo: 0, pend: 0, pide: 0, arts: [] }); };
  sg.lineas.forEach((x) => { const b = bk(x.fase, x.partida); b.meta += N(x.meta); b.cont += N(x.cont); b.saldo += N(x.saldo); });
  let todos = []; try { todos = await list('Articulo de OT', { filters: { ot: o.name }, fields: ['name', 'partida_ot', 'partida_control', 'precio_meta'] }); } catch (e) { todos = []; }
  const faseDe = {}; (D.pot[o.name] || []).forEach((x) => faseDe[x.name] = x.fase);
  todos.forEach((a) => { const pend = Math.max(0, N(E.ped[a.name]) - N(E.com[a.name])); if (pend > 0) bk(faseDe[a.partida_ot], a.partida_control).pend += pend * N(a.precio_meta); });
  sel.forEach((a) => { const b = bk(p.fase, a.partida_control); b.pide += N(S.pedir[a.name]) * N(a.precio_meta); b.arts.push(a); });
  const exc = Object.values(BK).filter((b) => b.pide > 0 && b.pide > b.saldo - b.pend + 0.005);
  const sobre = [].concat(...exc.map((b) => b.arts));
  const hacer = async (sust) => {
    S.busy = true;
    try {
      const mr = await nuevoMR(o.name, lineas, sobre.length ? { metasil_aprobacion_pmo: 'Pendiente', metasil_sustento: sust } : {});
      if (!sobre.length) await call('frappe.client.submit', { doc: mr });
      S.pedir = {}; D.ej[o.name] = null;
      if (sobre.length) D.pend = (D.pend || []).concat([{ name: mr.name, metasil_ot: o.name, transaction_date: mr.transaction_date, metasil_sustento: sust, owner: frappe.session.user }]);
      frappe.msgprint({ title: 'Requerimiento ' + mr.name, indicator: sobre.length ? 'orange' : 'green', message: sobre.length ? 'Quedó retenido hasta que la PMO lo apruebe: pasa el saldo del META de ' + exc.length + ' partida(s) de control en su fase.' : 'Enviado a Compras con ' + lineas.length + ' artículo(s), cargados a la partida ' + esc(p.clave) + '.' });
    } catch (e) { frappe.msgprint('No se pudo crear el requerimiento: ' + esc((e && e.message) || e)); }
    S.busy = false; render();
  };
  if (sobre.length) frappe.prompt([{ fieldname: 'html', fieldtype: 'HTML', options: '<p>El pedido pasa el saldo del META de su <b>partida de control en esa fase</b> y necesita aprobación de la PMO:</p><ul>' + exc.map((b) => '<li><b>' + esc(nomPartida(b.partida)) + ' · fase ' + esc(nomFase(b.fase)) + '</b>: pides ' + sg.mon + ' ' + fmt(b.pide, 2) + ', disponible ' + sg.mon + ' ' + fmt(Math.max(0, b.saldo - b.pend), 2) + ' (META ' + fmt(b.meta, 2) + (b.cont ? ' + contingencia ' + fmt(b.cont, 2) : '') + ', ya comprometido o pedido ' + fmt(b.meta + b.cont - b.saldo + b.pend, 2) + ')<br><small>' + b.arts.map((a) => esc(a.denominacion) + ' × ' + fmt(S.pedir[a.name], 2)).join(' · ') + '</small></li>').join('') + '</ul>' }, { fieldname: 'sust', fieldtype: 'Small Text', label: 'Sustento para la PMO', reqd: 1 }], (v) => hacer(v.sust), 'Requerimiento sobre el saldo', 'Enviar a la PMO');
  else hacer('');
}
function noPrevisto(o) {
  if (o.metasil_estado_pmo !== 'Recibida por PMO') { frappe.msgprint('Esta OT todavía no tiene acta de apertura firmada. Antes del acta no se compra ni se moviliza (MS-PMO-PR-03 §4.1).'); return; }
  const p = (D.pot[o.name] || []).find((x) => x.name === S.pot);
  frappe.prompt([{ fieldname: 'item', fieldtype: 'Link', options: 'Item', label: 'Artículo del catálogo', reqd: 1 }, { fieldname: 'qty', fieldtype: 'Float', label: 'Cantidad', reqd: 1 }], async (v) => {
    S.busy = true;
    try {
      const it = await call('frappe.client.get_value', { doctype: 'Item', filters: { name: v.item }, fieldname: ['metasil_partida_control'] });
      const mr = await nuevoMR(o.name, [{ item_code: v.item, qty: v.qty, item_ot: p.item_ot || null, fase_de_ejecucion: p.fase || null, partida_de_control: (it && it.metasil_partida_control) || null, partida_ot: p.name, metasil_no_previsto: 1 }]);
      await call('frappe.client.submit', { doc: mr });
      D.ej[o.name] = null;
      frappe.msgprint({ title: 'Requerimiento ' + mr.name, indicator: 'green', message: 'Artículo no previsto pedido y cargado a la partida ' + esc(p.clave) + '. La PMO lo verá marcado como no previsto.' });
    } catch (e) { frappe.msgprint('No se pudo crear el requerimiento: ' + esc((e && e.message) || e)); }
    S.busy = false; render();
  }, 'No previsto en ' + p.clave, 'Pedir');
}

// ---------- resultado por línea de negocio (MS-GG-PO-13 §7 · MS-PMO-PR-03 §11 · MS-GG-MA-01 §18) ----------
function vResultado() {
  const LN = ['Proyectos y operación de plantas', 'Ingeniería', 'Fabricación metalmecánica', 'Investigaciones metalúrgicas'];
  const LDE = { 'PROY-SA': LN[0], 'PROY-PU': LN[0], 'OPE': LN[0], ING: LN[1], FAB: LN[2], INV: LN[3] };
  const usd = (v, o) => { const m = D.metas[o.name]; return m && sym(m.moneda) === 'S/' ? v / (D.tc[o.metasil_propuesta] || 1) : v; };
  const VA = {}, VAm = {}; (D.enc || []).forEach((e) => { if (e.ot_hija) { VA[e.ot_hija] = N(e.monto_meta); VAm[e.ot] = (VAm[e.ot] || 0) + N(e.monto_meta); } });
  const F = D.ots.filter((o) => D.metas[o.name]).map((o) => {
    const s = seguimiento(o); const hija = o.metasil_tipo_ot === 'Hija'; const P = (D.prop || {})[o.metasil_propuesta] || {};
    const va = hija ? N(VA[o.name]) : N(VAm[o.name]);
    const r = { o: o, hija: hija, linea: o.metasil_linea_negocio || LDE[o.metasil_linea] || 'Sin línea',
      ingreso: hija ? va : N(P.precio_final) + N((D.ocv || {})[o.name]), abs: hija ? 0 : N(P.absorcion),
      base: s.t.meta + s.t.cont, real: s.t.com + s.t.mo + (hija ? 0 : va), va: va };
    r.proy = Math.max(r.base, r.real); r.res = r.ingreso - r.abs - r.proy;
    ['ingreso', 'abs', 'base', 'real', 'proy', 'va', 'res'].forEach((k) => { r[k] = usd(r[k], o); });
    return r;
  });
  const Lg = {}; F.forEach((r) => { const g = Lg[r.linea] || (Lg[r.linea] = { linea: r.linea, n: 0, ext: 0, int: 0, abs: 0, proy: 0, res: 0 }); g.n++; if (r.hija) g.int += r.ingreso; else g.ext += r.ingreso; g.abs += r.abs; g.proy += r.proy; g.res += r.res; });
  const lineas = LN.concat(Object.keys(Lg).filter((k) => !LN.includes(k))).filter((k) => Lg[k]).map((k) => Lg[k]);
  const madres = F.filter((r) => !r.hija), hijas = F.filter((r) => r.hija);
  const C = { ing: madres.reduce((t, r) => t + r.ingreso, 0), abs: madres.reduce((t, r) => t + r.abs, 0), costo: madres.reduce((t, r) => t + r.proy - r.va, 0) + hijas.reduce((t, r) => t + r.proy, 0) };
  C.res = C.ing - C.abs - C.costo; const sumL = lineas.reduce((t, g) => t + g.res, 0); const dif = sumL - C.res;
  const pc = (a, b) => b ? fmt(a / b * 100, 1) + ' %' : '—';
  let h = head('Resultado por línea de negocio', 'Cada OT con su resultado y cada línea con el suyo. La OT madre carga el <b>valor asignado</b> a sus hijas; cada hija carga su costo real y recibe ese valor como ingreso interno. Al consolidar se elimina lo interno (MS-GG-PO-13 §7). Cifras en US$.', '<button class="btn" data-a="recargar">Actualizar</button>');
  h += '<div class="kpis"><div class="kpi"><span>Ingreso externo</span><b>' + fmt(C.ing) + '</b><small>venta a clientes + órdenes de cambio</small></div><div class="kpi"><span>Costo real de METASIL</span><b>' + fmt(C.costo) + '</b><small>proyectado al cierre, sin encargos internos</small></div><div class="kpi"><span>Absorción de estructura</span><b>' + fmt(C.abs) + '</b><small>solo sobre venta externa</small></div><div class="kpi"><span>Resultado consolidado</span><b class="' + (C.res < 0 ? 'trd' : '') + '">' + fmt(C.res) + '</b><small>' + pc(C.res, C.ing) + ' de la venta</small></div></div>';
  h += '<div class="msg ' + (Math.abs(dif) < 0.5 ? 'g' : 'r') + '"><b>Comprobación:</b> suma de las líneas ' + fmt(sumL) + ' − consolidado ' + fmt(C.res) + ' = <b>' + fmt(dif) + '</b>' + (Math.abs(dif) < 0.5 ? ' · cierra, no hay doble conteo.' : ' · no cierra: hay una OT interna sin marcar o un encargo cargado dos veces (MS-PMO-PR-03 §12).') + '</div>';
  h += '<h2>Por línea de negocio</h2><div class="tw"><table><thead><tr><th>Línea</th><th class="n">OT</th><th class="n">Ingreso externo</th><th class="n">Ingreso interno</th><th class="n">Costo proyectado</th><th class="n">Absorción</th><th class="n">Resultado</th><th class="n">Margen</th></tr></thead><tbody>' +
    lineas.map((g) => '<tr><td><b>' + esc(g.linea) + '</b></td><td class="n">' + g.n + '</td><td class="n">' + fmt(g.ext) + '</td><td class="n">' + fmt(g.int) + '</td><td class="n">' + fmt(g.proy) + '</td><td class="n">' + fmt(g.abs) + '</td><td class="n ' + (g.res < 0 ? 'trd' : '') + '"><b>' + fmt(g.res) + '</b></td><td class="n">' + pc(g.res, g.ext + g.int) + '</td></tr>').join('') +
    '</tbody><tfoot><tr><td><b>Suma de las líneas</b></td><td class="n">' + F.length + '</td><td class="n"><b>' + fmt(lineas.reduce((t, g) => t + g.ext, 0)) + '</b></td><td class="n"><b>' + fmt(lineas.reduce((t, g) => t + g.int, 0)) + '</b></td><td class="n"><b>' + fmt(lineas.reduce((t, g) => t + g.proy, 0)) + '</b></td><td class="n"><b>' + fmt(C.abs) + '</b></td><td class="n"><b>' + fmt(sumL) + '</b></td><td></td></tr></tfoot></table></div>';
  const orden = []; madres.forEach((m) => { orden.push(m); hijas.filter((x) => x.o.metasil_ot_madre === m.o.name).forEach((x) => orden.push(x)); }); hijas.filter((x) => !orden.includes(x)).forEach((x) => orden.push(x));
  h += '<h2>Por orden de trabajo</h2><div class="sub">Costo proyectado = el mayor entre la línea base (con la contingencia consumida) y el costo real comprometido a la fecha (órdenes de compra, mano de obra y, en la madre, el valor asignado a sus hijas).</div><div class="tw"><table><thead><tr><th>OT</th><th>Línea</th><th>Venta</th><th class="n">Ingreso</th><th class="n">Línea base</th><th class="n">Real a la fecha</th><th class="n">Costo proyectado</th><th class="n">Absorción</th><th class="n">Resultado</th><th class="n">Margen</th></tr></thead><tbody>' +
    orden.map((r) => '<tr' + (r.hija ? ' style="background:#FAFBFC"' : '') + '><td>' + (r.hija ? '&nbsp;&nbsp;↳ ' : '') + '<a data-ot="' + esc(r.o.name) + '"><b>' + esc(r.o.project_name || r.o.name) + '</b></a></td><td>' + esc(r.linea) + '</td><td>' + (r.hija ? 'INTERNA' : 'EXTERNA') + '</td><td class="n">' + fmt(r.ingreso) + '</td><td class="n">' + fmt(r.base) + '</td><td class="n">' + fmt(r.real) + '</td><td class="n">' + fmt(r.proy) + '</td><td class="n">' + fmt(r.abs) + '</td><td class="n ' + (r.res < 0 ? 'trd' : '') + '"><b>' + fmt(r.res) + '</b></td><td class="n">' + pc(r.res, r.ingreso) + '</td></tr>').join('') + '</tbody></table></div>';
  return shell(h);
}
// ---------- aprobaciones de la PMO ----------
function vAprob() {
  const L = D.pend || [];
  let h = head('Aprobaciones PMO', 'Requerimientos que pasan el saldo del META de su partida de control en esa fase. Al aprobar se envían a Compras; al rechazar no se compran.', '<button class="btn" data-a="recargar">Actualizar</button>');
  if (!L.length) return shell(h + '<div class="empty">No hay requerimientos esperando a la PMO.</div>');
  h += '<div class="tw"><table><thead><tr><th>Requerimiento</th><th>OT</th><th>Fecha</th><th>Pedido por</th><th>Sustento</th><th></th></tr></thead><tbody>' +
    L.map((m) => '<tr><td class="mono"><a data-a="abrirmr" data-mr="' + esc(m.name) + '">' + esc(m.name) + '</a></td><td>' + esc(otNombre(m.metasil_ot)) + '</td><td>' + fdate(m.transaction_date) + '</td><td>' + esc(m.owner) + '</td><td>' + esc(m.metasil_sustento || '') + '</td><td>' + (PUEDE_PMO ? '<div class="row"><button class="btn ok" data-a="aprobmr" data-mr="' + esc(m.name) + '">Aprobar</button><button class="btn bad" data-a="rechmr" data-mr="' + esc(m.name) + '">Rechazar</button></div>' : '<small>Solo la PMO decide</small>') + '</td></tr>').join('') + '</tbody></table></div>';
  return shell(h);
}
async function decidirMR(name, ok) {
  const run = async (motivo) => {
    S.busy = true;
    try {
      await call('frappe.client.set_value', { doctype: 'Material Request', name: name, fieldname: { metasil_aprobacion_pmo: ok ? 'Aprobada' : 'Rechazada', metasil_aprobado_pmo_por: (frappe.session.user_fullname || frappe.session.user) + (motivo ? ' · ' + motivo : '') } });
      if (ok) await call('frappe.client.submit', { doc: await call('frappe.client.get', { doctype: 'Material Request', name: name }) });
      D.pend = (D.pend || []).filter((m) => m.name !== name); D.ej = {};
      frappe.show_alert({ message: ok ? 'Aprobado: enviado a Compras' : 'Rechazado', indicator: ok ? 'green' : 'orange' }, 5);
    } catch (e) { frappe.msgprint('No se pudo guardar: ' + esc((e && e.message) || e)); }
    S.busy = false; render();
  };
  if (ok) frappe.confirm('¿Aprobar <b>' + esc(name) + '</b> y enviarlo a Compras?', () => run(''));
  else frappe.prompt([{ fieldname: 'm', fieldtype: 'Data', label: 'Motivo', reqd: 1 }], (v) => run(v.m), 'Rechazar ' + name, 'Rechazar');
}
// ========== Libro de Control de la OT (MS-PMO-PR-02-F-02) · 2026-11-17 ==========
// Control por fase y por partida al corte vigente: PV por forma de curva, EV por avance, AC, comprometido, EAC,
// resultado proyectado, índices, semáforo y productividad. Validado contra el caso Romina (prueba P9).
const LB_UMB = { verde: 0.95, rojo: 0.9, alertaCont: 0.5 };
const LB_CLAVES = { 'PROY-SA': { min: 0.06, p5: '5.04' }, 'PROY-PU': { min: 0.05, p5: '5.04' }, OPE: { min: 0.15, p5: '5.04' }, ING: { min: 0.12, p5: '5.01' }, FAB: { min: 0.07, p5: '5.02' }, INV: { min: 0.15, p5: '5.03' } };
const LB_GESTION = { 'PROY-08': 1, 'FAB-11': 1, 'ING-01': 1, 'INV-01': 1, 'OPE-02': 1, 'OPE-03': 1, 'OPE-04': 1, 'OPE-05': 1, 'OPE-06': 1, 'OPE-07': 1, 'OPE-08': 1 };
const LB_BT = String.fromCharCode(96); const lbCH = (t, f) => LB_BT + 'tab' + t + LB_BT + '.' + f;
const lbPK = (x) => { x = String(x || '').trim(); return /^\d{4}$/.test(x) ? x.charAt(0) + '.' + x.slice(2) : x; };
const lbf = (n, d) => (n === null || n === undefined || !isFinite(n)) ? '—' : (+n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const lbp = (n, d) => (n === null || n === undefined || !isFinite(n)) ? '—' : (n * 100).toFixed(d == null ? 1 : d) + ' %';
const lbd = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : s; };
const lbSemTag = (s) => s ? '<span class="tag" style="background:' + (s === 'VERDE' ? '#E7F4EC;color:#1F5F3D' : s === 'AMARILLO' ? '#FFF4E5;color:#8A4B0B' : '#FDECEC;color:#B42318') + ';font-weight:600">' + s + '</span>' : '<span class="sub">—</span>';
const LB = { ot: null, tab: 'resumen', J: null, corteN: null, corteSel: null, busy: false, err: '', ed: {} };
const LB_PUEDE_CRON = MODE === 'PMO';
const LB_N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const lbDia = (s) => { if (!s) return null; const p = String(s).slice(0, 10).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; };
const lbFecha = (d) => { const t = new Date(d * 86400000); return t.toISOString().slice(0, 10); };
function lbForma(forma, x) { const f = String(forma || 'Lineal').toLowerCase(); if (f === 's') return x * x * (3 - 2 * x); if (f.indexOf('front') === 0) return 1 - (1 - x) * (1 - x); if (f === 'final') return x * x; return x; }
function lbPV(fa, bac, fecha) { const i = lbDia(fa.inicio), f = lbDia(fa.fin), t = lbDia(fecha); if (i == null || f == null || t == null || f < i) return 0; const x = Math.min(1, Math.max(0, (t - i + 1) / (f - i + 1))); return bac * lbForma(fa.forma, x); }
function lbSemaforo(v, u) { if (v === null || v === undefined || !isFinite(v)) return ''; return v >= u.verde ? 'VERDE' : v >= u.rojo ? 'AMARILLO' : 'ROJO'; }
function lbPeor(a, b) { const o = { '': 0, VERDE: 1, AMARILLO: 2, ROJO: 3 }; return (o[a] || 0) >= (o[b] || 0) ? a : b; }
function lbNivel(v) { return v < 50000 ? 'Básico' : v <= 500000 ? 'Estándar' : 'Completo'; }
// Presupuesto vigente por fase (línea base + cambios aprobados + contingencia autorizada), como en calcLibro
function lbBacFase(J) { const b = {}; const add = (f, m) => { b[f] = (b[f] || 0) + LB_N(m); }; (J.lb || []).forEach((r) => add(r.fase, r.monto)); (J.cambios || []).filter((c) => c.estado === 'Aprobada').forEach((c) => add(c.fase, c.costo)); (J.cont || []).filter((c) => c.estado === 'Autorizada').forEach((c) => add(c.fase, c.monto)); return b; }
// Avance ganado de una hija a una fecha: el de su último corte registrado (no «Programado») con fecha <= la fecha
function lbEvHija(h, fecha) { let ev = 0; (h.curva || []).forEach((k) => { if (k.fecha && fecha && k.fecha <= fecha) ev = k.ev; }); return ev; }
// Parte de una fase de la madre que viene de sus hijas: {valor, ev (monto ganado), bac, resto}
function lbHijasEnFase(J, fase, fecha, bacF) { const hs = (J.hijasFase || {})[fase]; if (!hs || !hs.length) return null; const valor = hs.reduce((s, h) => s + h.valor, 0); const ev = hs.reduce((s, h) => s + h.valor * lbEvHija(h, fecha), 0); const bac = (bacF || lbBacFase(J))[fase] || 0; return { hijas: hs, valor: valor, ev: ev, bac: bac, resto: Math.max(0, bac - valor), soloHijas: bac <= valor * 1.005 }; }
function lbAvances(J) { const out = []; const prev = {}; const prevM = {}; const bacF = lbBacFase(J); (J.cortes || []).forEach((c, k) => { const a = {}; (J.fases || []).forEach((fa) => { let v; const hj = lbHijasEnFase(J, fa.fase, c.fecha, bacF); if (hj) { let m; if (c.avance && c.avance[fa.fase] !== undefined && c.avance[fa.fase] !== null && c.avance[fa.fase] !== '') m = Math.min(1, Math.max(0, LB_N(c.avance[fa.fase]))); if (m === undefined) m = prevM[fa.fase] || 0; prevM[fa.fase] = m; const tot = hj.bac > 0 ? hj.bac : hj.valor; v = tot > 0 ? Math.min(1, Math.max(0, (hj.ev + (hj.soloHijas ? 0 : hj.resto * m)) / tot)) : 0; prev[fa.fase] = v; a[fa.fase] = v; return; } if (fa.medicion) { const acts = (J.medicion || []).filter((m) => m.fase === fa.fase && LB_N(m.total) > 0 && LB_N(m.peso) > 0); const sp = acts.reduce((s, m) => s + LB_N(m.peso), 0); if (sp > 0) { let num = 0, alguno = false; acts.forEach((m) => { let e = null; for (let n = k + 1; n >= 1; n--) { const q = m.ejec && m.ejec[String(n)]; if (q !== undefined && q !== null && q !== '') { e = LB_N(q); break; } } if (e !== null) alguno = true; num += LB_N(m.peso) * Math.min(1, (e || 0) / LB_N(m.total)); }); v = alguno ? Math.min(1, num / sp) : undefined; } } else if (c.avance && c.avance[fa.fase] !== undefined && c.avance[fa.fase] !== null && c.avance[fa.fase] !== '') v = Math.min(1, Math.max(0, LB_N(c.avance[fa.fase]))); if (v === undefined) v = prev[fa.fase] || 0; prev[fa.fase] = v; a[fa.fase] = v; }); out.push(a); }); return out; }

function calcLibro(J) {
  const u = Object.assign({ verde: 0.95, rojo: 0.9, alertaCont: 0.5 }, J.umb || {});
  const fasesOK = new Set((J.fases || []).map((f) => f.fase));
  const partOK = new Set(J.partidasValidas || []);
  const k = (p, f) => p + '|' + f;
  const vig = {}, lbase = {}, camb = {}, cont = {};
  const add = (m, p, f, v) => { const kk = k(p, f); m[kk] = (m[kk] || 0) + LB_N(v); };
  (J.lb || []).forEach((r) => { add(lbase, r.partida, r.fase, r.monto); add(vig, r.partida, r.fase, r.monto); });
  const cambiosAprob = (J.cambios || []).filter((c) => c.estado === 'Aprobada');
  cambiosAprob.forEach((c) => { add(camb, c.partida, c.fase, c.costo); add(vig, c.partida, c.fase, c.costo); });
  const contAut = (J.cont || []).filter((c) => c.estado === 'Autorizada');
  contAut.forEach((c) => { add(cont, c.partida, c.fase, c.monto); add(vig, c.partida, c.fase, c.monto); });
  const bacF = {}; let BAC = 0;
  Object.keys(vig).forEach((kk) => { const f = kk.split('|')[1]; bacF[f] = (bacF[f] || 0) + vig[kk]; BAC += vig[kk]; });
  const avs = lbAvances(J);
  const cortes = J.cortes || [];
  const nCorte = Math.min(Math.max(1, LB_N(J.corteN) || cortes.length), cortes.length);
  const corte = cortes[nCorte - 1] || null;
  const fCorte = corte ? corte.fecha : null, dCorte = lbDia(fCorte);
  const av = avs[nCorte - 1] || {};
  const hasta = (r) => dCorte != null && lbDia(r.fecha) != null && lbDia(r.fecha) <= dCorte;
  const HHP = { '1.01': 1, '1.02': 1, '1.03': 1 };
  const fases = (J.fases || []).map((fa) => {
    const bac = bacF[fa.fase] || 0, a = av[fa.fase] || 0;
    const pv = fCorte ? lbPV(fa, bac, fCorte) : 0, ev = bac * a;
    const ac = (J.costos || []).filter((r) => r.fase === fa.fase && hasta(r)).reduce((s, r) => s + LB_N(r.monto), 0);
    const com = (J.compr || []).filter((r) => r.fase === fa.fase).reduce((s, r) => s + LB_N(r.monto), 0);
    const cpi = ac ? ev / ac : null, spi = pv ? ev / pv : null;
    const hhReal = (J.costos || []).filter((r) => r.fase === fa.fase && HHP[r.partida] && hasta(r)).reduce((s, r) => s + LB_N(r.qty), 0);
    const hhG = LB_N(fa.hh) * a;
    let sem = ''; if (cpi !== null || spi !== null) sem = lbSemaforo(Math.min(cpi === null ? 9 : cpi, spi === null ? 9 : spi), u);
    return { fase: fa.fase, nombre: fa.nombre, pos: fa.pos, bac: bac, peso: BAC ? bac / BAC : 0, avance: a, pv: pv, ev: ev, ac: ac, com: com, saldo: bac - ac - com, cpi: cpi, spi: spi, sem: sem, hhMeta: LB_N(fa.hh), hhG: hhG, hhReal: hhReal, prod: hhReal && fa.hh ? hhG / hhReal : null, sinPresupuestoConGasto: bac === 0 && (ac + com) > 0 };
  });
  const acSinFase = (J.costos || []).filter((r) => hasta(r) && !fasesOK.has(r.fase)).reduce((s, r) => s + LB_N(r.monto), 0);
  const partSet = new Set(); Object.keys(vig).forEach((kk) => partSet.add(kk.split('|')[0]));
  (J.costos || []).forEach((r) => partOK.has(r.partida) && partSet.add(r.partida));
  (J.compr || []).forEach((r) => partOK.has(r.partida) && partSet.add(r.partida));
  const est = (corte && corte.estimados) || {};
  const sumP = (m, p) => Object.keys(m).filter((kk) => kk.split('|')[0] === p).reduce((s, kk) => s + m[kk], 0);
  const partidas = [...partSet].sort((a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); return pa[0] - pb[0] || pa[1] - pb[1]; }).map((p) => {
    const vg = sumP(vig, p);
    const com = (J.compr || []).filter((r) => r.partida === p).reduce((s, r) => s + LB_N(r.monto), 0);
    const eje = (J.costos || []).filter((r) => r.partida === p && hasta(r)).reduce((s, r) => s + LB_N(r.monto), 0);
    const saldo = vg - com - eje;
    let ev = 0; Object.keys(vig).forEach((kk) => { const [pp, f] = kk.split('|'); if (pp === p) ev += vig[kk] * (av[f] || 0); });
    const cpi = eje ? ev / eje : null;
    const tieneEst = est[p] !== undefined && est[p] !== null && est[p] !== '';
    const porComp = tieneEst ? LB_N(est[p]) : Math.max(0, saldo);
    const eac = eje + com + porComp;
    return { partida: p, lb: sumP(lbase, p), camb: sumP(camb, p), cont: sumP(cont, p), vig: vg, com: com, eje: eje, saldo: saldo, pctEje: vg ? eje / vg : null, ev: ev, cpi: cpi, estimado: tieneEst ? LB_N(est[p]) : null, eac: eac, desvio: vg - eac, exigeEstimado: cpi !== null && cpi < u.verde && !tieneEst, sinPresupuestoConGasto: vg === 0 && (com + eje) > 0 };
  });
  const costoPartInvalida = (J.costos || []).filter((r) => hasta(r) && !partOK.has(r.partida)).reduce((s, r) => s + LB_N(r.monto), 0);
  const PV = fases.reduce((s, f) => s + f.pv, 0), EV = fases.reduce((s, f) => s + f.ev, 0);
  const AC = (J.costos || []).filter(hasta).reduce((s, r) => s + LB_N(r.monto), 0);
  const COM = (J.compr || []).reduce((s, r) => s + LB_N(r.monto), 0);
  const CPI = AC ? EV / AC : null, SPI = PV ? EV / PV : null;
  const semCosto = lbSemaforo(CPI, u), semPlazo = lbSemaforo(SPI, u), semOT = lbPeor(semCosto, semPlazo);
  const ventaCamb = cambiosAprob.reduce((s, c) => s + LB_N(c.venta), 0), costoCamb = cambiosAprob.reduce((s, c) => s + LB_N(c.costo), 0);
  const contA = contAut.reduce((s, c) => s + LB_N(c.monto), 0);
  const ventaVig = LB_N(J.venta0) + ventaCamb;
  const absVig = LB_N(J.abs0) * (1 + (LB_N(J.venta0) ? ventaCamb / LB_N(J.venta0) : 0));
  const EAC = partidas.reduce((s, p) => s + p.eac, 0) + costoPartInvalida;
  const EACdes = CPI ? AC + (BAC - EV) / CPI : null;
  const resultado = ventaVig - EAC - absVig;
  const contDisp = LB_N(J.cont0) - contA;
  const iniOT = lbDia(J.inicio), finOT = lbDia(J.termino);
  const plazo = iniOT != null && finOT != null ? finOT - iniOT + 1 : null;
  const finCron = (J.fases || []).reduce((m, f) => Math.max(m, lbDia(f.fin) || 0), 0) || null;
  const hhG = fases.reduce((s, f) => s + f.hhG, 0), hhR = (J.costos || []).filter((r) => HHP[r.partida] && hasta(r)).reduce((s, r) => s + LB_N(r.qty), 0);
  const ventaUSD = Math.max(LB_N(J.venta0), ventaVig) / (J.moneda === 'S/' ? (LB_N(J.tc) || 1) : 1);
  const grupo5 = Object.keys(vig).filter((kk) => kk.charAt(0) === '5').reduce((s, kk) => s + vig[kk], 0);
  const curva = cortes.map((c, i) => { const a = avs[i] || {}; const d = lbDia(c.fecha); const pv = (J.fases || []).reduce((s, fa) => s + lbPV(fa, bacF[fa.fase] || 0, c.fecha), 0); const ev = (J.fases || []).reduce((s, fa) => s + (bacF[fa.fase] || 0) * (a[fa.fase] || 0), 0); const ac = i < nCorte ? (J.costos || []).filter((r) => lbDia(r.fecha) != null && lbDia(r.fecha) <= d).reduce((s, r) => s + LB_N(r.monto), 0) : null; return { n: c.n || i + 1, fecha: c.fecha, pv: pv, ev: i < nCorte ? ev : null, ac: ac, pvPct: BAC ? pv / BAC : 0, evPct: i < nCorte && BAC ? ev / BAC : null }; });
  const alertas = [];
  if (semOT === 'ROJO') alertas.push('Índice bajo ' + u.rojo.toFixed(2) + ': el responsable presenta el plan de recuperación (MS-PMO-PR-02-F-09) en 5 días.');
  if (hhR && hhG / hhR < u.verde) alertas.push('Productividad de la mano de obra bajo ' + u.verde.toFixed(2) + ': se consumen más horas que las ganadas.');
  if (costoPartInvalida || acSinFase) alertas.push('Hay costo sin partida o sin fase válida: ' + (costoPartInvalida + acSinFase).toFixed(2) + '.');
  if (LB_N(J.cont0) && contA / LB_N(J.cont0) >= u.alertaCont) alertas.push('Contingencia consumida ≥ ' + Math.round(u.alertaCont * 100) + ' %: la PMO alerta a Gerencia General.');
  if (LB_N(J.cont0) && contA > LB_N(J.cont0)) alertas.push('Contingencia agotada: todo uso adicional lo aprueba Gerencia General.');
  partidas.filter((p) => p.exigeEstimado).forEach((p) => alertas.push('Partida ' + p.partida + ' con CPI bajo ' + u.verde.toFixed(2) + ': falta el estimado por comprometer del responsable.'));
  fases.filter((f) => f.sinPresupuestoConGasto).forEach((f) => alertas.push('Gasto en la fase ' + f.fase + ', que no tiene presupuesto.'));
  partidas.filter((p) => p.sinPresupuestoConGasto).forEach((p) => alertas.push('Gasto en la partida ' + p.partida + ', que no tiene presupuesto.'));
  (J.cambios || []).filter((c) => c.estado === 'Aprobada' && !c.aceptacion).forEach((c) => alertas.push('Cambio ' + c.n + ' aprobado sin fecha de aceptación escrita del cliente.'));
  return { corteN: nCorte, fechaCorte: fCorte, nivel: lbNivel(ventaUSD), ventaUSD: ventaUSD, umb: u, venta0: LB_N(J.venta0), ventaCamb: ventaCamb, ventaVig: ventaVig, costo0: LB_N(J.costo0), costoCamb: costoCamb, contAut: contA, BAC: BAC, absVig: absVig, resultadoMeta: LB_N(J.ut0) + LB_N(J.cont0), margen: ventaVig ? resultado / ventaVig : null, utMin: LB_N(J.utMin), EAC: EAC, EACdes: EACdes, desvio: BAC - EAC, resultado: resultado, resultadoSinCont: resultado - contDisp, resultadoDes: EACdes !== null ? ventaVig - EACdes - absVig : null, PV: PV, EV: EV, AC: AC, COM: COM, CPI: CPI, SPI: SPI, semCosto: semCosto, semPlazo: semPlazo, semOT: semOT, avancePlan: BAC ? PV / BAC : null, avanceReal: BAC ? EV / BAC : null, terminoContractual: J.termino, finCronograma: finCron ? lbFecha(finCron) : null, terminoEstimado: plazo && SPI ? lbFecha(iniOT + plazo / SPI - 1) : null, cont0: LB_N(J.cont0), contDisp: contDisp, contPct: LB_N(J.cont0) ? contA / LB_N(J.cont0) : null, saldoPorComprometer: BAC - COM - AC, hhG: hhG, hhR: hhR, prod: hhR ? hhG / hhR : null, costoPartInvalida: costoPartInvalida, acSinFase: acSinFase, grupo5: grupo5, fases: fases, partidas: partidas, curva: curva, alertas: alertas, control: { vigMenosComp: BAC - (LB_N(J.costo0) + costoCamb + contA), faseMenosVig: fases.reduce((s, f) => s + f.bac, 0) - BAC } };
}
function lbCalendario(inicio, termino, nivel, linea) {
  const i = lbDia(inicio), f = lbDia(termino); if (i == null || f == null || f < i) return { modo: '', fechas: [] };
  const dias = f - i + 1; const out = []; let modo = 'semanal';
  if (String(linea || '').indexOf('OPE') === 0) modo = 'mensual'; else if (nivel === 'Básico') modo = dias < 60 ? 'quincenal' : 'mensual'; else if (dias > 60 * 7) modo = 'quincenal';
  if (modo === 'semanal') { let d = i; while (new Date(d * 86400000).getUTCDay() !== 0) d++; for (; d < f && out.length < 59; d += 7) out.push(d); }
  else if (modo === 'quincenal') { let d = i; while (new Date(d * 86400000).getUTCDay() !== 0) d++; d += 7; for (; d < f && out.length < 59; d += 14) out.push(d); }
  else { const t = new Date(i * 86400000); let y = t.getUTCFullYear(), m = t.getUTCMonth(); for (;;) { const fin = Date.UTC(y, m + 1, 0) / 86400000; if (fin >= f || out.length >= 59) break; out.push(fin); m++; if (m > 11) { m = 0; y++; } } }
  out.push(f); return { modo: modo, fechas: out.map(lbFecha) };
}
function lbAvanceTiempo(fa, fecha) { const i = lbDia(fa.inicio), f = lbDia(fa.fin), t = lbDia(fecha); if (i == null || f == null || t == null || f < i) return null; return Math.min(1, Math.max(0, (t - i + 1) / (f - i + 1))); }

// ---- datos desde el ERP ----
async function lbCargar(o, sinEncargos, cacheP) {
  cacheP = cacheP || {};
  const pj = await call('frappe.client.get', { doctype: 'Project', name: o.name });
  let P = null; if (pj.metasil_propuesta) { P = cacheP[pj.metasil_propuesta] || await call('frappe.client.get', { doctype: 'Propuesta', name: pj.metasil_propuesta }); cacheP[pj.metasil_propuesta] = P; }
  const clave = pj.metasil_linea || ''; const sigla = clave.split('-')[0];
  const hija = pj.metasil_tipo_ot === 'Hija';
  const cots = (P && P.cotizaciones) || [];
  const tc = LB_N(P && P.tipo_cambio) || 1; const moneda = (P && P.moneda) || 'US$'; const fx = moneda === 'S/' ? tc : 1;
  const nada = () => [];
  const [enc, pots, mo, fot, cat, ocs, cts, cs, acts, ts, se, pi, po, pcs, pe] = await Promise.all([
    hija ? list('Partida de OT', { filters: [['ot_hija', '=', o.name]], fields: ['name'] }) : Promise.resolve([]),
    list('Partida de OT', { filters: [['ot', '=', o.name]], fields: ['name', 'fase', 'tipo', 'ot_hija', 'monto_meta'] }),
    list('Articulo de OT', { filters: [['ot', '=', o.name], ['es_mano_obra', '=', 1]], fields: ['partida_ot', 'cantidad_meta', 'und'] }),
    list('Fase de OT', { filters: [['ot', '=', o.name]], fields: ['name', 'fase', 'nombre', 'posicion', 'inicio', 'fin', 'forma', 'criterio', 'medicion', 'es_gestion', 'hh_meta', 'hm_meta'], order_by: 'posicion asc' }),
    list('Fase de Ejecucion', { filters: [['name', 'like', sigla + '-%']], fields: ['name', 'nombre', 'orden', 'gestion'], order_by: 'orden asc' }),
    list('Orden de Cambio OT', { filters: [['ot', '=', o.name], ['docstatus', '<', 2]], fields: ['name', 'docstatus', 'fecha', 'venta_adicional', 'documento_cliente', 'fecha_aceptacion', 'estado_cambio', lbCH('Orden de Cambio Linea', 'partida') + ' as partida', lbCH('Orden de Cambio Linea', 'fase') + ' as fase', lbCH('Orden de Cambio Linea', 'monto') + ' as monto'] }).catch(nada),
    list('Consumo de Contingencia', { filters: [['ot', '=', o.name], ['docstatus', '<', 2]], fields: ['name', 'docstatus', 'fecha', 'partida_control', 'fase', 'monto'] }).catch(nada),
    list('Corte de Control OT', { filters: [['ot', '=', o.name]], fields: ['name', 'numero', 'fecha', 'estado', 'revisado_por', 'observacion'], order_by: 'numero asc' }),
    list('Actividad de Medicion OT', { filters: [['ot', '=', o.name]], fields: ['name', 'fase', 'actividad', 'unidad', 'cantidad_total', 'peso'] }),
    list('Timesheet Detail', { parent: 'Timesheet', filters: [['project', '=', o.name], ['docstatus', '=', 1]], fields: ['parent', 'from_time', 'hours', 'base_costing_amount', 'partida_de_control', 'fase_de_ejecucion', 'metasil_cargo', 'partida_ot'] }).catch(nada),
    list('Stock Entry', { filters: [['docstatus', '=', 1], ['stock_entry_type', 'in', ['Material Issue', 'Material Receipt']], ['Stock Entry Detail', 'project', '=', o.name]], fields: ['name', 'posting_date', 'stock_entry_type', lbCH('Stock Entry Detail', 'amount') + ' as amount', lbCH('Stock Entry Detail', 'partida_de_control') + ' as partida', lbCH('Stock Entry Detail', 'fase_de_ejecucion') + ' as fase', lbCH('Stock Entry Detail', 'partida_ot') + ' as pot'] }).catch(nada),
    list('Purchase Invoice', { filters: [['docstatus', '=', 1], ['Purchase Invoice Item', 'project', '=', o.name]], fields: ['name', 'posting_date', lbCH('Purchase Invoice Item', 'item_code') + ' as item', lbCH('Purchase Invoice Item', 'base_net_amount') + ' as amount', lbCH('Purchase Invoice Item', 'partida_de_control') + ' as partida', lbCH('Purchase Invoice Item', 'fase_de_ejecucion') + ' as fase', lbCH('Purchase Invoice Item', 'partida_ot') + ' as pot'] }).catch(nada),
    list('Purchase Order', { filters: [['docstatus', '=', 1], ['status', 'not in', ['Closed', 'Completed', 'Cancelled']], ['Purchase Order Item', 'project', '=', o.name]], fields: ['name', lbCH('Purchase Order Item', 'qty') + ' as qty', lbCH('Purchase Order Item', 'received_qty') + ' as rq', lbCH('Purchase Order Item', 'base_rate') + ' as rate', lbCH('Purchase Order Item', 'partida_de_control') + ' as partida', lbCH('Purchase Order Item', 'fase_de_ejecucion') + ' as fase', lbCH('Purchase Order Item', 'partida_ot') + ' as pot'] }).catch(nada),
    cacheP.__pc ? Promise.resolve(cacheP.__pc) : list('Partida de Control', { fields: ['name'] }),
    list('Parte de Equipo', { filters: [['docstatus', '=', 1], ['Tramo de Equipo', 'ot', '=', o.name]], fields: ['name', 'fecha', lbCH('Tramo de Equipo', 'horas') + ' as horas', lbCH('Tramo de Equipo', 'condicion') + ' as condicion', lbCH('Tramo de Equipo', 'fase') + ' as fase', lbCH('Tramo de Equipo', 'costo_soles') + ' as costo', lbCH('Tramo de Equipo', 'ot') + ' as ot'] }).catch(nada)
  ]);
  cacheP.__pc = pcs;
  let cot = 'MADRE', cr = null;
  if (hija) { const code = enc[0] ? String(enc[0].name).split('ENC-')[1] : null; cr = cots.find((c) => c.cotizacion === code) || cots.find((c) => c.linea === sigla && c.cotizacion !== 'MADRE') || null; cot = cr ? cr.cotizacion : '—'; }
  const J = { ot: o.name, otNombre: pj.project_name, tipo: hija ? 'Hija' : 'Madre', venta: pj.metasil_venta || (hija ? 'INTERNA' : 'EXTERNA'), linea: sigla, clave: clave, moneda: moneda, tc: tc, inicio: pj.expected_start_date, termino: pj.expected_end_date, umb: LB_UMB, hhSemana: 48, propuesta: pj.metasil_propuesta, cotizacion: cot, avisos: [] };
  if (P) {
    if (hija) Object.assign(J, { venta0: LB_N(cr && cr.precio_interno), costo0: LB_N(cr && cr.costo), abs0: LB_N(cr && cr.absorcion_linea), cont0: 0, ut0: LB_N(cr && cr.margen), utMin: (LB_CLAVES[cr ? cr.linea : sigla] || {}).min || 0 });
    else Object.assign(J, { venta0: LB_N(P.precio_sin_igv) || LB_N(P.precio_final), costo0: LB_N(P.costo_proyecto), abs0: LB_N(P.absorcion), cont0: LB_N(P.contingencia), ut0: LB_N(P.utilidad_venta) || LB_N(P.utilidad_madre), utMin: LB_N(P.utilidad_min) / 100 || (LB_CLAVES[clave] || {}).min || 0 });
  } else J.avisos.push('La OT no tiene propuesta enlazada: no hay línea base ni economía del META.');
  J.lb = ((P && P.linea_base) || []).filter((r) => r.cotizacion === cot && LB_N(r.monto)).map((r) => ({ partida: lbPK(r.partida), fase: r.fase, monto: LB_N(r.monto) }));
  const potFase = {}; pots.forEach((p) => { potFase[p.name] = p.fase; });
  const hhF = {}; mo.forEach((a) => { if (String(a.und || '').toUpperCase() !== 'HH') return; const f = potFase[a.partida_ot]; if (f) hhF[f] = (hhF[f] || 0) + LB_N(a.cantidad_meta); });
  J.fasesGuardadas = fot.length > 0;
  J.fases = fot.length ? fot.map((f) => ({ name: f.name, fase: f.fase, nombre: f.nombre, pos: f.posicion, inicio: f.inicio, fin: f.fin, forma: f.forma || 'S', criterio: f.criterio, medicion: !!f.medicion, gestion: !!f.es_gestion || !!LB_GESTION[f.fase], hh: LB_N(f.hh_meta), hm: LB_N(f.hm_meta) }))
    : cat.map((f, i) => ({ fase: f.name, nombre: f.nombre, pos: i + 1, inicio: null, fin: null, forma: (f.gestion || LB_GESTION[f.name]) ? 'Lineal' : 'S', criterio: 'Según MS-PMO-PR-02-A-02', medicion: false, gestion: !!(f.gestion || LB_GESTION[f.name]), hh: Math.round((hhF[f.name] || 0) * 100) / 100, hm: 0 }));
  J.hhDefault = hhF;
  const vistos = {}; J.cambios = [];
  ocs.filter((c) => c.estado_cambio !== 'Rechazada').forEach((c) => { const pri = !vistos[c.name]; vistos[c.name] = 1; J.cambios.push({ n: c.name, fecha: c.fecha, estado: c.docstatus === 1 ? 'Aprobada' : 'Presentada', aceptacion: c.docstatus === 1 ? (c.fecha_aceptacion || (c.documento_cliente ? c.fecha : null)) : null, venta: pri ? LB_N(c.venta_adicional) : 0, costo: LB_N(c.monto), partida: lbPK(c.partida), fase: c.fase }); });
  J.cont = cts.map((c) => ({ n: c.name, fecha: c.fecha, estado: c.docstatus === 1 ? 'Autorizada' : 'Solicitada', partida: lbPK(c.partida_control), fase: c.fase, monto: LB_N(c.monto) }));
  const names = cs.map((c) => c.name);
  const its = [...new Set(pi.map((x) => x.item))];
  const [avs, ests, mrows, itemsPI] = await Promise.all([
    names.length ? list('Avance de Fase OT', { parent: 'Corte de Control OT', filters: [['parent', 'in', names]], fields: ['parent', 'fase', 'avance', 'nota'] }) : Promise.resolve([]),
    names.length ? list('Estimado de Partida OT', { parent: 'Corte de Control OT', filters: [['parent', 'in', names]], fields: ['parent', 'partida', 'por_comprometer', 'explicacion'] }) : Promise.resolve([]),
    acts.length ? list('Medicion por Corte OT', { parent: 'Actividad de Medicion OT', filters: [['parent', 'in', acts.map((a) => a.name)]], fields: ['parent', 'corte', 'ejecutado'] }) : Promise.resolve([]),
    its.length ? list('Item', { filters: [['name', 'in', its]], fields: ['name', 'is_stock_item'] }) : Promise.resolve([])
  ]);
  J.cortes = cs.map((c) => { const a = {}, nota = {}, e = {}, ex = {}; avs.filter((x) => x.parent === c.name).forEach((x) => { if (x.avance !== null && x.avance !== undefined && x.avance !== '') a[x.fase] = LB_N(x.avance) / 100; if (x.nota) nota[x.fase] = x.nota; }); ests.filter((x) => x.parent === c.name).forEach((x) => { const p = lbPK(x.partida); if (x.por_comprometer !== null && x.por_comprometer !== undefined && x.por_comprometer !== '') e[p] = LB_N(x.por_comprometer); if (x.explicacion) ex[p] = x.explicacion; }); return { name: c.name, n: c.numero, fecha: c.fecha, estado: c.estado, revisado: c.revisado_por, avance: a, nota: nota, estimados: e, explic: ex }; });
  J.medicion = acts.map((a) => { const e = {}; mrows.filter((m) => m.parent === a.name).forEach((m) => { e[String(m.corte)] = LB_N(m.ejecutado); }); return { name: a.name, fase: a.fase, actividad: a.actividad, unidad: a.unidad, total: LB_N(a.cantidad_total), peso: LB_N(a.peso) || 1, ejec: e }; });
  const costos = [];
  ts.forEach((t) => { let p = lbPK(t.partida_de_control); if (!p && t.metasil_cargo) p = lbPK(String(t.metasil_cargo).slice(0, 4)); costos.push({ fecha: String(t.from_time || '').slice(0, 10), partida: p, fase: t.fase_de_ejecucion || potFase[t.partida_ot] || '', monto: LB_N(t.base_costing_amount) * fx, qty: LB_N(t.hours), doc: t.parent, tipo: 'Tareo' }); });
  se.forEach((x) => { const dev = x.stock_entry_type === 'Material Receipt'; if (dev && !x.pot) return; costos.push({ fecha: x.posting_date, partida: lbPK(x.partida), fase: x.fase || potFase[x.pot] || '', monto: (dev ? -1 : 1) * LB_N(x.amount) * fx, qty: 0, doc: x.name, tipo: dev ? 'Devolución de obra' : 'Salida a partida' }); });
  pe.filter((x) => x.ot === o.name && (x.condicion === 'Operación' || x.condicion === 'Espera')).forEach((x) => costos.push({ fecha: x.fecha, partida: '6.01', fase: x.fase || '', monto: LB_N(x.costo) / (moneda === 'S/' ? 1 : tc), qty: LB_N(x.horas), doc: x.name, tipo: 'Parte de equipo · ' + x.condicion }));
  const st = {}; itemsPI.forEach((i) => { st[i.name] = !!i.is_stock_item; });
  pi.filter((x) => !st[x.item]).forEach((x) => costos.push({ fecha: x.posting_date, partida: lbPK(x.partida), fase: x.fase || potFase[x.pot] || '', monto: LB_N(x.amount) * fx, qty: 0, doc: x.name, tipo: 'Factura de servicio' }));
  const compr = [];
  po.forEach((x) => { const m = Math.max(0, LB_N(x.qty) - LB_N(x.rq)) * LB_N(x.rate) * fx; if (m > 0.005) compr.push({ partida: lbPK(x.partida), fase: x.fase || potFase[x.pot] || '', monto: m, doc: x.name }); });
  if (!hija && !sinEncargos) {
    const encs = pots.filter((p) => p.tipo === 'Encargo a OT hija' && p.ot_hija);
    const res = await Promise.all(encs.map(async (e) => {
      const code = String(e.name).split('ENC-')[1]; const c = cots.find((x) => x.cotizacion === code) || {};
      const valor = LB_N(c.precio_interno) || LB_N(e.monto_meta); const p5 = (LB_CLAVES[c.linea] || {}).p5 || '';
      const fl = J.lb.find((r) => r.partida === p5); const fase = (fl && fl.fase) || e.fase || '';
      const filas = []; let ult = 0; let aviso = null; const curvaH = [];
      try { const Jh = await lbCargar({ name: e.ot_hija }, true, cacheP); const rh = calcLibro(Object.assign({}, Jh, { corteN: (Jh.cortes || []).filter((x) => x.estado !== 'Programado').length || 1 })); rh.curva.forEach((k) => { if (k.evPct !== null && k.evPct !== undefined && (Jh.cortes[k.n - 1] || {}).estado !== 'Programado') curvaH.push({ fecha: k.fecha, ev: k.evPct }); }); curvaH.nombre = Jh.otNombre; let prev = 0; rh.curva.forEach((k) => { if (k.evPct === null || k.evPct === undefined) return; const inc = valor * (k.evPct - prev); if (Math.abs(inc) > 0.005 && (Jh.cortes[k.n - 1] || {}).estado !== 'Programado') { filas.push({ fecha: k.fecha, partida: p5, fase: fase, monto: inc, qty: 0, doc: e.ot_hija, tipo: 'Valorización de hija' }); prev = k.evPct; } }); ult = prev; } catch (er) { aviso = 'No se pudo leer el avance de la OT hija ' + e.ot_hija + '.'; }
      return { filas: filas, com: valor * (1 - ult) > 0.005 ? { partida: p5, fase: fase, monto: valor * (1 - ult), doc: e.ot_hija + ' (saldo por valorizar)' } : null, aviso: aviso, hijaFase: { fase: fase, ot: e.ot_hija, valor: valor, curva: curvaH } };
    }));
    J.hijasFase = {};
    res.forEach((x) => { x.filas.forEach((f) => costos.push(f)); if (x.com) compr.push(x.com); if (x.aviso) J.avisos.push(x.aviso); if (x.hijaFase && x.hijaFase.fase && x.hijaFase.valor > 0) (J.hijasFase[x.hijaFase.fase] = J.hijasFase[x.hijaFase.fase] || []).push({ ot: x.hijaFase.ot, nombre: x.hijaFase.curva.nombre || x.hijaFase.ot, valor: x.hijaFase.valor, curva: x.hijaFase.curva }); });
  }
  J.costos = costos; J.compr = compr;
  J.partidasValidas = pcs.map((p) => lbPK(p.name));
  return J;
}

// ---- vista ----
function lbCorteVigente(J) { const reg = (J.cortes || []).filter((c) => c.estado !== 'Programado'); return reg.length ? reg[reg.length - 1].n : 1; }
function vLibro(o) {
  if (LB.ot !== o.name) { LB.ot = o.name; LB.J = null; LB.corteN = null; LB.corteSel = null; LB.ed = {}; LB.err = ''; }
  if (LB.err) return '<div class="msg r">' + esc(LB.err) + ' <button class="btn" data-la="recargar">Reintentar</button></div>';
  if (!LB.J) { if (!LB.busy) { LB.busy = true; lbCargar(o).then((J) => { LB.J = J; LB.corteN = LB.corteN || lbCorteVigente(J); LB.corteSel = LB.corteSel || LB.corteN; }).catch((e) => { LB.err = 'No se pudo cargar el libro: ' + ((e && e.message) || e); }).then(() => { LB.busy = false; render(); }); } return '<div class="empty">Cargando el libro de control…</div>'; }
  const J = LB.J; const tabs = [['resumen', 'Resumen'], ['fases', 'Por fase'], ['partidas', 'Por partida'], ['curva', 'Curva S'], ['avance', 'Avance del corte'], ['medicion', 'Medición'], ['gestion', 'Ejecución y reportes'], ['cierre', 'Cierre'], ['cronograma', 'Cronograma y cortes']];
  let h = '<div class="msg b" style="margin-top:8px"><b>Libro de control</b> (MS-PMO-PR-02-F-02) · ' + esc(J.tipo) + ' ' + esc(J.venta) + ' · línea ' + esc(J.clave || J.linea) + ' · ' + esc(J.moneda) + ' · TC de control ' + lbf(J.tc, 3) + (J.cortes.length ? ' · <label>Corte vigente <select data-lt="corteN">' + J.cortes.map((c) => '<option value="' + c.n + '"' + (c.n === LB.corteN ? ' selected' : '') + '>N° ' + c.n + ' · ' + lbd(c.fecha) + (c.estado === 'Programado' ? ' (sin avance)' : c.estado === 'Revisado por PMO' ? ' ✓' : '') + '</option>').join('') + '</select></label>' : '') + ' <button class="btn" data-la="recargar" style="min-height:26px;padding:0 8px">Actualizar</button></div>';
  (J.avisos || []).forEach((a) => { h += '<div class="msg a">' + esc(a) + '</div>'; });
  h += '<div class="chips" style="margin:8px 0">' + tabs.map((t) => '<button class="chip" data-lt="tab" data-v2="' + t[0] + '" aria-pressed="' + (LB.tab === t[0]) + '">' + t[1] + '</button>').join('') + '</div>';
  if (!J.fasesGuardadas && LB.tab !== 'cronograma') h += '<div class="msg a">El cronograma de fases aún no está armado. ' + (LB_PUEDE_CRON ? 'Ve a «Cronograma y cortes», completa inicio, fin y forma de cada fase con presupuesto y guarda.' : 'Lo arma la PMO en «Cronograma y cortes».') + '</div>';
  if (!J.cortes.length && LB.tab !== 'cronograma') h += '<div class="msg a">No hay calendario de cortes. ' + (LB_PUEDE_CRON ? 'Genéralo en «Cronograma y cortes».' : 'Lo genera la PMO.') + '</div>';
  const R = calcLibro(Object.assign({}, J, { corteN: LB.corteN || 1 }));
  LB.R = R;
  if (LB.tab === 'resumen') h += lbResumen(J, R); else if (LB.tab === 'fases') h += lbFases(J, R); else if (LB.tab === 'partidas') h += lbPartidas(J, R); else if (LB.tab === 'curva') h += lbCurva(J, R); else if (LB.tab === 'avance') h += lbAvanceV(J); else if (LB.tab === 'medicion') h += lbMedicionV(J); else if (LB.tab === 'gestion') h += lbGestionV(J, R); else if (LB.tab === 'cierre') h += lbCierreV(J, R); else h += lbCronogramaV(J, R);
  return h;
}
const lbKpi = (t, v, s, cls) => '<div class="kpi"><span>' + t + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
function lbResumen(J, R) {
  const m = J.moneda + ' ';
  let h = '<div class="kpis">' + lbKpi('Semáforo de la orden', lbSemTag(R.semOT), 'costo ' + (R.semCosto || '—') + ' · plazo ' + (R.semPlazo || '—')) + lbKpi('CPI · costo', lbf(R.CPI, 3), 'EV ÷ AC') + lbKpi('SPI · plazo', lbf(R.SPI, 3), 'EV ÷ PV') + lbKpi('Avance real / plan', lbp(R.avanceReal) + ' / ' + lbp(R.avancePlan)) + lbKpi('Resultado proyectado', m + lbf(R.resultado, 0), 'margen ' + lbp(R.margen) + ' · mínimo ' + lbp(R.utMin, 0), R.margen !== null && R.margen < R.utMin ? 'trd' : '') + lbKpi('Nivel de control', R.nivel, 'venta US$ ' + lbf(R.ventaUSD, 0)) + '</div>';
  const fila = (a, b, c) => '<tr><td>' + a + '</td><td class="n">' + b + '</td>' + (c !== undefined ? '<td class="sub">' + c + '</td>' : '<td></td>') + '</tr>';
  h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;margin-top:12px">';
  h += '<div class="tw"><table><thead><tr><th colspan="3">Economía de la orden</th></tr></thead><tbody>' + fila('Venta contratada' + (J.tipo === 'Hija' ? ' (valor asignado)' : ''), lbf(R.venta0)) + fila('Cambios aprobados · venta', lbf(R.ventaCamb)) + fila('<b>Venta vigente</b>', '<b>' + lbf(R.ventaVig) + '</b>') + fila('Costo de la línea base', lbf(R.costo0)) + fila('Cambios aprobados · costo', lbf(R.costoCamb)) + fila('Contingencia trasladada', lbf(R.contAut)) + fila('<b>Presupuesto vigente (BAC)</b>', '<b>' + lbf(R.BAC) + '</b>') + fila('Absorción vigente', lbf(R.absVig)) + fila('Resultado del META (utilidad + contingencia)', lbf(R.resultadoMeta)) + '</tbody></table></div>';
  h += '<div class="tw"><table><thead><tr><th colspan="3">Avance y valor ganado · corte N° ' + R.corteN + ' al ' + lbd(R.fechaCorte) + '</th></tr></thead><tbody>' + fila('PV · valor planificado', lbf(R.PV)) + fila('EV · valor ganado', lbf(R.EV)) + fila('AC · costo real', lbf(R.AC)) + fila('Término contractual', lbd(R.terminoContractual)) + fila('Fin del cronograma', lbd(R.finCronograma)) + fila('Término estimado por desempeño', lbd(R.terminoEstimado), 'inicio + plazo ÷ SPI') + fila('Productividad de la mano de obra', lbf(R.prod, 3), 'HH ganadas ' + lbf(R.hhG, 0) + ' ÷ reales ' + lbf(R.hhR, 0)) + '</tbody></table></div>';
  h += '<div class="tw"><table><thead><tr><th colspan="3">Proyección al cierre</th></tr></thead><tbody>' + fila('<b>Proyección del costo (EAC, por partida)</b>', '<b>' + lbf(R.EAC) + '</b>') + fila('EAC si sigue el desempeño actual', lbf(R.EACdes), 'AC + (BAC − EV) ÷ CPI') + fila('Desvío proyectado (+ ahorro / − sobrecosto)', '<span class="' + (R.desvio < 0 ? 'trd' : '') + '">' + lbf(R.desvio) + '</span>') + fila('<b>Resultado proyectado</b>', '<b>' + lbf(R.resultado) + '</b>', 'venta vigente − EAC − absorción') + fila('Resultado sin la contingencia disponible', lbf(R.resultadoSinCont)) + fila('Resultado si sigue el desempeño actual', lbf(R.resultadoDes)) + '</tbody></table></div>';
  h += '<div class="tw"><table><thead><tr><th colspan="3">Contingencia y compromiso</th></tr></thead><tbody>' + (J.tipo === 'Hija' ? fila('Contingencia', 'no aplica', 'solo la madre') : fila('Contingencia del META', lbf(R.cont0)) + fila('Autorizada', lbf(R.contAut)) + fila('Disponible', lbf(R.contDisp)) + fila('Consumida', lbp(R.contPct), R.contPct >= R.umb.alertaCont ? '<b class="trd">alerta a GG</b>' : '')) + fila('Comprometido pendiente', lbf(R.COM)) + fila('Saldo por comprometer', lbf(R.saldoPorComprometer)) + '</tbody></table></div>';
  h += '</div>';
  h += '<div class="tw" style="margin-top:12px"><table><thead><tr><th>Alertas del corte</th></tr></thead><tbody>' + (R.alertas.length ? R.alertas.map((a) => '<tr><td>⚠ ' + esc(a) + '</td></tr>').join('') : '<tr><td class="sub">Sin alertas.</td></tr>') + '</tbody></table></div>';
  h += '<div class="tw" style="margin-top:12px"><table><thead><tr><th colspan="2">Verificaciones</th></tr></thead><tbody><tr><td>Costo sin partida válida / sin fase válida</td><td class="n">' + lbf(R.costoPartInvalida) + ' / ' + lbf(R.acSinFase) + '</td></tr><tr><td>Presupuesto vigente − (línea base + cambios + contingencia)</td><td class="n">' + lbf(R.BAC - (R.costo0 + R.costoCamb + R.contAut)) + '</td></tr><tr><td>Σ presupuesto por fase − presupuesto vigente</td><td class="n">' + lbf(R.control.faseMenosVig) + '</td></tr></tbody></table></div>';
  return h;
}
function lbFases(J, R) {
  return '<div class="tw"><table><thead><tr><th>Fase</th><th class="n">Presupuesto vigente</th><th class="n">Avance</th><th class="n">PV</th><th class="n">EV</th><th class="n">AC</th><th class="n">Comprometido</th><th class="n">Saldo</th><th class="n">CPI</th><th class="n">SPI</th><th>Semáforo</th><th class="n">HH META</th><th class="n">HH ganadas</th><th class="n">HH reales</th><th class="n">Product.</th></tr></thead><tbody>' +
    R.fases.map((f) => '<tr><td><span class="mono">' + esc(f.fase) + '</span><small>' + esc(f.nombre || '') + '</small></td><td class="n">' + lbf(f.bac) + '</td><td class="n">' + lbp(f.avance) + '</td><td class="n">' + lbf(f.pv) + '</td><td class="n">' + lbf(f.ev) + '</td><td class="n">' + lbf(f.ac) + '</td><td class="n">' + lbf(f.com) + '</td><td class="n">' + lbf(f.saldo) + '</td><td class="n">' + lbf(f.cpi, 3) + '</td><td class="n">' + lbf(f.spi, 3) + '</td><td>' + lbSemTag(f.sem) + '</td><td class="n">' + lbf(f.hhMeta, 0) + '</td><td class="n">' + lbf(f.hhG, 0) + '</td><td class="n">' + lbf(f.hhReal, 0) + '</td><td class="n">' + lbf(f.prod, 3) + '</td></tr>').join('') +
    '<tr><td class="sub">Costo sin fase válida</td><td></td><td></td><td></td><td></td><td class="n">' + lbf(R.acSinFase) + '</td><td colspan="9"></td></tr></tbody><tfoot><tr><td><b>Total</b></td><td class="n"><b>' + lbf(R.BAC) + '</b></td><td class="n"><b>' + lbp(R.avanceReal) + '</b></td><td class="n"><b>' + lbf(R.PV) + '</b></td><td class="n"><b>' + lbf(R.EV) + '</b></td><td class="n"><b>' + lbf(R.AC) + '</b></td><td class="n"><b>' + lbf(R.COM) + '</b></td><td class="n"><b>' + lbf(R.BAC - R.AC - R.COM) + '</b></td><td class="n"><b>' + lbf(R.CPI, 3) + '</b></td><td class="n"><b>' + lbf(R.SPI, 3) + '</b></td><td>' + lbSemTag(R.semOT) + '</td><td class="n"><b>' + lbf(R.fases.reduce((s, f) => s + f.hhMeta, 0), 0) + '</b></td><td class="n"><b>' + lbf(R.hhG, 0) + '</b></td><td class="n"><b>' + lbf(R.hhR, 0) + '</b></td><td class="n"><b>' + lbf(R.prod, 3) + '</b></td></tr></tfoot></table></div>';
}
function lbPartidas(J, R) {
  const c = (J.cortes || []).find((x) => x.n === R.corteN) || {};
  return '<div class="msg b">Proyección por partida = ejecutado + comprometido + por comprometer. Si el responsable no da su estimado, se usa el saldo. El estimado es obligatorio cuando el CPI de la partida es menor que ' + R.umb.verde.toFixed(2) + ' (se escribe en «Avance del corte»).</div><div class="tw"><table><thead><tr><th>Partida</th><th class="n">Línea base</th><th class="n">Cambios</th><th class="n">Contingencia</th><th class="n">Vigente</th><th class="n">Comprometido</th><th class="n">Ejecutado</th><th class="n">Saldo</th><th class="n">% ejec.</th><th class="n">Valor ganado</th><th class="n">CPI</th><th class="n">Por comprometer (resp.)</th><th class="n">Proyección al cierre</th><th class="n">Desvío</th><th>Explicación</th></tr></thead><tbody>' +
    R.partidas.map((p) => '<tr' + (p.exigeEstimado ? ' style="background:#FFF8EC"' : '') + '><td class="mono">' + esc(p.partida) + '</td><td class="n">' + lbf(p.lb) + '</td><td class="n">' + lbf(p.camb) + '</td><td class="n">' + lbf(p.cont) + '</td><td class="n"><b>' + lbf(p.vig) + '</b></td><td class="n">' + lbf(p.com) + '</td><td class="n">' + lbf(p.eje) + '</td><td class="n">' + lbf(p.saldo) + '</td><td class="n">' + lbp(p.pctEje) + '</td><td class="n">' + lbf(p.ev) + '</td><td class="n">' + lbf(p.cpi, 3) + '</td><td class="n">' + (p.estimado !== null ? lbf(p.estimado) : '<span class="sub">saldo</span>') + '</td><td class="n"><b>' + lbf(p.eac) + '</b></td><td class="n"><span class="' + (p.desvio < -0.005 ? 'trd' : '') + '">' + lbf(p.desvio) + '</span></td><td><small>' + esc((c.explic || {})[p.partida] || '') + '</small></td></tr>').join('') +
    (R.costoPartInvalida ? '<tr><td class="trd">Partida inválida</td><td colspan="5"></td><td class="n">' + lbf(R.costoPartInvalida) + '</td><td colspan="5"></td><td class="n">' + lbf(R.costoPartInvalida) + '</td><td colspan="2"></td></tr>' : '') +
    '</tbody><tfoot><tr><td><b>Total</b></td><td class="n"><b>' + lbf(R.partidas.reduce((s, p) => s + p.lb, 0)) + '</b></td><td class="n"><b>' + lbf(R.costoCamb) + '</b></td><td class="n"><b>' + lbf(R.contAut) + '</b></td><td class="n"><b>' + lbf(R.BAC) + '</b></td><td class="n"><b>' + lbf(R.COM) + '</b></td><td class="n"><b>' + lbf(R.AC) + '</b></td><td></td><td></td><td class="n"><b>' + lbf(R.EV) + '</b></td><td class="n"><b>' + lbf(R.CPI, 3) + '</b></td><td></td><td class="n"><b>' + lbf(R.EAC) + '</b></td><td class="n"><b>' + lbf(R.desvio) + '</b></td><td></td></tr></tfoot></table></div>';
}
function lbCurva(J, R) {
  const C = R.curva; if (!C.length) return '<div class="empty">Sin calendario de cortes.</div>';
  const W = 900, H = 320, L = 70, B = 40, T = 16, Rr = 16; const max = Math.max(R.BAC, ...C.map((c) => Math.max(c.pv || 0, c.ev || 0, c.ac || 0))) || 1;
  const x = (i) => L + (C.length === 1 ? 0 : i * (W - L - Rr) / (C.length - 1)); const y = (v) => T + (H - T - B) * (1 - v / max);
  const linea = (k, col, dash) => { const pts = C.map((c, i) => c[k] === null || c[k] === undefined ? null : x(i).toFixed(1) + ',' + y(c[k]).toFixed(1)).filter(Boolean); return pts.length ? '<polyline fill="none" stroke="' + col + '" stroke-width="2.5"' + (dash ? ' stroke-dasharray="6 4"' : '') + ' points="' + pts.join(' ') + '"/>' : ''; };
  let g = ''; for (let k = 0; k <= 4; k++) { const v = max * k / 4; g += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#E5E8EB"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" font-size="11" text-anchor="end" fill="#5B6672">' + lbf(v / 1000, 0) + 'k</text>'; }
  const paso = Math.max(1, Math.ceil(C.length / 12)); C.forEach((c, i) => { if (i % paso === 0 || i === C.length - 1) g += '<text x="' + x(i) + '" y="' + (H - B + 16) + '" font-size="10" text-anchor="middle" fill="#5B6672">' + lbd(c.fecha).slice(0, 5) + '</text>'; });
  const corte = R.corteN - 1; g += '<line x1="' + x(corte) + '" x2="' + x(corte) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#8A949E" stroke-dasharray="3 3"/>';
  const svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:' + W + 'px;background:#fff;border:1px solid #DDE1E6;border-radius:10px">' + g + linea('pv', '#3F51A3', true) + linea('ev', '#1F7A4D') + linea('ac', '#B42318') + '</svg>';
  return '<div class="row" style="gap:16px;margin:6px 0"><span><b style="color:#3F51A3">— — PV</b> planificado</span><span><b style="color:#1F7A4D">——— EV</b> ganado</span><span><b style="color:#B42318">——— AC</b> costo real</span><span class="sub">línea vertical: corte vigente</span></div>' + svg +
    '<div class="tw" style="margin-top:10px"><table><thead><tr><th>Corte</th><th>Fecha</th><th class="n">PV</th><th class="n">EV</th><th class="n">AC</th><th class="n">% plan</th><th class="n">% real</th></tr></thead><tbody>' + C.map((c) => '<tr' + (c.n === R.corteN ? ' style="background:#EEF2FF"' : '') + '><td>' + c.n + '</td><td>' + lbd(c.fecha) + '</td><td class="n">' + lbf(c.pv) + '</td><td class="n">' + lbf(c.ev) + '</td><td class="n">' + lbf(c.ac) + '</td><td class="n">' + lbp(c.pvPct) + '</td><td class="n">' + lbp(c.evPct) + '</td></tr>').join('') + '</tbody></table></div>';
}
function lbAvanceV(J) {
  if (!J.cortes.length) return '<div class="empty">Primero la PMO genera el calendario de cortes.</div>';
  const n = LB.corteSel || LB.corteN || 1; const c = J.cortes.find((x) => x.n === n) || J.cortes[0]; const prev = J.cortes.find((x) => x.n === c.n - 1);
  const avs = lbAvances(J); const ant = prev ? avs[prev.n - 1] : {}; const bloqueado = c.estado === 'Revisado por PMO' && MODE !== 'PMO';
  const R = calcLibro(Object.assign({}, J, { corteN: c.n }));
  let h = '<div class="row" style="margin:6px 0;gap:12px"><label>Corte a registrar <select data-lt="corteSel">' + J.cortes.map((x) => '<option value="' + x.n + '"' + (x.n === c.n ? ' selected' : '') + '>N° ' + x.n + ' · ' + lbd(x.fecha) + ' · ' + x.estado + '</option>').join('') + '</select></label><span class="sub">Estado: <b>' + esc(c.estado) + '</b>' + (c.revisado ? ' por ' + esc(c.revisado) : '') + '</span></div>';
  h += '<div class="msg b">Avance físico <b>acumulado</b> de cada fase al ' + lbd(c.fecha) + ', medido con el criterio del MS-PMO-PR-02-A-02. No retrocede salvo con nota (rechazo de calidad). Las fases con medición detallada se calculan desde «Medición». Las fases donde entra una OT hija toman el avance ganado de la hija en su último corte registrado (en una fase mixta, se digita solo el resto). Las fases de gestión avanzan por tiempo (sugerido).</div>';
  h += '<div class="tw"><table><thead><tr><th>Fase</th><th class="n">Presupuesto</th><th>Plan</th><th class="n">Avance anterior</th><th>Avance acumulado (%)</th><th>Nota</th></tr></thead><tbody>' + J.fases.map((f) => {
    const bac = (R.fases.find((x) => x.fase === f.fase) || {}).bac || 0; if (!bac && !f.hh) return '';
    const k = 'av|' + c.n + '|' + f.fase; const guardado = c.avance[f.fase]; const sug = f.gestion ? lbAvanceTiempo(f, c.fecha) : null;
    const val = LB.ed[k] !== undefined ? LB.ed[k] : (guardado !== undefined ? (guardado * 100).toFixed(2) : (sug !== null ? (sug * 100).toFixed(2) : ''));
    const hj = lbHijasEnFase(J, f.fase, c.fecha);
    const hjTxt = hj ? '<span class="sub">desde ' + (hj.hijas.length === 1 ? 'la OT hija ' : 'las OT hijas ') + hj.hijas.map((x) => esc(x.nombre) + ' ' + lbp(lbEvHija(x, c.fecha))).join(', ') + ' → fase ' + lbp(avs[c.n - 1][f.fase]) + '</span>' : '';
    const med = (hj && hj.soloHijas) ? hjTxt : hj ? hjTxt + '<br><small class="sub">Resto de la fase sin hijas (' + lbf(hj.resto, 0) + '):</small> <input type="number" min="0" max="100" step="0.01" style="width:110px;min-height:30px" data-lin="' + esc(k) + '" value="' + esc(val) + '"' + (bloqueado ? ' disabled' : '') + '>' : f.medicion ? '<span class="sub">desde Medición: ' + lbp(avs[c.n - 1][f.fase]) + '</span>' : '<input type="number" min="0" max="100" step="0.01" style="width:110px;min-height:30px" data-lin="' + esc(k) + '" value="' + esc(val) + '"' + (bloqueado ? ' disabled' : '') + '>' + (f.gestion ? ' <small class="sub">por tiempo: ' + lbp(sug) + '</small>' : '');
    return '<tr><td><span class="mono">' + esc(f.fase) + '</span><small>' + esc(f.nombre || '') + '</small></td><td class="n">' + lbf(bac, 0) + '</td><td><small>' + lbd(f.inicio) + ' – ' + lbd(f.fin) + ' · ' + esc(f.forma || '') + '</small></td><td class="n">' + lbp(ant ? ant[f.fase] : 0) + '</td><td>' + med + '</td><td><input style="min-height:30px;width:100%" data-lin="nota|' + c.n + '|' + esc(f.fase) + '" value="' + esc(LB.ed['nota|' + c.n + '|' + f.fase] !== undefined ? LB.ed['nota|' + c.n + '|' + f.fase] : (c.nota[f.fase] || '')) + '"' + (bloqueado ? ' disabled' : '') + '></td></tr>';
  }).join('') + '</tbody></table></div>';
  const ps = R.partidas.filter((p) => p.vig || p.eje || p.com);
  h += '<div class="msg b" style="margin-top:12px">Proyección del responsable: lo que falta comprometer en cada partida hasta el cierre. Déjalo vacío para usar el saldo. Obligatorio si el CPI de la partida es menor que ' + LB_UMB.verde.toFixed(2) + '.</div><div class="tw"><table><thead><tr><th>Partida</th><th class="n">Vigente</th><th class="n">Ejecutado</th><th class="n">Comprometido</th><th class="n">Saldo</th><th class="n">CPI</th><th>Por comprometer estimado</th><th>Explicación del desvío</th></tr></thead><tbody>' + ps.map((p) => {
    const k = 'est|' + c.n + '|' + p.partida; const kx = 'exp|' + c.n + '|' + p.partida;
    return '<tr' + (p.exigeEstimado ? ' style="background:#FFF8EC"' : '') + '><td class="mono">' + esc(p.partida) + '</td><td class="n">' + lbf(p.vig, 0) + '</td><td class="n">' + lbf(p.eje, 0) + '</td><td class="n">' + lbf(p.com, 0) + '</td><td class="n">' + lbf(p.saldo, 0) + '</td><td class="n">' + lbf(p.cpi, 3) + '</td><td><input type="number" step="any" style="width:130px;min-height:30px" data-lin="' + esc(k) + '" value="' + esc(LB.ed[k] !== undefined ? LB.ed[k] : (c.estimados[p.partida] !== undefined ? c.estimados[p.partida] : '')) + '"' + (bloqueado ? ' disabled' : '') + '></td><td><input style="min-height:30px;width:100%" data-lin="' + esc(kx) + '" value="' + esc(LB.ed[kx] !== undefined ? LB.ed[kx] : (c.explic[p.partida] || '')) + '"' + (bloqueado ? ' disabled' : '') + '></td></tr>';
  }).join('') + '</tbody></table></div>';
  h += '<div class="row" style="margin-top:12px">' + (bloqueado ? '<span class="sub">Corte revisado por la PMO: ya no se edita.</span>' : '<button class="btn pri" data-la="guardaravance">Guardar avance del corte N° ' + c.n + '</button>') + (MODE === 'PMO' && c.estado === 'Registrado' ? '<button class="btn" data-la="revisarcorte">Revisar y cerrar el corte N° ' + c.n + '</button>' : '') + '</div>';
  return h;
}
function lbMedicionV(J) {
  const fm = J.fases.filter((f) => f.medicion);
  if (!fm.length) return '<div class="empty">Ninguna fase usa medición detallada. Se activa por fase en «Cronograma y cortes» (nivel completo, fases medibles).</div>';
  const n = LB.corteSel || LB.corteN || 1; const c = J.cortes.find((x) => x.n === n);
  let h = '<div class="row" style="margin:6px 0;gap:12px">' + (J.cortes.length ? '<label>Corte <select data-lt="corteSel">' + J.cortes.map((x) => '<option value="' + x.n + '"' + (x.n === n ? ' selected' : '') + '>N° ' + x.n + ' · ' + lbd(x.fecha) + '</option>').join('') + '</select></label>' : '') + '<button class="btn" data-la="nuevaact">+ Actividad</button></div>';
  h += '<div class="msg b">Avance de la fase = Σ (peso × ejecutado ÷ total) ÷ Σ pesos, tope 100 %. Se escribe el ejecutado <b>acumulado</b> al corte.</div>';
  fm.forEach((f) => {
    const acts = J.medicion.filter((m) => m.fase === f.fase);
    h += '<div class="tw" style="margin-top:8px"><table><thead><tr><th colspan="7">' + esc(f.fase) + ' · ' + esc(f.nombre || '') + '</th></tr><tr><th>Actividad</th><th>Unidad</th><th class="n">Total</th><th class="n">Peso</th><th class="n">Anterior</th><th>Acumulado al corte N° ' + n + '</th><th class="n">%</th></tr></thead><tbody>' + (acts.length ? acts.map((a) => { const k = 'med|' + n + '|' + a.name; let antv = null; for (let q = n - 1; q >= 1; q--) if (a.ejec[String(q)] !== undefined) { antv = a.ejec[String(q)]; break; } const v = LB.ed[k] !== undefined ? LB.ed[k] : (a.ejec[String(n)] !== undefined ? a.ejec[String(n)] : ''); return '<tr><td>' + esc(a.actividad) + '</td><td>' + esc(a.unidad || '') + '</td><td class="n">' + lbf(a.total, 2) + '</td><td class="n">' + lbf(a.peso, 2) + '</td><td class="n">' + (antv !== null ? lbf(antv, 2) : '—') + '</td><td><input type="number" step="any" min="0" style="width:120px;min-height:30px" data-lin="' + esc(k) + '" value="' + esc(v) + '"></td><td class="n">' + (v !== '' ? lbp(Math.min(1, LB_N(v) / a.total)) : '—') + '</td></tr>'; }).join('') : '<tr><td colspan="7" class="sub">Sin actividades. Agrega las actividades medibles de esta fase con su cantidad total y peso.</td></tr>') + '</tbody></table></div>';
  });
  if (c) h += '<div class="row" style="margin-top:12px"><button class="btn pri" data-la="guardarmed">Guardar medición del corte N° ' + n + '</button></div>';
  return h;
}
function lbCronogramaV(J, R) {
  const ed = !!LB_PUEDE_CRON; const dis = ed ? '' : ' disabled';
  const v = (k, d) => LB.ed[k] !== undefined ? LB.ed[k] : (d == null ? '' : d);
  let h = '<div class="msg b">Una fila por fase de la línea, todas, aunque no tengan presupuesto. Cada fase con presupuesto lleva inicio, fin (dentro del plazo) y forma de curva. Las fases de gestión usan curva lineal y avanzan por tiempo. ' + (ed ? '' : 'Lo arma la PMO.') + '</div>';
  h += '<div class="row" style="gap:12px;margin:8px 0"><label>Inicio de la OT <input type="date" data-lin="ot|inicio" value="' + esc(v('ot|inicio', J.inicio)) + '"' + dis + '></label><label>Término contractual <input type="date" data-lin="ot|termino" value="' + esc(v('ot|termino', J.termino)) + '"' + dis + '></label><span class="sub">Nivel: <b>' + esc(R.nivel) + '</b> (venta US$ ' + lbf(R.ventaUSD, 0) + ')</span></div>';
  h += '<div class="tw"><table><thead><tr><th>Pos.</th><th>Fase</th><th class="n">Presupuesto vigente</th><th class="n">Peso</th><th>Inicio</th><th>Fin</th><th>Forma</th><th class="n">HH META</th><th>Medición detallada</th><th>Control</th></tr></thead><tbody>' + J.fases.map((f) => {
    const fr = R.fases.find((x) => x.fase === f.fase) || {}; const bac = fr.bac || 0; const p = 'f|' + f.fase + '|';
    const ini = v(p + 'inicio', f.inicio), fin = v(p + 'fin', f.fin), fo = v(p + 'forma', f.forma), hh = v(p + 'hh', f.hh), me = LB.ed[p + 'medicion'] !== undefined ? LB.ed[p + 'medicion'] : f.medicion;
    let ctl = ''; if (bac > 0 && (!ini || !fin)) ctl = '<span class="trd">Falta inicio o fin</span>'; else if (ini && fin && fin < ini) ctl = '<span class="trd">Fin antes del inicio</span>'; else if (fin && v('ot|termino', J.termino) && fin > v('ot|termino', J.termino)) ctl = '<span class="tam">Termina después del plazo</span>'; else if (f.gestion && fo !== 'Lineal') ctl = '<span class="tam">Gestión: curva lineal</span>';
    return '<tr><td>' + f.pos + '</td><td><span class="mono">' + esc(f.fase) + '</span><small>' + esc(f.nombre || '') + (f.gestion ? ' · gestión' : '') + '</small></td><td class="n">' + lbf(bac, 0) + '</td><td class="n">' + lbp(fr.peso) + '</td><td><input type="date" data-lin="' + p + 'inicio" value="' + esc(ini || '') + '"' + dis + '></td><td><input type="date" data-lin="' + p + 'fin" value="' + esc(fin || '') + '"' + dis + '></td><td><select data-lin="' + p + 'forma"' + dis + '>' + ['S', 'Lineal', 'Frontal', 'Final'].map((o) => '<option' + (o === fo ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></td><td><input type="number" step="any" style="width:90px" data-lin="' + p + 'hh" value="' + esc(hh) + '"' + dis + '></td><td><input type="checkbox" data-lin="' + p + 'medicion"' + (me ? ' checked' : '') + dis + '></td><td>' + ctl + '</td></tr>';
  }).join('') + '</tbody></table></div>';
  if (ed) h += '<div class="row" style="margin-top:10px"><button class="btn pri" data-la="guardarcron">Guardar cronograma</button></div>';
  const cal = lbCalendario(v('ot|inicio', J.inicio), v('ot|termino', J.termino), R.nivel, J.linea);
  h += '<h3 style="margin:18px 0 6px">Calendario de cortes</h3><div class="msg b">Frecuencia por nivel: básico mensual (quincenal si dura menos de 60 días); estándar y completo semanal, los domingos; OPE mensual; más de 60 semanas → quincenal. El último corte es el término. Para el nivel <b>' + esc(R.nivel) + '</b> corresponde: <b>' + esc(cal.modo || '—') + '</b>, ' + (cal.fechas || []).length + ' cortes.</div>';
  if (J.cortes.length) h += '<div class="tw"><table><thead><tr><th>N°</th><th>Fecha</th><th>Estado</th></tr></thead><tbody>' + J.cortes.map((c) => '<tr><td>' + c.n + '</td><td>' + lbd(c.fecha) + '</td><td>' + esc(c.estado) + '</td></tr>').join('') + '</tbody></table></div>';
  if (ed) h += '<div class="row" style="margin-top:10px"><button class="btn' + (J.cortes.length ? '' : ' pri') + '" data-la="generarcortes">' + (J.cortes.length ? 'Completar calendario (agrega los cortes que falten)' : 'Generar calendario de cortes') + '</button></div>';
  return h;
}

// ---- Ejecución y reportes (MS-PMO-PR-02 F-01, F-05, F-06, F-07, F-09, F-11) · 2026-11-17 ----
const lbWorkday = (d, n) => { let t = new Date(lbDia(d) * 86400000); let k = 0; while (k < n) { t = new Date(t.getTime() + 86400000); const w = t.getUTCDay(); if (w !== 0 && w !== 6) k++; } return t.toISOString().slice(0, 10); };
const lbEomes = (d, m) => { const t = new Date(lbDia(d) * 86400000); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1 + (m || 0), 0)).toISOString().slice(0, 10); };
function lbSnap(R, J) { const c = (J.cortes || []).find((x) => x.n === R.corteN) || {}; return { corte: c.name || null, numero_corte: R.corteN, fecha_corte: R.fechaCorte, avance_plan: (R.avancePlan || 0) * 100, avance_real: (R.avanceReal || 0) * 100, cpi: R.CPI || 0, spi: R.SPI || 0, semaforo: R.semOT || '', pv: R.PV, ev: R.EV, ac: R.AC, eac: R.EAC, venta_vigente: R.ventaVig, resultado: R.resultado, margen: (R.margen || 0) * 100 }; }
function lbEstadoRes(r, fecha) { if (r.fecha_liberacion) return 'Liberada'; const v = r.comprometida_vigente || r.comprometida_original; if (!v || !fecha) return 'Abierta'; const d = lbDia(v) - lbDia(fecha); return d < 0 ? 'Vencida' : d <= 7 ? 'Por vencer' : 'Abierta'; }
async function lbCargarG(ot) {
  const q = (dt, f, o) => list(dt, Object.assign({ filters: [['ot', '=', ot]], fields: f, order_by: 'creation desc' }, o || {})).catch(() => []);
  const [res, rd, pe, rs, pr, im, va, ae, rc] = await Promise.all([
    q('Restriccion de OT', ['name', 'fase', 'descripcion', 'parte', 'responsable', 'requerida_para', 'comprometida_original', 'comprometida_vigente', 'veces_reprogramada', 'fecha_liberacion', 'comunicacion_escrita', 'genera_orden_cambio'], { order_by: 'requerida_para asc' }),
    q('Reporte Diario de Campo', ['name', 'fecha', 'frente', 'hh_total'], { order_by: 'fecha desc', limit_page_length: 15 }),
    q('Plan de Ejecucion OT', ['name', 'revision', 'estado', 'nivel', 'fecha_validacion']),
    q('Reporte Semanal OT', ['name', 'numero_corte', 'fecha_emision', 'semaforo', 'ppc']),
    q('Plan de Recuperacion OT', ['name', 'numero_corte', 'estado', 'decide']),
    q('Informe Mensual OT', ['name', 'mes', 'fecha_emision', 'semaforo']),
    q('Valorizacion OT', ['name', 'numero', 'docstatus', 'estado', 'periodo_hasta', 'neta_presente', 'neta_acumulada', 'diferencia_pct']),
    q('Acta de Entrega OT', ['name', 'numero', 'docstatus', 'tipo', 'fecha_entrega', 'conformidad']),
    q('Registro Contractual OT', ['name', 'termino_vigente', 'pendientes', 'errores', 'avisos'])]);
  LB.G = { ot: ot, res: res, rd: rd, pe: pe, rs: rs, pr: pr, im: im, va: va, ae: ae, rc: rc };
}
function lbGestionV(J, R) {
  if (!LB.G || LB.G.ot !== J.ot) { if (!LB.gBusy) { LB.gBusy = true; lbCargarG(J.ot).then(() => { LB.gBusy = false; render(); }); } return '<div class="empty">Cargando…</div>'; }
  const G = LB.G; const f = R.fechaCorte;
  const lista = (t, rows, cols, nuevo) => '<div class="tw" style="margin-top:12px"><table><thead><tr><th colspan="' + (cols.length + 1) + '">' + t + (nuevo ? ' <button class="btn" style="min-height:26px;padding:0 8px;margin-left:8px" data-la="' + nuevo[0] + '">' + nuevo[1] + '</button>' : '') + '</th></tr></thead><tbody>' + (rows.length ? rows.map((r) => '<tr><td><a href="' + esc(frappe.utils.get_form_link(r.__dt, r.name)) + '" target="_blank">' + esc(r.name) + '</a></td>' + cols.map((c) => '<td>' + c(r) + '</td>').join('') + '</tr>').join('') : '<tr><td class="sub" colspan="' + (cols.length + 1) + '">Ninguno todavía.</td></tr>') + '</tbody></table></div>';
  const tag = (dt) => (r) => Object.assign(r, { __dt: dt });
  let h = '<div class="msg b">Cada formato toma sus cifras del libro al <b>corte vigente N° ' + R.corteN + ' (' + lbd(f) + ')</b>. Se crea en borrador y se completa en su formulario.' + (R.semOT === 'ROJO' ? ' <b class="trd">Orden en ROJO: plan de recuperación en 5 días.</b>' : '') + '</div>';
  const est = G.res.map((r) => Object.assign({}, r, { estado: lbEstadoRes(r, f) }));
  const venc = est.filter((r) => r.estado === 'Vencida').length, porv = est.filter((r) => r.estado === 'Por vencer').length, ab = est.filter((r) => r.estado !== 'Liberada').length;
  h += '<div class="kpis" style="margin-top:8px">' + lbKpi('Restricciones abiertas', ab, venc + ' vencidas · ' + porv + ' por vencer', venc ? 'trd' : '') + lbKpi('Reportes diarios', G.rd.length, G.rd[0] ? 'último ' + lbd(G.rd[0].fecha) : '') + lbKpi('Plan de ejecución', G.pe[0] ? esc(G.pe[0].estado) : 'sin plan', R.nivel === 'Básico' ? 'nivel básico: basta el acta' : 'nivel ' + R.nivel) + lbKpi('Reportes semanales', G.rs.length) + '</div>';
  h += '<div class="tw" style="margin-top:12px"><table><thead><tr><th colspan="9">Matriz de restricciones (F-11) · estado al ' + lbd(f) + ' <button class="btn" style="min-height:26px;padding:0 8px;margin-left:8px" data-la="nuevares">+ Restricción</button></th></tr><tr><th>Restricción</th><th>Fase</th><th>Parte</th><th>Responsable</th><th>Requerida</th><th>Comprometida (orig. → vigente)</th><th>Reprog.</th><th>Estado</th><th>A tiempo</th></tr></thead><tbody>' + (est.length ? est.map((r) => { const v = r.comprometida_vigente || r.comprometida_original; const at = r.estado === 'Liberada' || (v && r.requerida_para && v <= r.requerida_para); return '<tr><td><a href="' + esc(frappe.utils.get_form_link('Restriccion de OT', r.name)) + '" target="_blank">' + esc(r.descripcion || r.name) + '</a>' + (r.parte === 'Cliente' && r.estado === 'Vencida' && !r.comunicacion_escrita ? '<small class="trd">falta comunicación escrita al cliente</small>' : '') + '</td><td>' + esc(r.fase || '') + '</td><td>' + esc(r.parte) + '</td><td>' + esc(r.responsable || '') + '</td><td>' + lbd(r.requerida_para) + '</td><td>' + lbd(r.comprometida_original) + ' → ' + lbd(v) + '</td><td class="n">' + (r.veces_reprogramada || 0) + '</td><td><b class="' + (r.estado === 'Vencida' ? 'trd' : r.estado === 'Por vencer' ? 'tam' : '') + '">' + r.estado + '</b></td><td>' + (at ? 'Sí' : '<span class="trd">No</span>') + '</td></tr>'; }).join('') : '<tr><td colspan="9" class="sub">Sin restricciones registradas.</td></tr>') + '</tbody></table></div>';
  if (J.venta !== 'INTERNA' && J.tipo !== 'Hija') h += lista('Administración del contrato (PR-01-F-10) · registro dentro de 5 días útiles de la apertura', (G.rc || []).map(tag('Registro Contractual OT')), [(r) => 'término vigente ' + lbd(r.termino_vigente), (r) => (r.pendientes || 0) + ' pendientes', (r) => r.errores ? '<b class="trd">' + esc(String(r.errores).split('\n').length) + ' errores</b>' : '<span class="sub">sin errores</span>', (r) => r.avisos ? '<small class="tam">' + esc(String(r.avisos).split('\n').length) + ' avisos</small>' : ''], (G.rc || []).length ? null : ['nuevorc', '+ Registro contractual']);
  h += lista('Plan de ejecución (F-01)', G.pe.map(tag('Plan de Ejecucion OT')), [(r) => 'Rev. ' + r.revision, (r) => esc(r.estado), (r) => esc(r.nivel || ''), (r) => lbd(r.fecha_validacion)], ['nuevoplan', '+ Plan de ejecución']);
  h += lista('Reportes diarios de campo (F-05)', G.rd.map(tag('Reporte Diario de Campo')), [(r) => lbd(r.fecha), (r) => esc(r.frente || ''), (r) => lbf(r.hh_total, 1) + ' HH'], ['nuevord', '+ Reporte diario']);
  h += lista('Reportes semanales (F-06)', G.rs.map(tag('Reporte Semanal OT')), [(r) => 'corte ' + r.numero_corte, (r) => lbd(r.fecha_emision), (r) => lbSemTag(r.semaforo), (r) => 'PPC ' + lbf(r.ppc, 0) + ' %'], ['nuevosem', '+ Reporte semanal del corte ' + R.corteN]);
  h += lista('Planes de recuperación (F-09)', G.pr.map(tag('Plan de Recuperacion OT')), [(r) => 'corte ' + r.numero_corte, (r) => esc(r.estado), (r) => esc(r.decide || '')], ['nuevorec', '+ Plan de recuperación']);
  h += lista('Informes mensuales de control (F-07)', G.im.map(tag('Informe Mensual OT')), [(r) => esc(r.mes), (r) => lbd(r.fecha_emision), (r) => lbSemTag(r.semaforo)], ['nuevomes', '+ Informe mensual']);
  if (J.venta !== 'INTERNA') h += lista('Valorizaciones de avance (F-08) · venta ganada según el libro: ' + lbf(R.ventaVig * (R.avanceReal || 0)), (G.va || []).map(tag('Valorizacion OT')), [(r) => 'N° ' + r.numero + (r.docstatus === 1 ? ' ✓' : ' · borrador'), (r) => esc(r.estado || ''), (r) => 'hasta ' + lbd(r.periodo_hasta), (r) => 'periodo ' + lbf(r.neta_presente), (r) => 'acumulado ' + lbf(r.neta_acumulada), (r) => (Math.abs(r.diferencia_pct || 0) > 3 ? '<b class="trd">' : '<span>') + lbf(r.diferencia_pct, 1) + ' % vs ganado' + (Math.abs(r.diferencia_pct || 0) > 3 ? '</b>' : '</span>')], ['nuevaval', '+ Valorización']);
  h += lista('Actas de entrega y conformidad (F-10)', (G.ae || []).map(tag('Acta de Entrega OT')), [(r) => 'N° ' + r.numero + (r.docstatus === 1 ? ' ✓' : ' · borrador'), (r) => esc(r.tipo), (r) => lbd(r.fecha_entrega), (r) => esc(r.conformidad || 'sin conformidad')], ['nuevaacta', '+ Acta de entrega']);
  return h;
}
async function lbCrear(dt, doc) { try { const d = await call('frappe.client.insert', { doc: Object.assign({ doctype: dt, ot: LB.J.ot }, doc) }); LB.G = null; LB.C = null; frappe.show_alert({ message: dt + ' ' + d.name + ' creado', indicator: 'green' }, 6); window.open(frappe.utils.get_form_link(dt, d.name), '_blank'); render(); } catch (e) { frappe.msgprint('No se pudo crear: ' + esc((e && e.message) || e)); } }

async function lbNuevoVE(tipo) {
  const J = LB.J, R = LB.R; const P = J.propuesta ? await call('frappe.client.get', { doctype: 'Propuesta', name: J.propuesta }) : {};
  const c = (J.cortes || []).find((x) => x.n === R.corteN) || {};
  if (tipo === 'nuevaval') {
    const prev = await list('Valorizacion OT', { filters: [['ot', '=', J.ot], ['docstatus', '=', 1]], fields: ['name', 'numero'], order_by: 'numero desc', limit_page_length: 1 });
    const ant = {}; let camAnt = {}; if (prev[0]) { const d = await call('frappe.client.get', { doctype: 'Valorizacion OT', name: prev[0].name }); (d.items || []).forEach((r) => { ant[r.codigo] = LB_N(r.acumulado); }); (d.cambios || []).forEach((x) => { camAnt[x.orden_cambio] = LB_N(x.fraccion); }); }
    const ocs = await list('Orden de Cambio OT', { filters: [['ot', '=', J.ot], ['docstatus', '=', 1]], fields: ['name', 'venta_adicional'] });
    const todas = await list('Valorizacion OT', { filters: [['ot', '=', J.ot], ['docstatus', '<', 2]], fields: ['numero'] });
    return lbCrear('Valorizacion OT', { numero: (todas.reduce((m, x) => Math.max(m, x.numero || 0), 0)) + 1, corte: c.name || null, periodo_hasta: R.fechaCorte, moneda: J.moneda, cd_contratado: LB_N(P.cd_cliente), gg_contratado: LB_N(P.gg_cliente), ut_contratada: LB_N(P.utilidad_venta), precio_contratado: LB_N(P.precio_sin_igv) || LB_N(P.precio_final), venta_vigente: R.ventaVig, venta_ganada: R.ventaVig * (R.avanceReal || 0),
      items: (P.cuadro || []).map((r) => ({ codigo: r.codigo, descripcion: r.descripcion, unidad: r.und, metrado: LB_N(r.metrado), pu: LB_N(r.precio_unitario), parcial: LB_N(r.parcial), anterior: ant[r.codigo] || 0, presente: 0 })),
      cambios: ocs.map((o) => ({ orden_cambio: o.name, venta: LB_N(o.venta_adicional), fraccion: camAnt[o.name] || 0 })) });
  }
  if (tipo === 'nuevaacta') {
    const prev = await list('Acta de Entrega OT', { filters: [['ot', '=', J.ot], ['docstatus', '<', 2]], fields: ['name', 'numero', 'docstatus'], order_by: 'numero asc' });
    const ant = {}; for (const a of prev.filter((x) => x.docstatus === 1)) { const d = await call('frappe.client.get', { doctype: 'Acta de Entrega OT', name: a.name }); (d.entregables || []).forEach((r) => { if (r.recepcion !== 'No recibido') ant[r.codigo || r.descripcion] = (ant[r.codigo || r.descripcion] || 0) + LB_N(r.esta_acta); }); }
    const ents = J.tipo === 'Hija' ? [{ codigo: 'OT', descripcion: 'Alcance completo de la OT hija ' + (J.otNombre || J.ot), unidad: 'glb', contratado: 1, anterior: ant.OT || 0 }] : (P.cuadro || []).map((r) => ({ codigo: r.codigo, descripcion: r.descripcion, unidad: r.und, contratado: LB_N(r.metrado), anterior: ant[r.codigo] || 0 }));
    return lbCrear('Acta de Entrega OT', { numero: prev.reduce((m, x) => Math.max(m, x.numero || 0), 0) + 1, tipo: 'Parcial', entrega_a: J.tipo === 'Hija' ? 'OT madre' : 'Cliente', fecha_entrega: frappe.datetime.get_today(), dossier_aplica: (J.linea === 'PROY' || J.linea === 'FAB') ? 'Sí' : 'No aplica', monto_contratado: R.venta0, cambios_aprobados: R.ventaCamb, monto_final: R.ventaVig, inicio_obra: J.inicio, termino_vigente: J.termino, entregables: ents });
  }
}

// ---- Cierre (MS-PMO-PR-01 F-05 a F-09) · 2026-11-17 ----
const lbPN = (p) => p.charAt(0) + '0' + p.slice(2);
async function lbCargarC(ot) {
  const q = (dt, f) => list(dt, { filters: [['ot', '=', ot]], fields: f, order_by: 'creation desc' }).catch(() => []);
  const [lq, ci, cl, le, rr, dc] = await Promise.all([q('Liquidacion OT', ['name', 'docstatus', 'estado', 'resultado_real', 'margen_real', 'documento_cierre']), q('Cierre OT', ['name', 'tipo', 'fecha']), q('Check List Cierre OT', ['name', 'semaforo', 'archivado']), q('Leccion Aprendida', ['name', 'tipo', 'estado']), q('Rendimiento Real', ['name', 'actividad', 'revision', 'desvio']), q('Desvio de Costeo', ['name', 'partida', 'estado', 'desvio'])]);
  LB.C = { ot: ot, lq: lq, ci: ci, cl: cl, le: le, rr: rr, dc: dc };
}
function lbCierreV(J, R) {
  if (!LB.C || LB.C.ot !== J.ot) { if (!LB.cBusy) { LB.cBusy = true; lbCargarC(J.ot).then(() => { LB.cBusy = false; render(); }); } return '<div class="empty">Cargando cierre…</div>'; }
  const C = LB.C; const usd = R.ventaUSD; const doc = usd < 50000 ? 'Ficha de cierre (F-06)' : usd <= 500000 ? 'Informe de cierre (F-07)' : 'Informe de cierre completo (F-07) y sesión de lecciones';
  const li = (t, rows, cols, nuevo) => '<div class="tw" style="margin-top:12px"><table><thead><tr><th colspan="' + (cols.length + 1) + '">' + t + (nuevo ? ' <button class="btn" style="min-height:26px;padding:0 8px;margin-left:8px" data-la="' + nuevo[0] + '">' + nuevo[1] + '</button>' : '') + '</th></tr></thead><tbody>' + (rows.length ? rows.map((r) => '<tr><td><a href="' + esc(frappe.utils.get_form_link(r.__dt, r.name)) + '" target="_blank">' + esc(r.name) + '</a></td>' + cols.map((c) => '<td>' + c(r) + '</td>').join('') + '</tr>').join('') : '<tr><td class="sub" colspan="' + (cols.length + 1) + '">Ninguno todavía.</td></tr>') + '</tbody></table></div>';
  const tg = (dt) => (r) => Object.assign(r, { __dt: dt });
  let h = '<div class="msg b">Orden: liquidación (Adm. y Finanzas con la PMO; aprueba Gerencia General; las hijas antes que la madre) → documento de cierre que corresponde por la venta: <b>' + doc + '</b> → check list de cierre (58 ítems) → archivo. Lecciones y rendimientos van al registro corporativo y vuelven a Oficina Técnica.</div>';
  h += li('Liquidación de la orden (F-05)', C.lq.map(tg('Liquidacion OT')), [(r) => esc(r.estado) + (r.docstatus === 1 ? ' ✓' : ''), (r) => 'resultado ' + lbf(r.resultado_real), (r) => 'margen ' + lbf(r.margen_real, 1) + ' %', (r) => esc(r.documento_cierre || '')], C.lq.length ? null : ['nuevaliq', '+ Liquidación al corte ' + R.corteN]);
  h += li('Ficha o informe de cierre (F-06 / F-07)', C.ci.map(tg('Cierre OT')), [(r) => esc(r.tipo || ''), (r) => lbd(r.fecha)], C.ci.length ? null : ['nuevocierre', '+ Documento de cierre']);
  h += li('Check list de cierre (F-09)', C.cl.map(tg('Check List Cierre OT')), [(r) => lbSemTag(r.semaforo === 'ÁMBAR' ? 'AMARILLO' : r.semaforo), (r) => r.archivado ? 'archivado' : 'en curso'], C.cl.length ? null : ['nuevocl', '+ Check list']);
  h += li('Lecciones aprendidas de esta orden (F-08)', C.le.map(tg('Leccion Aprendida')), [(r) => esc(r.tipo || ''), (r) => esc(r.estado || '')], ['nuevalec', '+ Lección']);
  h += li('Rendimientos reales de esta orden (F-08)', C.rr.map(tg('Rendimiento Real')), [(r) => esc(r.actividad || ''), (r) => lbf(r.desvio, 1) + ' %', (r) => esc(r.revision || '')], ['nuevorend', '+ Rendimiento']);
  if (C.dc.length) h += li('Desvíos de costeo enviados a Oficina Técnica', C.dc.map(tg('Desvio de Costeo')), [(r) => esc(r.partida), (r) => lbf(r.desvio), (r) => esc(r.estado)], null);
  return h;
}
async function lbNuevoCierre(tipo) {
  const J = LB.J, R = LB.R; const c = (J.cortes || []).find((x) => x.n === R.corteN) || {};
  if (tipo === 'nuevalec') { frappe.new_doc('Leccion Aprendida', { ot: J.ot, linea: J.linea }); return; }
  if (tipo === 'nuevorend') { frappe.new_doc('Rendimiento Real', { ot: J.ot, linea: J.linea }); return; }
  const usd = R.ventaUSD; const docC = usd < 50000 ? 'Ficha de cierre (venta < US$ 50 000)' : usd <= 500000 ? 'Informe de cierre (hasta US$ 500 000)' : 'Informe de cierre completo y sesión de lecciones (> US$ 500 000)';
  if (tipo === 'nuevaliq') {
    const [val, actas, ocd, ctd, les, rrs, encs] = await Promise.all([
      list('Valorizacion OT', { filters: [['ot', '=', J.ot], ['docstatus', '=', 1]], fields: ['neta_acumulada', 'numero'], order_by: 'numero desc', limit_page_length: 1 }),
      list('Acta de Entrega OT', { filters: [['ot', '=', J.ot], ['docstatus', '=', 1], ['tipo', '=', 'Total']], fields: ['name', 'conformidad', 'fecha_conformidad'] }),
      list('Orden de Cambio OT', { filters: [['ot', '=', J.ot], ['docstatus', '=', 0], ['estado_cambio', '!=', 'Rechazada']], fields: ['name'] }).catch(() => []),
      list('Consumo de Contingencia', { filters: [['ot', '=', J.ot], ['docstatus', '=', 0]], fields: ['name'] }).catch(() => []),
      list('Leccion Aprendida', { filters: [['ot', '=', J.ot]], fields: ['name'] }), list('Rendimiento Real', { filters: [['ot', '=', J.ot]], fields: ['name'] }),
      list('Partida de OT', { filters: [['ot', '=', J.ot], ['tipo', '=', 'Encargo a OT hija']], fields: ['ot_hija', 'monto_meta'] })]);
    const ext = J.venta !== 'INTERNA'; const vreal = ext ? (val[0] ? LB_N(val[0].neta_acumulada) : R.ventaVig) : R.ventaVig;
    const hijas = []; for (const e of encs.filter((x) => x.ot_hija)) { const l = await list('Liquidacion OT', { filters: [['ot', '=', e.ot_hija], ['docstatus', '=', 1]], fields: ['name', 'costo_real', 'resultado_real', 'venta_real'] }); hijas.push({ ot_hija: e.ot_hija, valor_asignado: l[0] ? LB_N(l[0].venta_real) : LB_N(e.monto_meta), costo_real: l[0] ? LB_N(l[0].costo_real) : 0, resultado: l[0] ? LB_N(l[0].resultado_real) : 0, liquidacion: l[0] ? l[0].name : '' }); }
    const est = (ok) => ok ? 'Cumple' : 'No cumple';
    const req = [
      ['Acta de entrega total con conformidad, sin observaciones abiertas ni documentos pendientes (F-10)', est(actas.some((a) => a.conformidad && a.conformidad !== 'No conforme' && a.fecha_conformidad)), 1],
      ['Órdenes hijas liquidadas', hijas.length ? est(hijas.every((x) => x.liquidacion)) : 'No aplica', 1],
      ['Comprometido pendiente = 0', est(R.COM < 0.5), 1], ['Costo sin partida ni fase válida = 0', est(R.costoPartInvalida + R.acSinFase < 0.5), 1], ['Avance físico 100 %', est((R.avanceReal || 0) >= 0.995), 1],
      ['Cambios y solicitudes de contingencia resueltos', est(!ocd.length && !ctd.length), 1],
      ['Facturación completa y valorizado final = venta vigente', ext ? est(val[0] && Math.abs(LB_N(val[0].neta_acumulada) - R.ventaVig) < 1) : 'No aplica', 1],
      ['Equipos devueltos y almacén de obra descargado', 'Pendiente', 0], ['Costo conciliado con la contabilidad (|libro − contable| ≤ 0,5 % o explicado)', 'Pendiente', 0],
      ['Lecciones registradas en el F-08', est(les.length > 0), 1], ['Rendimientos reales entregados a Oficina Técnica', est(rrs.length > 0), 1]];
    return lbCrear('Liquidacion OT', { tipo: J.tipo, corte_final: c.name || null, avance_final: (R.avanceReal || 0) * 100, moneda: J.moneda, documento_cierre: docC, venta_real: vreal, costo_ejecutado: R.AC, absorcion_real: R.absVig, utilidad_minima: (R.utMin || 0) * 100, resultado_meta: R.resultadoMeta, resultado_vigente: R.ventaVig - R.BAC - R.absVig, resultado_proyectado: R.resultado,
      partidas: R.partidas.map((p) => ({ partida: lbPN(p.partida), linea_base: p.lb, vigente: p.vig, real: p.eje })), hijas: hijas, requisitos: req.map((x) => ({ requisito: x[0], cumple: x[1], automatico: x[2] })) });
  }
  if (tipo === 'nuevocierre') { const lq = (LB.C && LB.C.lq || []).find((x) => x.docstatus === 1); if (!lq) { frappe.msgprint('Primero la liquidación debe estar aprobada por la Gerencia General.'); return; } return lbCrear('Cierre OT', { liquidacion: lq.name, tipo: usd < 50000 ? 'Ficha de cierre' : usd <= 500000 ? 'Informe de cierre' : 'Informe de cierre completo', hitos: (LB.J.fases || []).filter((f) => f.fin && (R.fases.find((y) => y.fase === f.fase) || {}).bac > 0).map((f) => ({ hito: 'Fin de ' + (f.nombre || f.fase), planificada: f.fin })) }); }
  if (tipo === 'nuevocl') {
    const items = await list('Item Check List Cierre', { fields: ['numero', 'tomo', 'documento', 'area', 'prioridad', 'aplica_a', 'nivel_minimo', 'formato', 'automatico'], order_by: 'numero asc' });
    let reqs = {}; const lq = (LB.C && LB.C.lq || [])[0]; let lqOk = false; if (lq) { const d = await call('frappe.client.get', { doctype: 'Liquidacion OT', name: lq.name }); lqOk = d.docstatus === 1; (d.requisitos || []).forEach((r, i) => { reqs[i] = r.cumple === 'Cumple' || r.cumple === 'No aplica'; }); }
    const auto = { 1: reqs[0], 5: reqs[0], 15: reqs[9] && reqs[10], 19: reqs[5], 33: reqs[6], 35: lqOk, 40: reqs[2] && reqs[3] && reqs[8], 41: reqs[1], 48: reqs[7] };
    return lbCrear('Check List Cierre OT', { nivel: R.nivel, linea: J.linea, tipo: J.tipo, venta: J.venta, items: items.map((x) => ({ numero: x.numero, tomo: x.tomo, documento: x.documento, area: x.area, prioridad: x.prioridad, aplica_a: x.aplica_a, nivel_minimo: x.nivel_minimo, formato: x.formato, automatico: x.automatico, completo: x.automatico && auto[x.numero] ? 1 : 0, fecha: x.automatico && auto[x.numero] ? frappe.datetime.get_today() : null, ubicacion: x.automatico && auto[x.numero] ? 'ERP · ' + (lq ? lq.name : '') : '' })) });
  }
}
async function lbNuevo(tipo) {
  if (['nuevaliq', 'nuevocierre', 'nuevocl', 'nuevalec', 'nuevorend'].indexOf(tipo) >= 0) return lbNuevoCierre(tipo);
  if (tipo === 'nuevaval' || tipo === 'nuevaacta') return lbNuevoVE(tipo);
  const J = LB.J, R = LB.R; const c = (J.cortes || []).find((x) => x.n === R.corteN) || {}; const snap = lbSnap(R, J);
  if (tipo === 'nuevares') { frappe.new_doc('Restriccion de OT', { ot: J.ot }); return; }
  if (tipo === 'nuevorc') { frappe.new_doc('Registro Contractual OT', { ot: J.ot, inicio: J.inicio }); return; }
  if (tipo === 'nuevord') { frappe.new_doc('Reporte Diario de Campo', { ot: J.ot, fecha: frappe.datetime.get_today() }); return; }
  if (tipo === 'nuevoplan') { const rev = (LB.G && LB.G.pe.length) ? Math.max(...LB.G.pe.map((x) => x.revision || 0)) + 1 : 0; return lbCrear('Plan de Ejecucion OT', { revision: rev, nivel: R.nivel, fecha_apertura: J.inicio, directorio: ['Responsable de la orden', 'Calidad corporativa', 'SSOMA corporativo', 'Analista de la PMO', 'Interlocutor del cliente'].map((r) => ({ rol: r, nombre: '(por completar)' })), documentos: ['IPERC', 'PETS', 'Plan de SSOMA', 'Plan de calidad / PPI', 'Protocolos de calidad', 'Plan de manejo ambiental', 'Procedimientos constructivos'].map((x) => ({ documento: x, aplica: 'Sí' })), hitos: (J.fases || []).filter((x) => x.fin && (R.fases.find((y) => y.fase === x.fase) || {}).bac > 0).map((x) => ({ descripcion: 'Fin de ' + (x.nombre || x.fase), fase: x.fase, fecha: x.fin, tipo: 'Interno' })) }); }
  if (!c.name) { frappe.msgprint('No hay corte vigente.'); return; }
  if (tipo === 'nuevosem') { const resv = (LB.G ? LB.G.res : []).map((r) => lbEstadoRes(r, R.fechaCorte)); return lbCrear('Reporte Semanal OT', Object.assign({}, snap, { limite_emision: lbWorkday(R.fechaCorte, 1), restricciones_abiertas: resv.filter((x) => x !== 'Liberada').length + ' abiertas · ' + resv.filter((x) => x === 'Vencida').length + ' vencidas' })); }
  if (tipo === 'nuevorec') {
    const diag = R.fases.filter((x) => x.sem === 'ROJO' || x.sem === 'AMARILLO').map((x) => x.fase + ' ' + x.sem + ' · plan ' + lbp(x.pv / (x.bac || 1)) + ' real ' + lbp(x.avance) + ' · CPI ' + lbf(x.cpi, 3) + ' SPI ' + lbf(x.spi, 3) + ' · EV−AC ' + lbf(x.ev - x.ac, 0) + ' · EV−PV ' + lbf(x.ev - x.pv, 0)).concat(R.partidas.filter((p) => p.desvio < -0.5 || (p.cpi !== null && p.cpi < R.umb.verde && p.eje > 0)).map((p) => 'Partida ' + p.partida + ' · desvío ' + lbf(p.desvio, 0) + ' · CPI ' + lbf(p.cpi, 3))).join('\n');
    const sig = (J.cortes || []).filter((x) => x.n > R.corteN).slice(0, 4).map((x) => ({ corte: x.n }));
    return lbCrear('Plan de Recuperacion OT', Object.assign({}, snap, { limite_presentacion: frappe.datetime.add_days(R.fechaCorte, 5), diagnostico: diag || 'Sin fases ni partidas en problema.', metas: sig }));
  }
  if (tipo === 'nuevomes') {
    const sigC = (J.cortes || []).find((x) => x.n === R.corteN + 1); if (sigC && String(sigC.fecha).slice(0, 7) === String(R.fechaCorte).slice(0, 7)) frappe.show_alert({ message: 'El informe mensual se hace con el último corte del mes: este no lo es.', indicator: 'orange' }, 8);
    const finAnt = lbEomes(R.fechaCorte, -1); const prev = (J.cortes || []).filter((x) => x.fecha <= finAnt).pop();
    const R0 = prev ? calcLibro(Object.assign({}, J, { corteN: prev.n })) : { PV: 0, EV: 0, AC: 0, avanceReal: 0 };
    const pvm = R.PV - R0.PV, evm = R.EV - R0.EV, acm = R.AC - R0.AC;
    return lbCrear('Informe Mensual OT', Object.assign({}, snap, { mes: String(R.fechaCorte).slice(0, 7), limite_emision: lbWorkday(lbEomes(R.fechaCorte, 0), 7), pv_mes: pvm, ev_mes: evm, ac_mes: acm, cpi_mes: acm ? evm / acm : 0, spi_mes: pvm ? evm / pvm : 0, avance_mes: ((R.avanceReal || 0) - (R0.avanceReal || 0)) * 100, cont_meta: R.cont0, cont_autorizada: R.contAut, cont_disponible: R.contDisp, cont_consumida: (R.contPct || 0) * 100, fases: R.fases.filter((x) => x.bac > 0).map((x) => ({ fase: x.fase, semaforo: x.sem, cpi: x.cpi || 0, spi: x.spi || 0 })) }));
  }
}

// ---- acciones ----
async function lbRecargar() { LB.J = null; LB.G = null; LB.C = null; LB.err = ''; render(); }
async function lbGuardarCron() {
  const J = LB.J; LB.busy = true;
  try {
    const ini = LB.ed['ot|inicio'] !== undefined ? LB.ed['ot|inicio'] : J.inicio, ter = LB.ed['ot|termino'] !== undefined ? LB.ed['ot|termino'] : J.termino;
    if (ini !== J.inicio || ter !== J.termino) await call('frappe.client.set_value', { doctype: 'Project', name: J.ot, fieldname: { expected_start_date: ini || null, expected_end_date: ter || null } });
    const R = LB.R; const errs = [];
    for (const f of J.fases) {
      const p = 'f|' + f.fase + '|'; const g = (k, d) => LB.ed[p + k] !== undefined ? LB.ed[p + k] : d;
      const row = { ot: J.ot, fase: f.fase, nombre: f.nombre, posicion: f.pos, inicio: g('inicio', f.inicio) || null, fin: g('fin', f.fin) || null, forma: g('forma', f.forma) || 'S', criterio: f.criterio || 'Según MS-PMO-PR-02-A-02', medicion: g('medicion', f.medicion) ? 1 : 0, es_gestion: f.gestion ? 1 : 0, hh_meta: LB_N(g('hh', f.hh)), hm_meta: LB_N(f.hm) };
      const bac = ((R.fases.find((x) => x.fase === f.fase) || {}).bac) || 0;
      if (bac > 0 && (!row.inicio || !row.fin)) errs.push(f.fase + ': falta inicio o fin');
      if (row.inicio && row.fin && row.fin < row.inicio) errs.push(f.fase + ': el fin es anterior al inicio');
      if (f.gestion) row.forma = 'Lineal';
      if (f.name) await call('frappe.client.set_value', { doctype: 'Fase de OT', name: f.name, fieldname: row });
      else await call('frappe.client.insert', { doc: Object.assign({ doctype: 'Fase de OT' }, row) });
    }
    LB.ed = {}; toastLb(errs.length ? 'Cronograma guardado con observaciones: ' + errs.join(' · ') : 'Cronograma guardado', errs.length ? 'orange' : 'green');
    LB.J = await lbCargar({ name: J.ot });
  } catch (e) { frappe.msgprint('No se pudo guardar el cronograma: ' + esc((e && e.message) || e)); }
  LB.busy = false; render();
}
async function lbGenerarCortes() {
  const J = LB.J; const R = LB.R;
  if (!J.inicio || !J.termino) { frappe.msgprint('Primero guarda el inicio y el término contractual de la OT.'); return; }
  const cal = lbCalendario(J.inicio, J.termino, R.nivel, J.linea); if (!cal.fechas.length) return;
  const ya = new Set(J.cortes.map((c) => c.fecha)); let n = J.cortes.reduce((m, c) => Math.max(m, c.n), 0); const nuevos = cal.fechas.filter((f) => !ya.has(f) && (!J.cortes.length || f > J.cortes[J.cortes.length - 1].fecha));
  if (!nuevos.length) { toastLb('El calendario ya está completo'); return; }
  LB.busy = true;
  try { for (const f of nuevos) { n++; await call('frappe.client.insert', { doc: { doctype: 'Corte de Control OT', ot: J.ot, numero: n, fecha: f, estado: 'Programado' } }); } toastLb(nuevos.length + ' cortes creados (' + cal.modo + ')'); LB.J = await lbCargar({ name: J.ot }); }
  catch (e) { frappe.msgprint('No se pudieron crear los cortes: ' + esc((e && e.message) || e)); }
  LB.busy = false; render();
}
const lbPartidaNombre = (p) => p.charAt(0) + '0' + p.slice(2);
async function lbGuardarAvance() {
  const J = LB.J; const n = LB.corteSel || LB.corteN || 1; const c = J.cortes.find((x) => x.n === n); if (!c) return;
  const avs = lbAvances(J); const prev = n > 1 ? avs[n - 2] : {};
  const rows = []; const errs = [];
  J.fases.forEach((f) => {
    if (f.medicion) return;
    const k = 'av|' + n + '|' + f.fase; const nk = 'nota|' + n + '|' + f.fase;
    const hj = lbHijasEnFase(J, f.fase, c.fecha);
    if (hj && hj.soloHijas) { const vh = avs[n - 1] ? avs[n - 1][f.fase] : 0; rows.push({ fase: f.fase, avance: Math.round(LB_N(vh) * 10000) / 100, nota: 'Calculado desde ' + hj.hijas.map((x) => x.nombre + ' ' + (lbEvHija(x, c.fecha) * 100).toFixed(1) + ' %').join(', ') }); return; }
    let val = LB.ed[k] !== undefined ? LB.ed[k] : (c.avance[f.fase] !== undefined ? (c.avance[f.fase] * 100).toFixed(2) : (f.gestion ? ((lbAvanceTiempo(f, c.fecha) || 0) * 100).toFixed(2) : ''));
    const nota = LB.ed[nk] !== undefined ? LB.ed[nk] : (c.nota[f.fase] || '');
    if (val === '' || val === null) return;
    val = Math.min(100, Math.max(0, LB_N(val)));
    if (hj) { rows.push({ fase: f.fase, avance: val, nota: nota || 'Avance del resto de la fase (sin OT hijas)' }); return; }
    if (prev && prev[f.fase] !== undefined && val / 100 < prev[f.fase] - 1e-9 && !String(nota).trim()) errs.push(f.fase + ' baja de ' + (prev[f.fase] * 100).toFixed(2) + ' % a ' + val.toFixed(2) + ' %: escribe la nota (rechazo de calidad)');
    rows.push({ fase: f.fase, avance: val, nota: nota });
  });
  if (errs.length) { frappe.msgprint(errs.map(esc).join('<br>')); return; }
  const R = calcLibro(Object.assign({}, J, { corteN: n }));
  const est = [];
  R.partidas.forEach((p) => { const k = 'est|' + n + '|' + p.partida, kx = 'exp|' + n + '|' + p.partida; const v = LB.ed[k] !== undefined ? LB.ed[k] : c.estimados[p.partida]; const x = LB.ed[kx] !== undefined ? LB.ed[kx] : c.explic[p.partida]; if ((v !== undefined && v !== '' && v !== null) || (x && String(x).trim())) est.push({ partida: lbPartidaNombre(p.partida), por_comprometer: v === '' || v === undefined || v === null ? null : LB_N(v), explicacion: x || '' }); });
  LB.busy = true;
  try {
    const d = await call('frappe.client.get', { doctype: 'Corte de Control OT', name: c.name });
    d.avances = rows; d.estimados = est; if (d.estado === 'Programado') d.estado = 'Registrado'; d.registrado_por = frappe.session.user;
    await call('frappe.client.save', { doc: d });
    LB.ed = {}; toastLb('Avance del corte N° ' + n + ' guardado'); LB.J = await lbCargar({ name: J.ot }); LB.corteN = Math.max(LB.corteN || 1, n);
  } catch (e) { frappe.msgprint('No se pudo guardar el avance: ' + esc((e && e.message) || e)); }
  LB.busy = false; render();
}
async function lbRevisarCorte() {
  const J = LB.J; const n = LB.corteSel || LB.corteN; const c = J.cortes.find((x) => x.n === n); if (!c) return;
  LB.busy = true;
  try { await call('frappe.client.set_value', { doctype: 'Corte de Control OT', name: c.name, fieldname: { estado: 'Revisado por PMO', revisado_por: frappe.session.user, fecha_revision: frappe.datetime.get_today() } }); toastLb('Corte N° ' + n + ' revisado'); LB.J = await lbCargar({ name: J.ot }); }
  catch (e) { frappe.msgprint('No se pudo revisar: ' + esc((e && e.message) || e)); }
  LB.busy = false; render();
}
async function lbNuevaAct() {
  const J = LB.J; const fm = J.fases.filter((f) => f.medicion);
  const v = await new Promise((res) => { const d = new frappe.ui.Dialog({ title: 'Nueva actividad de medición', fields: [{ fieldname: 'fase', fieldtype: 'Select', label: 'Fase', reqd: 1, options: fm.map((f) => f.fase).join('\n') }, { fieldname: 'actividad', fieldtype: 'Data', label: 'Actividad o entregable', reqd: 1 }, { fieldname: 'unidad', fieldtype: 'Data', label: 'Unidad' }, { fieldname: 'total', fieldtype: 'Float', label: 'Cantidad total', reqd: 1 }, { fieldname: 'peso', fieldtype: 'Float', label: 'Peso dentro de la fase', default: 1 }], primary_action_label: 'Agregar', primary_action: (x) => { res(x); d.hide(); } }); d.onhide = () => res(null); d.show(); });
  if (!v) return;
  if (LB_N(v.total) <= 0) { frappe.msgprint('La cantidad total debe ser mayor que cero.'); return; }
  try { await call('frappe.client.insert', { doc: { doctype: 'Actividad de Medicion OT', ot: J.ot, fase: v.fase, actividad: v.actividad, unidad: v.unidad || '', cantidad_total: LB_N(v.total), peso: LB_N(v.peso) || 1 } }); LB.J = await lbCargar({ name: J.ot }); render(); }
  catch (e) { frappe.msgprint('No se pudo agregar: ' + esc((e && e.message) || e)); }
}
async function lbGuardarMed() {
  const J = LB.J; const n = LB.corteSel || LB.corteN || 1; LB.busy = true;
  try {
    for (const a of J.medicion) {
      const k = 'med|' + n + '|' + a.name; if (LB.ed[k] === undefined) continue;
      const val = LB.ed[k]; let antv = null; for (let q = n - 1; q >= 1; q--) if (a.ejec[String(q)] !== undefined) { antv = a.ejec[String(q)]; break; }
      if (val !== '' && antv !== null && LB_N(val) < antv) throw new Error(a.actividad + ': el acumulado no puede bajar del corte anterior (' + antv + ').');
      const d = await call('frappe.client.get', { doctype: 'Actividad de Medicion OT', name: a.name });
      d.cortes = (d.cortes || []).filter((r) => r.corte !== n); if (val !== '') d.cortes.push({ corte: n, ejecutado: LB_N(val) });
      await call('frappe.client.save', { doc: d });
    }
    const c = J.cortes.find((x) => x.n === n); if (c && c.estado === 'Programado') await call('frappe.client.set_value', { doctype: 'Corte de Control OT', name: c.name, fieldname: { estado: 'Registrado', registrado_por: frappe.session.user } });
    LB.ed = {}; toastLb('Medición guardada'); LB.J = await lbCargar({ name: J.ot });
  } catch (e) { frappe.msgprint('No se pudo guardar la medición: ' + esc((e && e.message) || e)); }
  LB.busy = false; render();
}
const toastLb = (m, i) => frappe.show_alert({ message: m, indicator: i || 'green' }, 6);
host.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-la],[data-lt="tab"]'); if (!t || LB.busy) return;
  if (t.dataset.lt === 'tab') { LB.tab = t.dataset.v2; render(); return; }
  const a = t.dataset.la;
  if (a === 'recargar') lbRecargar(); else if (a === 'guardarcron') lbGuardarCron(); else if (a === 'generarcortes') lbGenerarCortes(); else if (a === 'guardaravance') lbGuardarAvance(); else if (a === 'revisarcorte') lbRevisarCorte(); else if (a === 'nuevaact') lbNuevaAct(); else if (a === 'guardarmed') lbGuardarMed(); else if (/^nuevo|^nueva/.test(a)) lbNuevo(a);
});
host.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.lt === 'corteN') { LB.corteN = +t.value; LB.corteSel = +t.value; render(); return; }
  if (t.dataset.lt === 'corteSel') { LB.corteSel = +t.value; render(); return; }
  if (t.dataset.lin) { LB.ed[t.dataset.lin] = t.type === 'checkbox' ? t.checked : t.value; if (/^(f\||ot\||med\|)/.test(t.dataset.lin)) render(); }
});
host.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset.lin && t.type !== 'checkbox' && t.type !== 'date' && t.tagName !== 'SELECT') LB.ed[t.dataset.lin] = t.value; });
// ========== fin Libro de Control ==========

// ---- Tablero de órdenes de trabajo (MS-PMO-PR-01-F-03) y reporte mensual de carga por línea (MS-PMO-PR-01-F-02) · 2026-11-17 ----
const TBV = { rows: null, busy: false, at: null };
async function tbCargar() {
  TBV.busy = true;
  const ots = D.ots.filter((o) => o.metasil_propuesta); const cache = {};
  const prs = await list('Plan de Recuperacion OT', { filters: [['estado', '!=', 'Cerrado']], fields: ['ot'] }).catch(() => []);
  const conPR = new Set(prs.map((x) => x.ot));
  const rows = await Promise.all(ots.map(async (o) => {
    try { const J = await lbCargar({ name: o.name }, false, cache); const reg = (J.cortes || []).filter((c) => c.estado !== 'Programado'); const n = reg.length ? reg[reg.length - 1].n : 1; const R = calcLibro(Object.assign({}, J, { corteN: n }));
      const ult = reg.length ? reg[reg.length - 1].fecha : null; const hoy = frappe.datetime.get_today(); const dias = ult ? frappe.datetime.get_diff(hoy, ult) : null;
      const al = []; const est = o.metasil_estado_pmo || '';
      if (R.semOT === 'ROJO' && !conPR.has(o.name)) al.push('Rojo sin plan de recuperación');
      const lim = (R.nivel === 'Básico' || J.linea === 'OPE') ? 35 : 8; if (!ult) al.push('Libro sin cortes registrados'); else if (dias > lim) al.push('Libro sin corte hace ' + dias + ' días');
      if (J.termino && J.termino < hoy && est !== 'Entregada' && est !== 'Cerrada') al.push('Término vencido sin entregar');
      if (R.resultado < 0) al.push('Resultado proyectado negativo'); if (est === 'Suspendida') al.push('Suspendida');
      const hija = J.tipo === 'Hija';
      return { ot: o.name, codigo: o.project_name, linea: J.linea, tipo: J.tipo, venta: J.venta, estado: est, ventaVig: R.ventaVig, bac: R.BAC, g5: hija ? 0 : R.grupo5, com: R.COM, eje: R.AC, eac: R.EAC, abs: R.absVig, avance: R.avanceReal, sem: R.semOT, fecha: R.fechaCorte, cpi: R.CPI, spi: R.SPI, nivel: R.nivel, margen: R.margen, resultado: R.resultado, alertas: al };
    } catch (e) { return { ot: o.name, codigo: o.project_name, error: (e && e.message) || String(e), alertas: ['No se pudo calcular'] }; }
  }));
  TBV.rows = rows; TBV.at = new Date(); TBV.busy = false; render();
}
function vTablero() { return shell(vTableroIn()); }
function vTableroIn() {
  let h = head('Tablero de OT y carga por línea', 'Una fila por orden madre e hija con las cifras de su libro de control al último corte registrado (MS-PMO-PR-01-F-03). Abajo, el reporte mensual de carga por línea con el consolidado que elimina la venta interna (MS-PMO-PR-01-F-02).', '<button class="btn" data-a="tbrecalc">Recalcular</button>', '<a data-v="cartera">Cartera</a> › Tablero');
  if (!TBV.rows) { if (!TBV.busy) tbCargar(); return h + '<div class="empty">Calculando el libro de cada OT…</div>'; }
  const R = TBV.rows.filter((r) => !r.error);
  const sum = (a, k) => a.reduce((s, r) => s + LB_N(r[k]), 0);
  const lineas = [...new Set(R.map((r) => r.linea))].sort();
  const porLinea = lineas.map((l) => { const a = R.filter((r) => r.linea === l); const m = a.filter((r) => r.tipo !== 'Hija'), hj = a.filter((r) => r.tipo === 'Hija'); return { l: l, madres: m.length, hijas: hj.length, vext: sum(m.filter((r) => r.venta !== 'INTERNA'), 'ventaVig'), vint: sum(hj, 'ventaVig'), eac: sum(a, 'eac'), abs: sum(a, 'abs'), res: sum(a, 'resultado'), rojo: a.filter((r) => r.sem === 'ROJO').length, am: a.filter((r) => r.sem === 'AMARILLO').length, al: a.reduce((s, r) => s + r.alertas.length, 0) }; });
  const vext = sum(R.filter((r) => r.tipo !== 'Hija' && r.venta !== 'INTERNA'), 'ventaVig'), vint = sum(R.filter((r) => r.tipo === 'Hija'), 'ventaVig'), g5 = sum(R.filter((r) => r.tipo !== 'Hija'), 'g5');
  const eacT = sum(R, 'eac'), absT = sum(R, 'abs'), resLineas = sum(R, 'resultado');
  const resCons = vext - (eacT - g5) - absT;
  h += '<div class="kpis"><div class="kpi"><span>Órdenes</span><b>' + R.length + '</b><small>' + R.filter((r) => r.tipo !== 'Hija').length + ' madres · ' + R.filter((r) => r.tipo === 'Hija').length + ' hijas</small></div><div class="kpi"><span>Venta externa vigente</span><b>' + lbf(vext, 0) + '</b><small>venta interna ' + lbf(vint, 0) + ' (se elimina)</small></div><div class="kpi"><span>Resultado consolidado</span><b class="' + (resCons < 0 ? 'trd' : '') + '">' + lbf(resCons, 0) + '</b><small>Σ líneas ' + lbf(resLineas, 0) + '</small></div><div class="kpi"><span>Semáforos</span><b>' + R.filter((r) => r.sem === 'ROJO').length + ' rojo · ' + R.filter((r) => r.sem === 'AMARILLO').length + ' amarillo</b></div><div class="kpi"><span>Alertas</span><b class="' + (R.some((r) => r.alertas.length) ? 'trd' : '') + '">' + TBV.rows.reduce((s, r) => s + r.alertas.length, 0) + '</b></div></div>';
  h += '<h2>Órdenes de trabajo</h2><div class="tw"><table><thead><tr><th>Orden</th><th>Línea</th><th>Tipo</th><th>Estado</th><th class="n">Venta vigente</th><th class="n">Presupuesto vigente</th><th class="n">Encargo interno (g5)</th><th class="n">Comprometido</th><th class="n">Ejecutado</th><th class="n">Proyección (EAC)</th><th class="n">Absorción</th><th class="n">Resultado</th><th class="n">Margen</th><th class="n">Avance</th><th>Semáforo</th><th class="n">CPI</th><th class="n">SPI</th><th>Corte</th><th>Nivel</th><th>Alertas</th></tr></thead><tbody>' +
    TBV.rows.slice().sort((a, b) => String(a.linea).localeCompare(String(b.linea)) || String(a.codigo).localeCompare(String(b.codigo))).map((r) => r.error ? '<tr><td><a data-ot="' + esc(r.ot) + '">' + esc(r.codigo) + '</a></td><td colspan="19" class="trd">' + esc(r.error) + '</td></tr>' : '<tr><td><a data-ot="' + esc(r.ot) + '">' + esc(r.codigo) + '</a></td><td>' + esc(r.linea) + '</td><td>' + esc(r.tipo) + ' <small>' + esc(r.venta) + '</small></td><td>' + esc(r.estado || '—') + '</td><td class="n">' + lbf(r.ventaVig, 0) + '</td><td class="n">' + lbf(r.bac, 0) + '</td><td class="n">' + lbf(r.g5, 0) + '</td><td class="n">' + lbf(r.com, 0) + '</td><td class="n">' + lbf(r.eje, 0) + '</td><td class="n">' + lbf(r.eac, 0) + '</td><td class="n">' + lbf(r.abs, 0) + '</td><td class="n ' + (r.resultado < 0 ? 'trd' : '') + '">' + lbf(r.resultado, 0) + '</td><td class="n">' + lbp(r.margen) + '</td><td class="n">' + lbp(r.avance) + '</td><td>' + lbSemTag(r.sem) + '</td><td class="n">' + lbf(r.cpi, 2) + '</td><td class="n">' + lbf(r.spi, 2) + '</td><td>' + lbd(r.fecha) + '</td><td>' + esc(r.nivel) + '</td><td>' + (r.alertas.length ? '<small class="trd">' + r.alertas.map(esc).join('<br>') + '</small>' : '<small class="sub">—</small>') + '</td></tr>').join('') + '</tbody></table></div>';
  h += '<h2>Reporte mensual de carga por línea (F-02)</h2><div class="tw"><table><thead><tr><th>Línea</th><th class="n">Madres</th><th class="n">Hijas</th><th class="n">Venta externa</th><th class="n">Venta interna (hijas)</th><th class="n">EAC</th><th class="n">Absorción</th><th class="n">Resultado de la línea</th><th class="n">Rojo / amarillo</th><th class="n">Alertas</th></tr></thead><tbody>' + porLinea.map((x) => '<tr><td><b>' + esc(x.l) + '</b></td><td class="n">' + x.madres + '</td><td class="n">' + x.hijas + '</td><td class="n">' + lbf(x.vext, 0) + '</td><td class="n">' + lbf(x.vint, 0) + '</td><td class="n">' + lbf(x.eac, 0) + '</td><td class="n">' + lbf(x.abs, 0) + '</td><td class="n ' + (x.res < 0 ? 'trd' : '') + '">' + lbf(x.res, 0) + '</td><td class="n">' + x.rojo + ' / ' + x.am + '</td><td class="n">' + x.al + '</td></tr>').join('') +
    '</tbody><tfoot><tr><td><b>Σ líneas</b></td><td></td><td></td><td class="n"><b>' + lbf(vext, 0) + '</b></td><td class="n"><b>' + lbf(vint, 0) + '</b></td><td class="n"><b>' + lbf(eacT, 0) + '</b></td><td class="n"><b>' + lbf(absT, 0) + '</b></td><td class="n"><b>' + lbf(resLineas, 0) + '</b></td><td></td><td></td></tr></tfoot></table></div>';
  h += '<div class="tw" style="margin-top:12px"><table><thead><tr><th colspan="2">Consolidado y controles (la venta interna no genera comprobante ni IGV)</th></tr></thead><tbody><tr><td>Resultado consolidado = venta externa − (Σ EAC − Σ encargo interno de madres) − Σ absorción</td><td class="n"><b>' + lbf(resCons) + '</b></td></tr><tr><td>Control 1: Σ resultado de las líneas − consolidado</td><td class="n ' + (Math.abs(resLineas - resCons) > 1 ? 'trd' : '') + '">' + lbf(resLineas - resCons) + '</td></tr><tr><td>Control 2: venta interna de las hijas − encargo interno de las madres</td><td class="n ' + (Math.abs(vint - g5) > 1 ? 'trd' : '') + '">' + lbf(vint - g5) + '</td></tr></tbody></table></div>';
  return h + '<div class="sub" style="margin-top:8px">Calculado ' + (TBV.at ? TBV.at.toLocaleString('es-PE') : '') + '. Cada fila sale del libro de la orden al último corte registrado; sin cortes, al corte 1.</div>';
}

function vFicha() {
  const o = D.ots.find((x) => x.name === S.ot); if (!o) { S.view = 'cartera'; return vCartera(); }
  const s = seguimiento(o); const m = s.mon; const t = s.t;
  const hijas = D.ots.filter((x) => x.metasil_ot_madre === o.name).sort((x, y) => String(x.project_name).localeCompare(String(y.project_name)));
  const madre = o.metasil_ot_madre ? D.ots.find((x) => x.name === o.metasil_ot_madre) : null;
  let b = (porRecibir(o) && PUEDE_RECIBIR ? '<button class="btn pri" data-a="recibir">Acta de apertura · recibir</button>' : '') + (o.metasil_acta ? '<button class="btn" data-a="acta">Ver acta de apertura</button>' : '') + (o.metasil_tipo_ot !== 'Hija' ? '<button class="btn" data-a="contingencia">+ Consumo de contingencia</button>' : '') + '<button class="btn" data-a="ocambio">+ Orden de cambio</button><button class="btn" data-a="tareos">Tareos</button><button class="btn" data-a="nuevotareo">+ Tareo</button><button class="btn" data-a="parteequipo">+ Parte de equipo</button>' + (s.meta ? '<button class="btn" data-a="meta">Presupuesto META</button>' : '') + (o.metasil_propuesta ? '<button class="btn" data-a="propuesta">Propuesta</button>' : '') + '<button class="btn" data-a="form">Formulario de la OT</button>';
  let h = head(o.project_name || o.name, esc(D.cli[o.customer] || o.customer || 'Sin cliente') + ' · ' + esc(o.metasil_linea || 'sin línea') + (o.metasil_regimen ? ' · régimen ' + esc(o.metasil_regimen) : '') + ' · inicio ' + (o.expected_start_date ? fdate(o.expected_start_date) : 'por definir') + (madre ? ' · hija de <a data-ot="' + esc(madre.name) + '">' + esc(madre.project_name) + '</a>' : ''), b, '<a data-v="cartera">Cartera</a> › ' + esc(o.project_name || o.name));
  if (porRecibir(o)) h += '<div class="msg a">Comercial envió esta OT a Proyectos. Revísala y presiona «Recibir en Proyectos» para empezar a ejecutarla' + (hijas.length ? ' (se reciben también sus ' + hijas.length + ' OT hijas)' : '') + '.</div>';
  if (!s.meta) {
    h += '<div class="msg r">Esta OT no tiene Presupuesto META aprobado, así que no hay contra qué comparar. El META se crea cuando Comercial envía la propuesta ganada.</div>';
  } else {
    if (m === 'S/') h += '<div class="msg b">META en soles. Lo real se registra en dólares (moneda de la empresa) y se convierte con el tipo de cambio de la propuesta (' + fmt(D.tc[o.metasil_propuesta] || 0, 3) + ').</div>';
    h += '<div class="kpis"><div class="kpi"><span>META</span><b>' + m + ' ' + fmt(t.meta) + '</b><small>' + esc(s.meta.name) + ' · v' + esc(s.meta.version || 1) + '</small></div>' + (o.metasil_tipo_ot !== 'Hija' ? '<div class="kpi"><span>Contingencia</span><b>' + fmt(t.contDisp) + '</b><small>disponible de ' + fmt(t.contConst) + ' · consumida ' + fmt(t.cont) + '</small></div>' : '') + '<div class="kpi"><span>Comprometido (OC)</span><b>' + fmt(t.com) + '</b></div><div class="kpi"><span>Mano de obra</span><b>' + fmt(t.mo) + '</b></div><div class="kpi"><span>Ejecutado</span><b>' + fmt(t.eje) + '</b><small>Facturado ' + fmt(t.fac) + '</small></div><div class="kpi"><span>Saldo</span><b class="' + (t.saldo < 0 ? 'trd' : '') + '">' + fmt(t.saldo) + '</b>' + bar(t.usado) + '</div></div>';
    h += '<div class="toolbar"><div class="chips">' + [['libro', 'Libro de control'], ['obra', 'Partidas de obra'], ['tareo', 'Tareo diario'], ['pcf', 'Partida de control × fase'], ['partida', 'Por partida de control'], ['fase', 'Por fase'], ['item', 'Por ítem'], ['detalle', 'Detalle']].map((c) => '<button class="chip" data-g="' + c[0] + '" aria-pressed="' + (S.g === c[0]) + '">' + c[1] + '</button>').join('') + '<a class="chip" href="/desk/metasil/logistica?ot=' + encodeURIComponent(o.name) + '" target="_blank" rel="noopener" title="Status de procura de esta OT: qué falta comprar, OC, almacén y entregas (se actualiza en vivo)">🛒 Status de procura ↗</a></div></div>';
    if (S.g === 'libro') h += vLibro(o); else if (S.g === 'obra') h += vObra(o); else if (S.g === 'avance') h += vAvance(o); else if (S.g === 'tareo') h += vTareo(o); else if (S.g === 'curva') h += vCurva(o); else {
    const gs = agrupar(s.lineas, S.g);
    const col = S.g === 'fase' ? ['Fase'] : S.g === 'item' ? ['Ítem de OT'] : S.g === 'detalle' ? ['Ítem', 'Fase', 'Partida'] : S.g === 'pcf' ? ['Partida de control', 'Fase'] : ['Partida de control'];
    const lab = (x) => S.g === 'fase' ? '<td>' + esc(nomFase(x.fase)) + '</td>' : S.g === 'item' ? '<td>' + esc(nomItem(x.item_ot)) + '</td>' : S.g === 'detalle' ? '<td class="mono">' + esc((D.item[x.item_ot] || {}).codigo || x.item_ot) + '</td><td>' + esc(x.fase) + '</td><td>' + esc(nomPartida(x.partida)) + '</td>' : S.g === 'pcf' ? '<td>' + esc(nomPartida(x.partida)) + '</td><td>' + esc(nomFase(x.fase)) + '</td>' : '<td>' + esc(nomPartida(x.partida)) + '</td>';
    h += '<div class="tw"><table><thead><tr>' + col.map((c) => '<th>' + c + '</th>').join('') + '<th class="n">META</th><th class="n">+ Contingencia</th><th class="n">Comprometido</th><th class="n">Mano de obra</th><th class="n">Salidas</th><th class="n">Ejecutado</th><th class="n">Saldo</th><th>Uso</th></tr></thead><tbody>' +
      gs.map((x) => { const bm = x.meta + N(x.cont); const u = bm ? (x.com + x.mo) / bm : (x.com + x.mo > 0 ? 9 : 0); return '<tr>' + lab(x) + '<td class="n">' + fmt(x.meta) + '</td><td class="n">' + (N(x.cont) ? fmt(x.cont) : '—') + '</td><td class="n">' + fmt(x.com) + '</td><td class="n">' + fmt(x.mo) + '</td><td class="n">' + fmt(x.sal) + '</td><td class="n">' + fmt(x.eje) + '</td><td class="n ' + (x.saldo < 0 ? 'trd' : '') + '">' + fmt(x.saldo) + '</td><td class="pb">' + bar(u) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><td colspan="' + col.length + '"><b>Total</b></td><td class="n"><b>' + fmt(t.meta) + '</b></td><td class="n"><b>' + fmt(t.cont) + '</b></td><td class="n"><b>' + fmt(t.com) + '</b></td><td class="n"><b>' + fmt(t.mo) + '</b></td><td class="n"><b>' + fmt(t.sal) + '</b></td><td class="n"><b>' + fmt(t.eje) + '</b></td><td class="n"><b>' + fmt(t.saldo) + '</b></td><td></td></tr></tfoot></table></div>';
    }
  }
  if (s.fuera.length) {
    h += '<h2>Gasto fuera del META</h2><div class="sub">Costos imputados a esta OT con un ítem, fase o partida que no está en su Presupuesto META. Hay que corregir la imputación o aprobar un adicional.</div>';
    h += '<div class="tw"><table><thead><tr><th>Ítem</th><th>Fase</th><th>Partida</th><th class="n">Comprometido</th><th class="n">Mano de obra</th><th class="n">Salidas</th></tr></thead><tbody>' +
      s.fuera.map((x) => '<tr><td class="mono">' + esc(x.item_ot || 'sin ítem') + '</td><td>' + esc(x.fase || 'sin fase') + '</td><td>' + esc(x.partida ? nomPartida(x.partida) : 'sin partida') + '</td><td class="n">' + fmt(x.com) + '</td><td class="n">' + fmt(x.mo) + '</td><td class="n">' + fmt(x.sal) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  if (hijas.length) {
    h += '<h2>OT hijas</h2><div class="tw"><table><thead><tr><th>OT</th><th>Línea</th><th class="n">META</th><th class="n">Saldo</th><th>Uso</th><th>Estado</th></tr></thead><tbody>' +
      hijas.map((x) => { const sx = seguimiento(x); return '<tr class="pick" data-ot="' + esc(x.name) + '"><td class="mono"><b>' + esc(x.project_name) + '</b></td><td>' + esc(x.metasil_linea || '—') + '</td><td class="n">' + (sx.meta ? sx.mon + ' ' + fmt(sx.t.meta) : '—') + '</td><td class="n">' + (sx.meta ? fmt(sx.t.saldo) : '—') + '</td><td class="pb">' + (sx.meta ? bar(sx.t.usado) : '') + '</td><td>' + stag(semaforo(sx)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  return shell(h);
}
function render() {
  if (!S.loaded) { host.innerHTML = shell('<div class="empty">Cargando cartera de OT…</div>'); return; }
  if (MODE === 'PROY' && (S.view === 'aprob' || S.view === 'resultado')) S.view = 'cartera';
  let html = S.view === 'tablero' && MODE === 'PMO' ? vTablero() : S.view === 'ficha' ? vFicha() : S.view === 'aprob' ? vAprob() : S.view === 'resultado' ? vResultado() : vCartera();
  html = html.replace(/<button[^>]*data-a="([a-z]+)"[^>]*>[\s\S]*?<\/button>/g, (m, a) => MODE_OCULTA.indexOf(a) >= 0 ? '' : m);
  if (MODE === 'PMO') html = html.replace(/Proyectos › /g, 'PMO › ');
  if (MODE === 'PROY') html = html.replace(/Cartera de OT/g, 'Mis OT').replace('Cada OT con su Presupuesto META frente a lo real', 'Las OT que la PMO ya recibió con su acta: aquí se piden materiales y se registra lo ejecutado. Cada OT con su Presupuesto META frente a lo real');
  host.innerHTML = html;
}
async function recibir(o) {
  // MS-PMO-PR-03 §5: ninguna OT empieza sin reunión de apertura; el acta F-01 congela la línea base
  S.busy = true; render();
  try {
    const ya = await list('Acta de Apertura OT', { filters: [['ot', '=', o.name], ['docstatus', '<', 2]], fields: ['name'] });
    if (ya.length) { S.busy = false; render(); frappe.set_route('Form', 'Acta de Apertura OT', ya[0].name); return; }
    const pj = await call('frappe.client.get', { doctype: 'Project', name: o.name });
    const P = pj.metasil_propuesta ? await call('frappe.client.get', { doctype: 'Propuesta', name: pj.metasil_propuesta }) : {};
    const m = D.metas[o.name]; const lin = (m && m.lineas) || [];
    const hija = pj.metasil_tipo_ot === 'Hija';
    const fasesU = [...new Set(lin.map((l) => l.fase).filter(Boolean))];
    { const gF = ({ 'PROY-SA': 'PROY-08', 'PROY-PU': 'PROY-08', 'OPE': 'OPE-08', 'PROY-OP': 'OPE-08', 'FAB': 'FAB-11', 'ING': 'ING-01', 'INV': 'INV-01' })[pj.metasil_linea] || 'GG'; if (!fasesU.includes(gF)) fasesU.push(gF); } /* A-01: la fase de gestión de la línea de la OT */
    const its = Object.values(D.item).filter((x) => x.ot === o.name).map((x) => x.codigo + ' · ' + (x.entregable || ''));
    const encs = await list('Partida de OT', { filters: [['ot', '=', hija ? pj.metasil_ot_madre : o.name], ['tipo', '=', 'Encargo a OT hija']], fields: ['clave', 'descripcion', 'monto_meta', 'ot_hija'] });
    const LN = { FAB: 'Fabricación metalmecánica', ING: 'Ingeniería', INV: 'Investigaciones metalúrgicas' };
    await frappe.model.with_doctype('Acta de Apertura OT');
    const doc = frappe.model.get_new_doc('Acta de Apertura OT');
    Object.assign(doc, {
      ot: o.name, ot_nombre: o.project_name, tipo: hija ? 'Hija' : (pj.metasil_linea_negocio === 'Proyectos y operación de plantas' || !pj.metasil_linea_negocio ? 'Madre de proyecto' : 'Madre directa de línea'),
      propuesta: pj.metasil_propuesta || null, ot_madre: pj.metasil_ot_madre || null, linea_negocio: pj.metasil_linea_negocio || '', venta: pj.metasil_venta || (hija ? 'INTERNA' : 'EXTERNA'),
      oc_cliente: pj.metasil_oc_numero ? (pj.metasil_oc_tipo || 'OC') + ' ' + pj.metasil_oc_numero : (P.oc_numero ? (P.oc_tipo || 'OC') + ' ' + P.oc_numero : ''),
      fecha_reunion: frappe.datetime.get_today(), fecha_inicio: pj.expected_start_date || null,
      convoca: frappe.session.user_fullname || frappe.session.user, entrega: hija ? 'Responsable de la OT madre' : 'Gerencia Comercial',
      alcance: hija ? (((P.cotizaciones || []).find((c) => c.cotizacion === pj.metasil_cotizacion) || {}).alcance || '') : (P.alcance || ''), exclusiones: hija ? '' : (P.exclusiones || ''),
      plazo: N(P.plazo_meses) || null, plazo_unidad: 'meses',
      fases: fasesU.map((f) => nomFase(f)).join('\n'), items: its.join('\n'),
      presupuesto_meta: m ? m.name : null, moneda: m ? m.moneda : '', linea_base: lin.reduce((t, l) => t + N(l.monto_meta), 0),
      contingencia: hija ? 0 : N(P.contingencia), valor_asignado: hija ? N((encs.find((e) => e.ot_hija === o.name) || {}).monto_meta) : 0
    });
    if (!hija) encs.forEach((e) => { const h = D.ots.find((x) => x.name === e.ot_hija) || {}; const c = frappe.model.add_child(doc, 'encargos'); Object.assign(c, { ot_hija: e.ot_hija || null, linea: LN[h.metasil_linea] || h.metasil_linea || '', alcance: (e.descripcion || '').slice(0, 140), valor_asignado: N(e.monto_meta), ejecucion: 'Interna' }); });
    S.busy = false; render();
    frappe.set_route('Form', 'Acta de Apertura OT', doc.name);
  } catch (e) { S.busy = false; render(); frappe.msgprint('No se pudo preparar el acta: ' + esc((e && e.message) || e)); }
}
async function recargar() { S.busy = true; try { await cargar(); } catch (e) { frappe.msgprint('No se pudo cargar: ' + ((e && e.message) || e)); } S.busy = false; render(); }

host.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-v],[data-ot],[data-a],[data-f],[data-g],[data-pot]'); if (!t || S.busy) return;
  if (t.dataset.v) { S.view = t.dataset.v; render(); return; }
  if (t.dataset.ot) { S.ot = t.dataset.ot; S.view = 'ficha'; render(); host.scrollIntoView({ block: 'start' }); return; }
  if (t.dataset.f) { S.f = t.dataset.f; render(); return; }
  if (t.dataset.g) { S.g = t.dataset.g; render(); return; }
  if (t.dataset.pot) { S.pot = S.pot === t.dataset.pot ? null : t.dataset.pot; render(); return; }
  const a = t.dataset.a; if (MODE_OCULTA.indexOf(a) >= 0) return; const o = D.ots.find((x) => x.name === S.ot) || {};
  if (a === 'recargar') { S.loaded = false; render(); recargar(); }
  else if (a === 'tbrecalc') { TBV.rows = null; render(); }
  else if (a === 'crearmr') crearMR(o);
  else if (a === 'noprev') noPrevisto(o);
  else if (a === 'verreq') frappe.set_route('List', 'Material Request', { metasil_ot: S.ot });
  else if (a === 'abrirmr') frappe.set_route('Form', 'Material Request', t.dataset.mr);
  else if (a === 'aprobmr') decidirMR(t.dataset.mr, true);
  else if (a === 'rechmr') decidirMR(t.dataset.mr, false);
  else if (a === 'tareos') frappe.set_route('List', 'Timesheet', { metasil_ot: S.ot });
  else if (a === 'nuevotareo') { S.g = 'tareo'; render(); }
  else if (a === 'parteequipo') frappe.new_doc('Parte de Equipo', {});
  else if (a === 'meta' && D.metas[S.ot]) frappe.set_route('Form', 'Presupuesto META', D.metas[S.ot].name);
  else if (a === 'propuesta' && o.metasil_propuesta) frappe.set_route('Form', 'Propuesta', o.metasil_propuesta);
  else if (a === 'form') frappe.set_route('Form', 'Project', S.ot);
  else if (a === 'recibir') recibir(o);
  else if (a === 'acta') frappe.set_route('Form', 'Acta de Apertura OT', o.metasil_acta);
  else if (a === 'contingencia') frappe.new_doc('Consumo de Contingencia', { ot: o.name });
  else if (a === 'ocambio') frappe.new_doc('Orden de Cambio OT', { ot: o.name });
});
host.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.pq) { S.pedir[t.dataset.pq] = t.value; return; }
  if (t.hasAttribute('data-q')) { S.q = t.value; const pos = t.selectionStart; render(); const n = host.querySelector('[data-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
});
render();
recargar();
})();
