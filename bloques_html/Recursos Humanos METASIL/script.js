// ===== METASIL ERP · Módulo Recursos Humanos (bloque del espacio "Recursos Humanos") =====
(function () {
const R = root_element;
const host = R.querySelector('#rh-app');
if (!host) return;
if (!document.getElementById('cm-fonts')) {
  const l = document.createElement('link'); l.id = 'cm-fonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
}
if (!document.getElementById('rh-global')) {
  const st = document.createElement('style'); st.id = 'rh-global';
  st.textContent = 'body.rh-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('rh-wide', /recursos-humanos/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('rh-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const toast = (m, ind) => frappe.show_alert({ message: m, indicator: ind || 'green' }, 5);
const roles = frappe.user_roles || [];
const can = (rs) => rs.some((x) => roles.includes(x));
const PUEDE_EDITAR = can(['HR Manager', 'System Manager']);
const PUEDE_APROBAR = can(['Gerencia General', 'System Manager']);
const PUEDE_PUBLICAR = frappe.model.can_write('Item');
const EDITABLE = (d) => !!d && PUEDE_EDITAR && (d.estado === 'Borrador' || d.estado === 'Por aprobar');
const S = { view: 'bandas', rev: null, revs: [], doc: null, niv: [], cg: [], cond: [], items: {}, q: '', fn: '', pub: null, dirty: false, loaded: false, busy: false };
const tarifa = (b) => { const h = N(b.horas_base) || 1; return b.familia === 'CC' ? (N(b.referencia) * N(b.factor) + N(b.monto_fijo_dia)) / h : N(b.referencia) * N(b.factor) / h; };
const ST = { 'Borrador': 'gy', 'Por aprobar': 'am', 'Aprobada': 'ok', 'Reemplazada': 'gy' };
const stag = (e) => '<span class="st ' + (ST[e] || 'gy') + '">' + esc(e) + '</span>';
const vigLabel = (d) => d.name + ' · desde ' + fdate(d.vigente_desde);

async function cargarRevs() {
  S.revs = await list('Revision de Escalafon', { fields: ['name', 'estado', 'vigente_desde', 'vigente_hasta', 'publicado_el'], order_by: 'vigente_desde desc, creation desc' });
  if (!S.rev || !S.revs.find((r) => r.name === S.rev)) { const a = S.revs.find((r) => r.estado === 'Aprobada' && r.publicado_el) || S.revs[0]; S.rev = a && a.name; }
  S.doc = S.rev ? await call('frappe.client.get', { doctype: 'Revision de Escalafon', name: S.rev }) : null;
  S.dirty = false;
}
async function cargarTodo() {
  await cargarRevs();
  S.niv = await list('Nivel de Cargo', { fields: ['name', 'banda_cc', 'banda_rg', 'criterio', 'orden'], order_by: 'orden asc' });
  S.cond = await list('Condicion de Obra', { fields: ['name', 'condicion', 'aplica_a', 'tipo', 'valor', 'valor_texto', 'como_aplica', 'quien_activa', 'fuente', 'activa'], order_by: 'name asc' });
  S.cg = await list('Cargo de Escalafon', { fields: ['name', 'cargo', 'denominacion', 'nivel', 'regimenes', 'familia'], order_by: 'cargo asc' });
  const it = await list('Item', { filters: { metasil_naturaleza: 'Cargo' }, fields: ['name', 'item_name', 'metasil_regimen_laboral', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_tarifa_vigencia'] });
  S.items = {}; it.forEach((i) => { S.items[i.name] = i; });
  S.loaded = true;
}
const bandaMap = (d) => { const m = {}; (((d || S.doc) && (d || S.doc).bandas) || []).forEach((b) => { m[b.banda] = b; }); return m; };
const nivMap = () => { const m = {}; S.niv.forEach((n) => { m[n.name] = n; }); return m; };
function tarifasCargo(c, B, NV) {
  const n = NV[c.nivel]; if (!n) return null;
  const bc = c.regimenes === 'RG' ? null : B[n.banda_cc]; const br = B[n.banda_rg];
  return { cc: bc ? tarifa(bc) : 0, rg: br ? tarifa(br) : 0, bcc: bc ? bc.banda : '—', brg: br ? br.banda : (n.banda_rg || '—') };
}
function head(t, sub, btns) {
  return '<div class="head"><div class="t"><div class="crumb">Recursos Humanos › ' + esc(t) + '</div><h1>' + esc(t) + '</h1><div class="sub">' + sub + '</div></div><div class="row">' + (btns || '') + '</div></div>';
}
function revChips() {
  return '<div class="chips">' + S.revs.map((r) => '<button class="chip" data-rev="' + esc(r.name) + '" aria-pressed="' + (r.name === S.rev) + '">' + esc(r.name) + ' <i>' + esc(r.estado) + (r.publicado_el ? ' · publicada' : '') + '</i></button>').join('') + '</div>';
}
function shell(inner) {
  const nav = [['bandas', 'Escalafón y bandas'], ['cargos', 'Cargos y niveles'], ['niveles', 'Equivalencia de niveles'], ['condiciones', 'Condiciones de obra'], ['publicar', 'Publicar al catálogo']];
  return '<div class="app"><nav class="nav"><div class="brand"><div class="logo">RH</div><div><b>METASIL</b><small>Recursos Humanos</small></div></div><div class="navh">Escalafón</div>' +
    nav.map((n) => '<button data-v="' + n[0] + '"' + (S.view === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</button>').join('') +
    '<div class="navh">Personal</div><button data-a="empleados">Trabajadores (empleados)</button><button data-a="nuevoemp">+ Nuevo trabajador</button>' +
    '<div class="navh">Confidencial</div><div style="padding:0 10px;font-size:12px;line-height:1.5;color:#A9B2BC">Solo RRHH, Adm. y Finanzas y Gerencia General. Oficina Técnica solo ve la tarifa publicada en el catálogo.</div></nav><main class="main">' + inner + '</main></div>';
}
const num = (v, dd) => { if (v == null || v === '') return ''; return (+v).toFixed(dd).replace(/\.?0+$/, ''); };

function vBandas() {
  const d = S.doc;
  if (!d) return shell(head('Escalafón y bandas', 'Aún no hay revisiones del escalafón.', PUEDE_EDITAR ? '<button class="btn pri" data-a="nueva">Crear revisión</button>' : ''));
  const ed = EDITABLE(d); const NV = nivMap(); const cnt = {};
  S.cg.forEach((c) => { const n = NV[c.nivel]; if (!n) return; if (c.regimenes !== 'RG' && n.banda_cc) cnt[n.banda_cc] = (cnt[n.banda_cc] || 0) + 1; cnt[n.banda_rg] = (cnt[n.banda_rg] || 0) + 1; });
  let b = '';
  if (ed) b += '<button class="btn pri" data-a="guardar"' + (S.dirty ? '' : ' disabled') + '>Guardar cambios</button>';
  if (PUEDE_EDITAR && d.estado === 'Borrador') b += '<button class="btn" data-a="enviar">Enviar a aprobación</button>';
  if (PUEDE_APROBAR && d.estado === 'Por aprobar') b += '<button class="btn ok" data-a="aprobar">Aprobar revisión</button>';
  if (PUEDE_EDITAR) b += '<button class="btn" data-a="nueva">Nueva revisión</button>';
  b += '<button class="btn" data-a="form">Abrir formulario</button>';
  let h = head('Escalafón y bandas', 'MS-RRHH-PR-06-A-01. Cada revisión es una vigencia: no se borra, la reemplaza la siguiente.', b);
  h += revChips();
  h += '<div class="kpis"><div class="kpi"><span>Estado</span><b>' + stag(d.estado) + '</b></div><div class="kpi"><span>Vigencia</span><b style="font-size:15px">' + fdate(d.vigente_desde) + ' – ' + fdate(d.vigente_hasta) + '</b></div><div class="kpi"><span>Aprobada por</span><b>' + esc(d.aprobado_por || '—') + '</b><small>' + (d.fecha_aprobacion ? fdate(d.fecha_aprobacion) : 'Pendiente') + '</small></div><div class="kpi"><span>Publicada al catálogo</span><b>' + (d.publicado_el ? fdate(d.publicado_el) : 'No') + '</b></div></div>';
  if (!ed) h += '<div class="msg b">' + ((d.estado === 'Aprobada' || d.estado === 'Reemplazada') ? 'Esta revisión ya está aprobada y no se edita. Para cambiar montos, crea una <b>Nueva revisión</b>: copia esta y queda en borrador.' : 'Solo Recursos Humanos edita las bandas.') + '</div>';
  if (S.dirty) h += '<div class="msg a">Hay cambios sin guardar.</div>';
  h += '<div class="msg b">Tarifa CC = (jornal de referencia × factor + monto fijo) ÷ horas por día. Tarifa GO y GE = remuneración de referencia × factor ÷ horas productivas del mes. El mínimo y el máximo delimitan la negociación; la tarifa sale de la referencia.</div>';
  const inp = (i, f, v, dd, w) => ed ? '<input data-bi="' + i + '" data-bf="' + f + '" inputmode="decimal" value="' + esc(num(v, dd)) + '" style="min-height:32px;text-align:right;width:' + (w || 100) + 'px">' : fmt(v, dd > 2 ? 4 : 2);
  const fams = [['CC', 'Construcción civil · jornal diario (S/ por día)'], ['GO', 'Régimen general · obreros · mensual (S/ por mes)'], ['GE', 'Régimen general · empleados · mensual (S/ por mes)']];
  h += '<div class="tw" style="max-height:none"><table style="min-width:1100px"><thead><tr><th>Banda</th><th>Denominación</th><th class="n">Mínimo</th><th class="n">Referencia</th><th class="n">Máximo</th><th class="n">Factor</th><th class="n">Monto fijo S/ día</th><th class="n">Horas base</th><th class="n">Tarifa S/ h</th><th class="n">Cargos</th></tr></thead><tbody>';
  fams.forEach((f) => {
    h += '<tr class="g2"><td colspan="10">' + f[1] + '</td></tr>';
    d.bandas.forEach((x, i) => {
      if (x.familia !== f[0]) return;
      const bad = N(x.minimo) > N(x.referencia) || N(x.referencia) > N(x.maximo);
      h += '<tr><td class="mono">' + esc(x.banda) + '</td><td>' + esc(x.denominacion) + '</td><td class="n">' + inp(i, 'minimo', x.minimo, 2) + '</td><td class="n">' + inp(i, 'referencia', x.referencia, 2) + '</td><td class="n">' + inp(i, 'maximo', x.maximo, 2) + '</td><td class="n">' + inp(i, 'factor', x.factor, 6, 110) + '</td><td class="n">' + (f[0] === 'CC' ? inp(i, 'monto_fijo_dia', x.monto_fijo_dia, 2, 80) : '—') + '</td><td class="n">' + inp(i, 'horas_base', x.horas_base, 4, 100) + '</td><td class="n"><b data-bt="' + i + '">' + fmt(tarifa(x), 2) + '</b><div data-bw="' + i + '" class="note a"' + (bad ? '' : ' hidden') + '>Referencia fuera de mín–máx</div></td><td class="n">' + (cnt[x.banda] || 0) + '</td></tr>';
    });
  });
  h += '</tbody></table></div>';
  return shell(h);
}

function vCargos() {
  const B = bandaMap(), NV = nivMap(); const q = S.q.toLowerCase();
  const rows = S.cg.filter((c) => (!S.fn || (S.fn === '__sin' ? !c.nivel : c.nivel === S.fn)) && (!q || (c.cargo + ' ' + (c.denominacion || '')).toLowerCase().includes(q)));
  const sin = Object.keys(S.items).filter((k) => !S.cg.find((c) => c.cargo === k));
  let h = head('Cargos y niveles', 'Oficina Técnica crea el cargo en el catálogo; Recursos Humanos le asigna el nivel. El nivel y el régimen del presupuesto definen la banda. Tarifas según <b>' + esc(S.rev || '—') + '</b>.', '');
  if (sin.length) h += '<div class="msg a"><b>' + sin.length + ' cargo(s) del catálogo sin nivel:</b> ' + sin.slice(0, 12).map((k) => esc(S.items[k].item_name)).join(', ') + (sin.length > 12 ? '…' : '') + (PUEDE_EDITAR ? ' <button class="btn" data-a="altas" style="min-height:32px;margin-left:8px">Traerlos para asignar nivel</button>' : '') + '</div>';
  h += '<div class="row"><input data-q placeholder="Buscar por código o denominación" value="' + esc(S.q) + '" style="max-width:340px"><select data-fn style="max-width:260px"><option value="">Todos los niveles</option><option value="__sin"' + (S.fn === '__sin' ? ' selected' : '') + '>Sin nivel</option>' + S.niv.map((n) => '<option' + (S.fn === n.name ? ' selected' : '') + '>' + esc(n.name) + '</option>').join('') + '</select><span class="sub">' + rows.length + ' de ' + S.cg.length + ' cargos</span></div>';
  h += '<div class="tw"><table style="min-width:1150px"><thead><tr><th>Código</th><th>Denominación</th><th>Nivel</th><th>Regímenes</th><th>Banda CC</th><th class="n">Tarifa CC S/ h</th><th>Banda RG</th><th class="n">Tarifa RG S/ h</th><th>En el catálogo</th></tr></thead><tbody>';
  rows.forEach((c) => {
    const t = tarifasCargo(c, B, NV); const it = S.items[c.cargo] || {};
    const same = t && Math.abs(t.cc - N(it.metasil_tarifa_cc)) < 0.005 && Math.abs(t.rg - N(it.metasil_tarifa_rg)) < 0.005;
    const nivSel = PUEDE_EDITAR ? '<select data-cn="' + esc(c.name) + '" data-cf="nivel" style="min-height:32px"><option value=""></option>' + S.niv.map((n) => '<option' + (c.nivel === n.name ? ' selected' : '') + '>' + esc(n.name) + '</option>').join('') + '</select>' : esc(c.nivel || '—');
    const regSel = PUEDE_EDITAR ? '<select data-cn="' + esc(c.name) + '" data-cf="regimenes" style="min-height:32px">' + ['CC · RG', 'RG'].map((o) => '<option' + (c.regimenes === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>' : esc(c.regimenes || '—');
    h += '<tr><td class="mono">' + esc(c.cargo) + '</td><td>' + esc(c.denominacion) + '</td><td>' + nivSel + '</td><td>' + regSel + '</td><td class="mono">' + (t ? esc(t.bcc) : '—') + '</td><td class="n">' + (t && t.cc ? fmt(t.cc, 2) : '—') + '</td><td class="mono">' + (t ? esc(t.brg) : '—') + '</td><td class="n">' + (t && t.rg ? fmt(t.rg, 2) : '—') + '</td><td>' + (!t ? '<span class="st rd">Sin nivel</span>' : same ? '<span class="st ok">Igual</span>' : '<span class="st am">CC ' + fmt(it.metasil_tarifa_cc, 2) + ' · RG ' + fmt(it.metasil_tarifa_rg, 2) + '</span>') + '</td></tr>';
  });
  h += '</tbody></table></div>';
  return shell(h);
}

function vNiveles() {
  const bs = (S.doc && S.doc.bandas) || [];
  const cc = bs.filter((b) => b.familia === 'CC').map((b) => b.banda); const rg = bs.filter((b) => b.familia !== 'CC').map((b) => b.banda).concat(['GG']);
  const cnt = {}; S.cg.forEach((c) => { cnt[c.nivel] = (cnt[c.nivel] || 0) + 1; });
  const sel = (n, f, opts) => PUEDE_EDITAR ? '<select data-nv="' + esc(n.name) + '" data-nf="' + f + '" style="min-height:32px"><option value="">—</option>' + opts.map((o) => '<option' + (n[f] === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>' : esc(n[f] || '—');
  let h = head('Equivalencia de niveles', 'El régimen no lo fija el cargo: lo fija el presupuesto. Un soldador en obra de construcción va a CC-06; el mismo soldador en el taller va a GO-08.', '');
  h += '<div class="tw" style="max-height:none"><table><thead><tr><th>Nivel del cargo</th><th>Banda si el presupuesto es de construcción civil</th><th>Banda si el presupuesto es de régimen general</th><th class="n">Cargos</th><th>Criterio</th></tr></thead><tbody>';
  S.niv.forEach((n) => { h += '<tr><td><b>' + esc(n.name) + '</b></td><td>' + sel(n, 'banda_cc', cc) + '</td><td>' + sel(n, 'banda_rg', rg) + '</td><td class="n">' + (cnt[n.name] || 0) + '</td><td class="sub">' + esc(n.criterio) + '</td></tr>'; });
  h += '</tbody></table></div>';
  return shell(h);
}

function vCondiciones() {
  const esPct = (c) => /%|factor/i.test(c.tipo || '');
  let h = head('Condiciones de obra', 'No forman parte de la tarifa base. Oficina Técnica activa las que correspondan a cada presupuesto (siguiente fase). Aquí RRHH mantiene sus valores.', '');
  h += '<div class="tw" style="max-height:none"><table style="min-width:1100px"><thead><tr><th>Código</th><th>Condición</th><th>Aplica a</th><th>Tipo</th><th class="n">Valor</th><th>Cómo se aplica</th><th>Quién la activa</th><th>Activa</th></tr></thead><tbody>';
  S.cond.forEach((c) => {
    const v = esPct(c) ? num(N(c.valor) * 100, 4) : num(c.valor, 2);
    const val = c.valor_texto ? esc(c.valor_texto) : PUEDE_EDITAR ? '<input data-cd="' + esc(c.name) + '" data-pct="' + (esPct(c) ? 1 : 0) + '" value="' + esc(v) + '" inputmode="decimal" style="min-height:32px;width:90px;text-align:right"> ' + (esPct(c) ? '%' : 'S/') : (v + (esPct(c) ? ' %' : ''));
    h += '<tr><td class="mono">' + esc(c.name) + '</td><td>' + esc(c.condicion) + '<div class="sub">' + esc(c.fuente) + '</div></td><td>' + esc(c.aplica_a) + '</td><td>' + esc(c.tipo) + '</td><td class="n">' + val + '</td><td class="sub">' + esc(c.como_aplica) + '</td><td>' + esc(c.quien_activa) + '</td><td>' + (PUEDE_EDITAR ? '<input type="checkbox" data-ca="' + esc(c.name) + '"' + (c.activa ? ' checked' : '') + ' style="width:18px;min-height:18px">' : (c.activa ? 'Sí' : 'No')) + '</td></tr>';
  });
  h += '</tbody></table></div>';
  return shell(h);
}

let PUBDOC = null;
function cambiosDe(d) {
  const B = bandaMap(d), NV = nivMap(); const lab = vigLabel(d); const ch = []; const sinNivel = [];
  S.cg.forEach((c) => {
    const t = tarifasCargo(c, B, NV); const it = S.items[c.cargo]; if (!it) return;
    if (!t) { sinNivel.push(c); return; }
    const dc = Math.abs(t.cc - N(it.metasil_tarifa_cc)) >= 0.0001, dr = Math.abs(t.rg - N(it.metasil_tarifa_rg)) >= 0.0001;
    if (dc || dr || it.metasil_tarifa_vigencia !== lab) ch.push({ c: c, it: it, t: t, dif: dc || dr });
  });
  return { ch: ch, sinNivel: sinNivel, lab: lab };
}
function vPublicar() {
  const aprob = S.revs.filter((r) => r.estado === 'Aprobada');
  let h = head('Publicar al catálogo', 'Copia al catálogo de recursos solo la tarifa por hora de cada cargo (CC y RG) y su vigencia. Las bandas, los factores y los niveles se quedan en Recursos Humanos.', '');
  if (!aprob.length) {
    const pa = S.revs.find((r) => r.estado === 'Por aprobar');
    h += '<div class="msg a">No hay revisiones aprobadas. Solo se publica una revisión que Gerencia General haya aprobado.' + (pa ? ' <b>' + esc(pa.name) + '</b> está por aprobar.' : '') + '</div>';
    h += '<div class="msg b">Nota: el catálogo ya tiene hoy las tarifas de Rev. 01 (carga inicial del Excel). Al aprobarse, publícala aquí para que quede registrada la vigencia en cada cargo.</div>';
    return shell(h);
  }
  if (!S.pub || !aprob.find((r) => r.name === S.pub)) S.pub = aprob[0].name;
  h += '<div class="row"><label style="max-width:360px">Revisión a publicar<select data-pub>' + aprob.map((r) => '<option' + (r.name === S.pub ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></label></div>';
  if (!PUBDOC || PUBDOC.name !== S.pub) { h += '<div class="load">Calculando…</div>'; return shell(h); }
  const r = cambiosDe(PUBDOC); const nd = r.ch.filter((x) => x.dif);
  h += '<div class="kpis"><div class="kpi"><span>Cargos a actualizar</span><b>' + r.ch.length + '</b><small>' + nd.length + ' con tarifa distinta</small></div><div class="kpi"><span>Vigencia que se grabará</span><b style="font-size:15px">' + esc(r.lab) + '</b></div><div class="kpi"><span>Cargos sin nivel</span><b>' + r.sinNivel.length + '</b><small>No se tocan</small></div></div>';
  if (PUBDOC.vigente_desde && PUBDOC.vigente_desde > frappe.datetime.get_today()) h += '<div class="msg a">Esta revisión entra en vigencia el ' + fdate(PUBDOC.vigente_desde) + '. Si la publicas hoy, los presupuestos que se coticen desde ahora ya usarán estas tarifas.</div>';
  if (PUBDOC.publicado_el) h += '<div class="msg g">Esta revisión ya se publicó el ' + fdate(PUBDOC.publicado_el) + '.</div>';
  if (!PUEDE_PUBLICAR) h += '<div class="msg r">Tu usuario no tiene permiso para escribir en el catálogo de ítems. Pide a un administrador del ERP que publique, o que te dé el rol que permite editar ítems.</div>';
  else if (r.ch.length) h += '<div class="row"><button class="btn pri" data-a="publicar">Publicar ' + r.ch.length + ' cargo(s) al catálogo</button></div>';
  else h += '<div class="msg g">El catálogo ya está al día con esta revisión.</div>';
  if (nd.length) {
    h += '<div class="tw"><table><thead><tr><th>Código</th><th>Cargo</th><th class="n">CC hoy</th><th class="n">CC nueva</th><th class="n">RG hoy</th><th class="n">RG nueva</th></tr></thead><tbody>';
    nd.forEach((x) => { h += '<tr><td class="mono">' + esc(x.c.cargo) + '</td><td>' + esc(x.c.denominacion) + '</td><td class="n">' + fmt(x.it.metasil_tarifa_cc, 2) + '</td><td class="n"><b>' + fmt(x.t.cc, 2) + '</b></td><td class="n">' + fmt(x.it.metasil_tarifa_rg, 2) + '</td><td class="n"><b>' + fmt(x.t.rg, 2) + '</b></td></tr>'; });
    h += '</tbody></table></div>';
  }
  return shell(h);
}

async function render() {
  try {
    if (!S.loaded) { host.innerHTML = '<div class="load">Cargando escalafón…</div>'; await cargarTodo(); }
    const V = { bandas: vBandas, cargos: vCargos, niveles: vNiveles, condiciones: vCondiciones, publicar: vPublicar }[S.view] || vBandas;
    host.innerHTML = V();
    if (S.view === 'publicar' && S.pub && (!PUBDOC || PUBDOC.name !== S.pub)) { PUBDOC = await call('frappe.client.get', { doctype: 'Revision de Escalafon', name: S.pub }); host.innerHTML = vPublicar(); }
  } catch (e) {
    host.innerHTML = '<div class="app"><main class="main"><div class="msg r">No se pudo cargar el escalafón. Puede que tu usuario no tenga acceso a Recursos Humanos.<br>' + esc((e && e.message) || e) + '</div></main></div>';
  }
}
const conDescarte = (fn) => { if (!S.dirty) return fn(); frappe.confirm('Hay cambios sin guardar en las bandas. ¿Descartarlos?', async () => { await cargarRevs(); fn(); }); };

async function guardar(extra) {
  const d = S.doc;
  const malos = d.bandas.filter((b) => N(b.minimo) > N(b.referencia) || N(b.referencia) > N(b.maximo) || !N(b.factor) || !N(b.horas_base));
  if (malos.length) { frappe.msgprint('Revisa estas bandas: ' + malos.map((b) => b.banda).join(', ') + '. La referencia debe estar entre el mínimo y el máximo, y el factor y las horas no pueden ser cero.'); return false; }
  d.bandas.forEach((b) => { b.tarifa_hora = tarifa(b); });
  Object.assign(d, extra || {});
  S.doc = await call('frappe.client.save', { doc: d });
  S.dirty = false; PUBDOC = null;
  await cargarRevs();
  return true;
}
async function nueva() {
  const base = S.doc;
  const nros = S.revs.map((r) => parseInt(String(r.name).replace(/\D/g, ''), 10)).filter((x) => !isNaN(x));
  const sug = 'Rev. ' + String((nros.length ? Math.max.apply(null, nros) : 0) + 1).padStart(2, '0');
  frappe.prompt([
    { fieldname: 'revision', label: 'Nombre de la revisión', fieldtype: 'Data', reqd: 1, default: sug },
    { fieldname: 'vigente_desde', label: 'Vigente desde', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'vigente_hasta', label: 'Vigente hasta', fieldtype: 'Date' },
    { fieldname: 'fuente', label: 'Fuente (convenio, planilla, mercado)', fieldtype: 'Data' }
  ], async (v) => {
    const bandas = ((base && base.bandas) || []).map((b) => { const x = {}; ['banda', 'familia', 'denominacion', 'pct_operario', 'minimo', 'referencia', 'maximo', 'factor', 'monto_fijo_dia', 'horas_base', 'puntos_desde', 'puntos_hasta'].forEach((k) => { x[k] = b[k]; }); x.tarifa_hora = tarifa(x); return x; });
    const r = await call('frappe.client.insert', { doc: { doctype: 'Revision de Escalafon', revision: v.revision, estado: 'Borrador', vigente_desde: v.vigente_desde, vigente_hasta: v.vigente_hasta, fuente: v.fuente, propuesto_por: 'Recursos Humanos', observacion: base ? 'Copia de ' + base.name : '', bandas: bandas } });
    S.rev = r.name; await cargarRevs(); toast('Revisión ' + r.name + ' creada en borrador' + (base ? ' a partir de ' + base.name : '')); render();
  }, 'Nueva revisión del escalafón', 'Crear');
}
async function publicar() {
  const d = PUBDOC; const r = cambiosDe(d);
  frappe.confirm('Se actualizará la tarifa de ' + r.ch.length + ' cargo(s) del catálogo con <b>' + esc(d.name) + '</b>. Los presupuestos ya validados no cambian. ¿Publicar?', async () => {
    S.busy = true; let ok = 0; const err = [];
    for (let i = 0; i < r.ch.length; i += 6) {
      await Promise.all(r.ch.slice(i, i + 6).map((x) => call('frappe.client.set_value', { doctype: 'Item', name: x.c.cargo, fieldname: { metasil_tarifa_cc: x.t.cc, metasil_tarifa_rg: x.t.rg, metasil_tarifa_vigencia: r.lab } }).then(() => { ok++; x.it.metasil_tarifa_cc = x.t.cc; x.it.metasil_tarifa_rg = x.t.rg; x.it.metasil_tarifa_vigencia = r.lab; }).catch(() => err.push(x.c.cargo))));
      frappe.show_progress('Publicando tarifas', Math.min(i + 6, r.ch.length), r.ch.length);
    }
    frappe.hide_progress();
    if (!err.length) {
      await call('frappe.client.set_value', { doctype: 'Revision de Escalafon', name: d.name, fieldname: { publicado_el: frappe.datetime.now_datetime() } });
      for (const o of S.revs.filter((x) => x.estado === 'Aprobada' && x.publicado_el && x.name !== d.name)) await call('frappe.client.set_value', { doctype: 'Revision de Escalafon', name: o.name, fieldname: { estado: 'Reemplazada' } });
    }
    S.busy = false; PUBDOC = null; await cargarRevs();
    if (err.length) frappe.msgprint('Se publicaron ' + ok + ' cargos. Fallaron ' + err.length + ': ' + err.slice(0, 20).join(', ') + '. Vuelve a publicar para reintentar.');
    else toast(ok + ' cargos publicados al catálogo con ' + d.name);
    render();
  });
}
async function altas() {
  const sin = Object.keys(S.items).filter((k) => !S.cg.find((c) => c.cargo === k));
  const docs = sin.map((k) => ({ doctype: 'Cargo de Escalafon', cargo: k, regimenes: S.items[k].metasil_regimen_laboral === 'Construcción civil' ? 'CC · RG' : 'RG' }));
  for (let i = 0; i < docs.length; i += 50) await call('frappe.client.insert_many', { docs: docs.slice(i, i + 50) });
  S.loaded = false; S.fn = '__sin'; toast(docs.length + ' cargo(s) traídos. Asígnales su nivel.'); render();
}

host.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-v],[data-rev],[data-a]'); if (!t || S.busy) return;
  if (t.dataset.v) { conDescarte(() => { S.view = t.dataset.v; render(); }); return; }
  if (t.dataset.rev) { conDescarte(async () => { S.rev = t.dataset.rev; await cargarRevs(); render(); }); return; }
  const a = t.dataset.a;
  if (a === 'guardar') guardar().then((ok) => { if (ok) { toast('Bandas guardadas'); render(); } }).catch((e) => frappe.msgprint(String((e && e.message) || e)));
  else if (a === 'enviar') guardar({ estado: 'Por aprobar' }).then((ok) => { if (ok) { toast('Enviada a aprobación de Gerencia General'); render(); } });
  else if (a === 'aprobar') { if (S.dirty) { frappe.msgprint('Guarda los cambios antes de aprobar.'); return; } frappe.confirm('¿Aprobar <b>' + esc(S.doc.name) + '</b>? Después ya no se podrá editar; los cambios irán en una nueva revisión.', () => guardar({ estado: 'Aprobada', aprobado_por: frappe.session.user_fullname || frappe.session.user, fecha_aprobacion: frappe.datetime.get_today() }).then((ok) => { if (ok) { toast('Revisión aprobada. Publícala al catálogo cuando entre en vigencia.'); render(); } })); }
  else if (a === 'nueva') conDescarte(nueva);
  else if (a === 'form') frappe.set_route('Form', 'Revision de Escalafon', S.rev);
  else if (a === 'publicar') publicar();
  else if (a === 'altas') altas();
  else if (a === 'empleados') frappe.set_route('List', 'Employee');
  else if (a === 'nuevoemp') frappe.new_doc('Employee');
});
host.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.bi != null) {
    const i = +t.dataset.bi; const b = S.doc.bandas[i]; b[t.dataset.bf] = N(t.value);
    const o = host.querySelector('[data-bt="' + i + '"]'); if (o) o.textContent = fmt(tarifa(b), 2);
    const w = host.querySelector('[data-bw="' + i + '"]'); if (w) w.hidden = !(N(b.minimo) > N(b.referencia) || N(b.referencia) > N(b.maximo));
    if (!S.dirty) { S.dirty = true; const g = host.querySelector('[data-a="guardar"]'); if (g) g.disabled = false; }
  } else if (t.hasAttribute('data-q')) {
    S.q = t.value; const pos = t.selectionStart; host.innerHTML = vCargos(); const n = host.querySelector('[data-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  }
});
host.addEventListener('change', async (ev) => {
  const t = ev.target;
  try {
    if (t.hasAttribute('data-fn')) { S.fn = t.value; render(); }
    else if (t.hasAttribute('data-pub')) { S.pub = t.value; render(); }
    else if (t.dataset.cn) { const v = {}; v[t.dataset.cf] = t.value; await call('frappe.client.set_value', { doctype: 'Cargo de Escalafon', name: t.dataset.cn, fieldname: v }); const c = S.cg.find((x) => x.name === t.dataset.cn); if (c) c[t.dataset.cf] = t.value; toast('Cargo actualizado'); render(); }
    else if (t.dataset.nv) { const v = {}; v[t.dataset.nf] = t.value; await call('frappe.client.set_value', { doctype: 'Nivel de Cargo', name: t.dataset.nv, fieldname: v }); const n = S.niv.find((x) => x.name === t.dataset.nv); if (n) n[t.dataset.nf] = t.value; toast('Equivalencia actualizada'); render(); }
    else if (t.dataset.cd) { const val = N(t.value) / (t.dataset.pct === '1' ? 100 : 1); await call('frappe.client.set_value', { doctype: 'Condicion de Obra', name: t.dataset.cd, fieldname: { valor: val } }); const c = S.cond.find((x) => x.name === t.dataset.cd); if (c) c.valor = val; toast('Condición actualizada'); }
    else if (t.dataset.ca) { await call('frappe.client.set_value', { doctype: 'Condicion de Obra', name: t.dataset.ca, fieldname: { activa: t.checked ? 1 : 0 } }); const c = S.cond.find((x) => x.name === t.dataset.ca); if (c) c.activa = t.checked ? 1 : 0; toast('Condición actualizada'); }
  } catch (e) { frappe.msgprint('No se pudo guardar: ' + ((e && e.message) || e)); }
});
render();
})();
