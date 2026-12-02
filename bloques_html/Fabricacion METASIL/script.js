// ===== METASIL ERP · Módulo Fabricación (2026-11-18) =====
// Fabricación: aprobación F-05 de las hijas FAB por la Gerencia de Fabricación y órdenes del taller.
// Mantenimiento de equipos propios (MS-FAB-PR-02): maestro, programa preventivo, correctivos, vales, reprogramaciones,
// informes técnicos e indicadores. Cascarón: arranca sin equipos; los formularios guardan las reglas (Client Scripts).
(function () {
/* FAB_LIB v1 · motor del avance de Fabricación (MS-FAB-PR-01-F-01 lista de piezas y planos, F-04 estado de materiales). Reproduce las fórmulas de los formatos. */
var FAB = (function () {
  const v = (x) => (x === undefined || x === null) ? '' : String(x).trim();
  const N = (x) => (x === undefined || x === null || x === '' || isNaN(+x)) ? 0 : +x;
  const dias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  const FASES = ['FAB-01', 'FAB-02', 'FAB-03', 'FAB-04', 'FAB-05', 'FAB-06', 'FAB-07', 'FAB-08', 'FAB-09', 'FAB-10', 'FAB-11'];
  const NOMBRE = { 'FAB-01': 'Ingeniería de taller (planos)', 'FAB-02': 'Procura de materiales', 'FAB-03': 'Habilitado', 'FAB-04': 'Armado', 'FAB-05': 'Soldadura', 'FAB-06': 'Servicios de terceros', 'FAB-07': 'Arenado y pintura', 'FAB-08': 'Premontaje en taller', 'FAB-09': 'Pruebas y dossier', 'FAB-10': 'Embalaje y despacho', 'FAB-11': 'Gestión de la fabricación' };
  // ===== Plano de taller (F-01, hoja Planos) =====
  function plano(p, K, piezas, dup) {
    const kg = v(p.plano) ? piezas.filter((x) => v(x.plano) === v(p.plano)).reduce((s, x) => s + kgPieza(x), 0) : 0;
    const hh = v(p.plano) ? piezas.filter((x) => v(x.plano) === v(p.plano)).reduce((s, x) => s + hhPieza(x), 0) : 0;
    const F = v(p.emitido), G = v(p.aprobado);
    const av = !v(p.plano) ? 0 : (G && G <= K) ? 1 : (F && F <= K) ? 0.5 : 0;
    const estado = !v(p.plano) ? '' : (G && G <= K) ? 'Aprobado' : (F && F <= K) ? 'En aprobación' : 'Por emitir';
    const control = (!v(p.plano) || !v(p.titulo) || !v(p.revision)) ? 'Faltan datos: plano, título o revisión' :
      dup ? 'Plano repetido: una fila por plano, con su revisión vigente' :
      (K && ((F && F > K) || (G && G > K))) ? 'Fecha posterior al corte' :
      (G && !F) ? 'Aprobado sin fecha de emisión' :
      (G && G < F) ? 'Aprobado antes de emitido' :
      (G && !v(p.aprobado_por)) ? 'Anote quién aprobó' :
      kg === 0 ? 'Aviso: el plano no tiene marcas en la lista de piezas' : '';
    return { kg, hh, av, estado, control };
  }
  const kgPieza = (x) => (v(x.cantidad) === '' || v(x.peso_unit) === '') ? 0 : N(x.cantidad) * N(x.peso_unit);
  const hhPieza = (x) => (v(x.cantidad) === '' || v(x.hh_std_unit) === '') ? 0 : N(x.cantidad) * N(x.hh_std_unit);
  // ===== Pieza (F-01, hoja Piezas) =====
  function etapa(x) {
    if (!v(x.marca)) return '';
    return v(x.despachado) ? 'Despachado' : v(x.pre_lib) ? 'Premontaje liberado' : v(x.pin_lib) ? 'Pintura liberada' : v(x.tercero_rec) ? 'Tercero recibido' : v(x.sol_lib) ? 'Soldadura liberada' : v(x.arm_lib) ? 'Armado liberado' : v(x.hab_lib) ? 'Habilitado liberado' : v(x.hab_term) ? 'Habilitado por liberar' : 'Por habilitar';
  }
  // c: {corte, nivel, medicion, planos: {plano: {revision, aprobado}}, dup}
  function pieza(x, c) {
    const K = c.corte, conj = v(x.tipo) === 'Conjunto soldado', suelta = v(x.tipo) === 'Pieza suelta';
    const M = v(x.hab_term), Nn = v(x.hab_lib), Oo = v(x.arm_term), P = v(x.arm_lib), Q = v(x.sol_term), R = v(x.sol_lib), S = v(x.tercero), T = v(x.tercero_rec), U = v(x.pintura), V = v(x.pin_term), W = v(x.pin_lib), X = v(x.premontaje), Y = v(x.pre_lib), Z = v(x.guia), AA = v(x.despachado);
    const pl = c.planos[v(x.plano)];
    const fechas = [M, Nn, Oo, P, Q, R, T, V, W, Y, AA].filter(Boolean);
    const control =
      (!v(x.marca) || !v(x.tipo) || !v(x.plano) || !v(x.revision) || v(x.cantidad) === '' || v(x.peso_unit) === '' || !U) ? 'Faltan datos: marca, tipo, plano, revisión, cantidad, peso o si lleva pintura' :
      c.dup ? 'Marca repetida' :
      !pl ? 'El plano no está en la lista de planos' :
      v(x.revision) !== v(pl.revision) ? 'La revisión no es la vigente del plano' :
      (M && (!v(pl.aprobado) || M < v(pl.aprobado))) ? 'Se habilitó sin plano de taller aprobado' :
      (K && fechas.some((f) => f > K)) ? 'Fecha posterior al corte' :
      ((Nn && Nn < M) || (P && P < Oo) || (R && R < Q) || (W && W < V)) ? 'Liberada antes de terminada' :
      ((Nn && !M) || (P && !Oo) || (R && !Q) || (W && !V)) ? 'Liberación sin fecha de término' :
      (suelta && [Oo, P, Q, R].some(Boolean)) ? 'Una pieza suelta no lleva armado ni soldadura' :
      ((Oo && (!Nn || Oo < Nn)) || (Q && (!P || Q < P))) ? 'Empezó una etapa sin la liberación de la anterior' :
      (V && ((conj && (!R || V < R)) || (suelta && (!Nn || V < Nn)) || (S && (!T || V < T)))) ? 'Pintura sin la liberación de la etapa anterior' :
      (U === 'No' && (V || W)) ? 'No lleva pintura pero tiene fechas de pintura' :
      (M && !v(x.coladas) && c.nivel === 'Completo') ? 'Nivel completo: anote las coladas' :
      (AA && (!Nn || (conj && !R) || (U === 'Sí' && !W) || (X === 'Sí' && !Y) || (S && !T))) ? 'Despachada sin liberación completa' :
      (AA && !Z) ? 'Falta la guía de despacho' :
      (c.medicion === 'HH estándar' && N(x.hh_std_unit) === 0) ? 'Medición por HH estándar: anote las HH estándar de la marca' :
      N(x.reprocesos) > 0 ? 'Aviso: marca con reproceso; verifique la no conformidad' : '';
    return { kg: kgPieza(x), hh: hhPieza(x), etapa: etapa(x), control };
  }
  const esError = (c) => !!c && !String(c).startsWith('Aviso');
  // ===== Resumen (F-01 cabecera de Piezas) + FAB-02 (F-04) + FAB-11 por tiempo =====
  // L: {medicion, toneladas_meta, merma_apu, kg_entregado, hh_meta:{fase:hh}, horas:{fase:h}, inicio, termino}
  function resumen(L, piezas, planos, K, mat) {
    const hhMed = L.medicion === 'HH estándar';
    const w = (x) => hhMed ? hhPieza(x) : kgPieza(x);
    const le = (d) => v(d) !== '' && v(d) <= K;
    const etapaDef = {
      'FAB-03': [(x) => !!v(x.marca), 'hab_lib'], 'FAB-04': [(x) => v(x.tipo) === 'Conjunto soldado', 'arm_lib'], 'FAB-05': [(x) => v(x.tipo) === 'Conjunto soldado', 'sol_lib'],
      'FAB-06': [(x) => !!v(x.tercero), 'tercero_rec'], 'FAB-07': [(x) => v(x.pintura) === 'Sí', 'pin_lib'], 'FAB-08': [(x) => v(x.premontaje) === 'Sí', 'pre_lib'], 'FAB-10': [(x) => !!v(x.marca), 'despachado'],
    };
    const filas = {};
    // FAB-01: planos
    {
      const pr = planos.map((p) => ({ p, kg: piezas.filter((x) => v(x.plano) === v(p.plano)).reduce((s, x) => s + kgPieza(x), 0), hh: piezas.filter((x) => v(x.plano) === v(p.plano)).reduce((s, x) => s + hhPieza(x), 0) }));
      const wt = (r) => hhMed ? r.hh : r.kg;
      const sw = pr.reduce((s, r) => s + wt(r), 0);
      const avp = (p) => !v(p.plano) ? 0 : le(p.aprobado) ? 1 : le(p.emitido) ? 0.5 : 0;
      filas['FAB-01'] = { E: pr.reduce((s, r) => s + r.kg, 0) / 1000, F: pr.filter((r) => le(r.p.aprobado)).reduce((s, r) => s + r.kg, 0) / 1000, G: sw ? pr.reduce((s, r) => s + wt(r) * avp(r.p), 0) / sw : '' };
    }
    Object.entries(etapaDef).forEach(([fa, [lleva, campo]]) => {
      const ps = piezas.filter(lleva), sw = ps.reduce((s, x) => s + w(x), 0);
      filas[fa] = { E: ps.reduce((s, x) => s + kgPieza(x), 0) / 1000, F: ps.filter((x) => le(x[campo])).reduce((s, x) => s + kgPieza(x), 0) / 1000, G: sw ? ps.filter((x) => le(x[campo])).reduce((s, x) => s + w(x), 0) / sw : '' };
    });
    if (mat) filas['FAB-02'] = { E: mat.tLista, F: mat.tRec, G: mat.av };
    if (L.inicio && L.termino && L.termino > L.inicio && K) filas['FAB-11'] = { E: '', F: '', G: Math.max(0, Math.min(1, dias(L.inicio, K) / dias(L.inicio, L.termino))), tiempo: true };
    const fases = FASES.map((fa) => {
      const f = filas[fa] || { E: '', F: '', G: '' };
      const H = (L.hh_meta || {})[fa]; const Hn = (H === '' || H == null) ? '' : N(H);
      const J = (L.horas || {})[fa]; const Jn = (J === '' || J == null) ? '' : N(J);
      const I = (Hn === '' || f.G === '') ? '' : Hn * f.G;
      return { fase: fa, nombre: NOMBRE[fa], E: f.E, F: f.F, G: f.G, H: Hn, I, J: Jn, K: (I === '' || !N(Jn)) ? '' : I / Jn, L: (!N(f.F) || Jn === '' || fa === 'FAB-01') ? '' : Jn / f.F, M: (!N(f.E) || Hn === '' || fa === 'FAB-01') ? '' : Hn / f.E, medido: f.G !== '' };
    });
    const f18 = fases.filter((f) => ['FAB-01', 'FAB-03', 'FAB-04', 'FAB-05', 'FAB-06', 'FAB-07', 'FAB-08'].includes(f.fase));
    const sH = f18.filter((f) => f.H !== '').reduce((s, f) => s + f.H, 0), sI = f18.filter((f) => f.I !== '').reduce((s, f) => s + f.I, 0), sJ = f18.filter((f) => f.J !== '').reduce((s, f) => s + f.J, 0);
    const tot = { H: f18.some((f) => f.H !== '') ? sH : '', I: f18.some((f) => f.I !== '') ? sI : '', J: f18.some((f) => f.J !== '') ? sJ : '' };
    tot.K = (tot.I === '' || !N(tot.J)) ? '' : tot.I / tot.J;
    // avance ponderado de la orden por HH del META de cada fase medida (para mostrar; la PMO pondera por presupuesto)
    const med = fases.filter((f) => f.medido && N(f.H) > 0);
    tot.avance = med.length ? med.reduce((s, f) => s + f.G * f.H, 0) / med.reduce((s, f) => s + f.H, 0) : '';
    const tLista = piezas.reduce((s, x) => s + kgPieza(x), 0) / 1000;
    const difMeta = N(L.toneladas_meta) ? tLista / N(L.toneladas_meta) - 1 : '';
    const habil = piezas.filter((x) => le(x.hab_term)).reduce((s, x) => s + kgPieza(x), 0);
    const kgEnt = N(L.kg_entregado);
    const mermaReal = kgEnt ? (kgEnt - habil) / kgEnt : '';
    const hhLista = piezas.reduce((s, x) => s + hhPieza(x), 0);
    const h12 = fases.filter((f) => ['FAB-03', 'FAB-04', 'FAB-05', 'FAB-06', 'FAB-07', 'FAB-08'].includes(f.fase) && f.H !== '');
    const errPz = piezas.filter((x) => esError(x._control)).length, errPl = planos.filter((p) => esError(p._control)).length;
    const ctl = [
      ['Cabecera', (!L.ot || !L.nivel || !L.medicion || v(L.toneladas_meta) === '' || !K) ? 'Complete orden, nivel, medición, toneladas del META y fecha de corte' : 'Conforme'],
      ['Medición', !hhMed ? 'Conforme' : !hhLista ? 'Medición por HH estándar: cargue las HH estándar de las marcas' : !h12.length ? 'Aviso: anote las HH del META por fase para medir la productividad' : Math.abs(hhLista / h12.reduce((s, f) => s + f.H, 0) - 1) > 0.15 ? 'Aviso: las HH estándar de la lista difieren de las del META en más de 15 %; revíselas con ingeniería de taller' : 'Conforme'],
      ['Planos de taller', errPl ? errPl + ' plano(s) con control pendiente' : !planos.length ? 'Registre los planos de taller' : 'Conforme'],
      ['Piezas', errPz ? errPz + (errPz === 1 ? ' marca' : ' marcas') + ' con control pendiente' : !piezas.length ? 'Cargue la lista de piezas' : 'Conforme'],
      ['Toneladas contra el META', difMeta === '' ? 'Conforme' : Math.abs(difMeta) > 0.05 ? 'Aviso: la lista difiere del META en más de 5 %; informe a la PMO (sin cambio de alcance se actualiza la cantidad a medir)' : 'Conforme'],
      ['Merma', mermaReal === '' ? 'Conforme' : mermaReal < 0 ? 'El acero habilitado supera al entregado: revise el kárdex de la orden' : v(L.merma_apu) === '' ? 'Conforme' : mermaReal > N(L.merma_apu) ? 'Aviso: la merma real supera la del APU; explíquela en el corte' : 'Conforme'],
    ];
    if (mat) ctl.push(['Estado de materiales (FAB-02)', mat.ok ? 'Conforme' : 'Con controles pendientes en el estado de materiales']);
    const ok = ctl.every((x) => x[1] === 'Conforme' || x[1].startsWith('Aviso'));
    ctl.push(['Resultado', ok ? 'Lista conforme: el avance pasa al libro' : 'Con controles pendientes: no da avance']);
    return { fases, tot, ctl, ok, side: { tLista, difMeta, habil, mermaReal, merma_apu: L.merma_apu, hhLista } };
  }
  // ===== Estado de materiales (F-04) =====
  function matPrincipal(m, K, tLista, dup, merma) {
    const E = N(m.kg_comprar), Kr = N(m.kg_recibido), O = N(m.kg_entregado), J = v(m.fecha_comprometida), L = v(m.certificado), D = N(m.kg_lista);
    const estado = !v(m.perfil) ? '' : (Kr > 0 && L !== 'Sí') ? 'Recibido sin certificado' : (E > 0 && O >= E) ? 'Entregado a la orden' : (E > 0 && Kr >= E) ? 'Recibido' : (J && K && J < K && Kr < E) ? 'Atrasado' : Kr > 0 ? 'Recibido parcial' : v(m.orden_compra) ? 'Comprado' : v(m.requerimiento) ? 'Requerido' : 'Por requerir';
    const control = (!v(m.perfil) || !v(m.material) || v(m.kg_comprar) === '') ? 'Faltan datos: perfil, material o kg a comprar' :
      dup ? 'Perfil y material repetidos: una fila por cada uno' :
      D === 0 ? 'El perfil y material no están en la lista de piezas: escríbalos igual' :
      E < D ? 'Se compra menos de lo que pide la lista' :
      (K && v(m.recibido) && v(m.recibido) > K) ? 'Fecha de recepción posterior al corte' :
      (Kr > 0 && !v(m.orden_compra)) ? 'Recibido sin orden de compra' :
      (Kr > 0 && !v(m.recibido)) ? 'Falta la fecha de recepción' :
      (Kr > 0 && !L) ? 'Indique si llegó con certificado' :
      (L === 'Sí' && !v(m.coladas)) ? 'Anote las coladas del certificado' :
      O > Kr ? 'Se entregó a la orden más de lo recibido' :
      (O > 0 && L !== 'Sí') ? 'Acero entregado a la orden sin certificado' :
      estado === 'Atrasado' ? 'Aviso: material atrasado; anótelo en la matriz de restricciones' :
      (v(m.requerido_taller) && J && J > v(m.requerido_taller) && Kr < E) ? 'Aviso: el proveedor entrega después de la fecha requerida en taller' :
      (v(merma) !== '' && D > 0 && E > D * (1 + N(merma)) * 1.1) ? 'Aviso: se compra más que la lista con su merma; justifique los largos comerciales' : '';
    return { estado, control, cert: L === 'Sí' ? Math.min(Kr, E) : 0 };
  }
  function matSecundario(m, K) {
    const E = N(m.cantidad), Kr = N(m.recibida), M = N(m.entregada), J = v(m.fecha_comprometida);
    const estado = !v(m.descripcion) ? '' : (E > 0 && M >= E) ? 'Entregado a la orden' : (E > 0 && Kr >= E) ? 'Recibido' : (J && K && J < K && Kr < E) ? 'Atrasado' : Kr > 0 ? 'Recibido parcial' : v(m.orden_compra) ? 'Comprado' : v(m.requerimiento) ? 'Requerido' : 'Por requerir';
    const control = (!v(m.descripcion) || !v(m.unidad) || v(m.cantidad) === '') ? 'Faltan datos: descripción, unidad o cantidad requerida' :
      (K && v(m.recibido) && v(m.recibido) > K) ? 'Fecha de recepción posterior al corte' :
      (Kr > 0 && !v(m.orden_compra)) ? 'Recibido sin orden de compra' :
      (Kr > 0 && !v(m.recibido)) ? 'Falta la fecha de recepción' :
      M > Kr ? 'Se entregó a la orden más de lo recibido' :
      !v(m.codigo) ? 'Aviso: sin código del maestro de recursos' :
      estado === 'Atrasado' ? 'Aviso: material atrasado; anótelo en la matriz de restricciones' :
      (v(m.requerido_taller) && J && J > v(m.requerido_taller) && Kr < E) ? 'Aviso: el proveedor entrega después de la fecha requerida en taller' : '';
    return { estado, control };
  }
  // H: {ot, corte, merma, pp, ps}; prin/sec: filas; piezas: de la lista
  function materiales(H, prin, sec, piezas) {
    const K = H.corte;
    const key = (a, b) => v(a) + '|' + v(b);
    const cnt = {}; prin.forEach((m) => { const k = key(m.perfil, m.material); cnt[k] = (cnt[k] || 0) + 1; });
    const kgL = {}; piezas.forEach((x) => { const k = key(x.perfil, x.material); kgL[k] = (kgL[k] || 0) + kgPieza(x); });
    const P = prin.map((m) => { const kgl = (v(m.perfil) && v(m.material)) ? (kgL[key(m.perfil, m.material)] || 0) : 0; const r = matPrincipal(Object.assign({}, m, { kg_lista: kgl }), K, 0, cnt[key(m.perfil, m.material)] > 1, H.merma); return Object.assign({ m, kg_lista: kgl }, r); });
    const S = sec.map((m) => Object.assign({ m }, matSecundario(m, K)));
    const tLista = piezas.reduce((s, x) => s + kgPieza(x), 0) / 1000;
    const filas = new Set(prin.map((m) => key(m.perfil, m.material)));
    const tSin = piezas.filter((x) => !filas.has(key(x.perfil, x.material))).reduce((s, x) => s + kgPieza(x), 0) / 1000;
    const tComp = prin.reduce((s, m) => s + N(m.kg_comprar), 0) / 1000;
    const tOC = prin.filter((m) => v(m.orden_compra)).reduce((s, m) => s + N(m.kg_comprar), 0) / 1000;
    const tRec = P.reduce((s, r) => s + r.cert, 0) / 1000;
    const kgEnt = prin.reduce((s, m) => s + N(m.kg_entregado), 0);
    const avP = tComp ? tRec / tComp : '';
    const secN = sec.filter((m) => v(m.descripcion));
    const avS = secN.length ? secN.filter((m) => v(m.recibida) !== '' && N(m.recibida) >= N(m.cantidad)).length / secN.length : '';
    const av = avP === '' ? '' : (N(H.pp) > 0 && N(H.ps) > 0 && avS !== '') ? (avP * N(H.pp) + avS * N(H.ps)) / (N(H.pp) + N(H.ps)) : avP;
    const atr = P.filter((r) => r.estado === 'Atrasado').length + S.filter((r) => r.estado === 'Atrasado').length;
    const ctl = [
      ['Cabecera', (!H.ot || !K || v(H.merma) === '') ? 'Complete orden, fecha de corte y merma del APU' : 'Conforme'],
      ['Lista de piezas', piezas.length ? 'Conforme' : 'La orden no tiene lista de piezas'],
      ['Cobertura', Math.round(tSin * 1000) / 1000 > 0 ? Math.round(tSin * 1000).toLocaleString('en-US') + ' kg de la lista sin fila: agregue sus perfiles y materiales' : 'Conforme'],
      ['Principales', P.filter((r) => esError(r.control)).length ? P.filter((r) => esError(r.control)).length + ' fila(s) con control pendiente' : 'Conforme'],
      ['Secundarios', S.filter((r) => esError(r.control)).length ? S.filter((r) => esError(r.control)).length + ' ítem(s) con control pendiente' : 'Conforme'],
      ['Atrasos', atr ? 'Aviso: ' + atr + ' material(es) atrasado(s); anótelos en la matriz de restricciones' : 'Conforme'],
    ];
    const ok = ctl.every((x) => x[1] === 'Conforme' || x[1].startsWith('Aviso'));
    ctl.push(['Resultado', ok ? 'Estado conforme: el avance pasa al libro' : 'Con controles pendientes: no da avance']);
    return { P, S, tLista, tSin, tComp, tOC, tRec, kgEnt, avP, avS, av, ctl, ok };
  }
  return { FASES, NOMBRE, v, N, dias, plano, pieza, etapa, kgPieza, hhPieza, esError, resumen, materiales, matPrincipal, matSecundario };
})();

const R = root_element;
const host = R.querySelector('#fb-app');
if (!host) return;
if (!document.getElementById('fb-global')) {
  const st = document.createElement('style'); st.id = 'fb-global';
  st.textContent = 'body.fb-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('fb-wide', /\/fabricacion/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('fb-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0].slice(2) : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const toast = (m, i) => frappe.show_alert({ message: m, indicator: i || 'green' }, 6);
const BT = String.fromCharCode(96); const CH = (t, f) => BT + 'tab' + t + BT + '.' + f;
const hoy = () => frappe.datetime.get_today();
const addDays = (d, n) => frappe.datetime.add_days(d, n);
const flink = (dt, n, t) => '<a class="lk" href="' + esc(frappe.utils.get_form_link(dt, n)) + '" target="_blank">' + esc(t || n) + '</a>';
const isAdmin = () => frappe.user.has_role('System Manager');
const esGerFab = () => isAdmin() || frappe.user.has_role('Gerencia Fabricacion');
const esGG = () => isAdmin() || frappe.user.has_role('Gerencia General');
const HAB_DIA = 8; // horas hábiles por día (lunes a sábado) para disponibilidad y utilización
function confirmar(msg) { return new Promise((res) => frappe.confirm(msg, () => res(true), () => res(false))); }
function nuevo(dt, vals) { frappe.new_doc(dt, vals || {}); }
function pedir(label, title, btn) { return new Promise((res) => { let done = false; const d = new frappe.ui.Dialog({ title: title, fields: [{ fieldname: 'c', fieldtype: 'Small Text', label: label, reqd: 1 }], primary_action_label: btn, primary_action: (x) => { done = true; res((x && x.c) || null); d.hide(); } }); d.onhide = () => { if (!done) res(null); }; d.show(); }); }

const S = { view: 'aprob', fAp: 'Enviada', q: '', fEst: '', fMes: hoy().slice(0, 7), loaded: false, err: '', busy: false };
const D = { hijas: [], ots: [], eq: [], partes: [], mant: [], vales: [], reps: [], infs: [], nom: {} };
const nom = (u) => D.nom[u] || (u ? String(u).split('@')[0] : '—');

// ---------- datos ----------
async function cargarFab() {
  const rows = await list('Propuesta', { filters: [['Propuesta Cotizacion', 'linea', '=', 'FAB'], ['Propuesta Cotizacion', 'cotizacion', '!=', 'MADRE']],
    fields: ['name', 'cliente', 'cliente_nombre', 'asunto', 'revision', 'moneda', 'estado_comercial', 'modified',
      CH('Propuesta Cotizacion', 'cotizacion') + ' as cz', CH('Propuesta Cotizacion', 'codigo_hija') + ' as codigo_hija', CH('Propuesta Cotizacion', 'alcance') + ' as alcance',
      CH('Propuesta Cotizacion', 'costo') + ' as costo', CH('Propuesta Cotizacion', 'precio_interno') + ' as precio_interno', CH('Propuesta Cotizacion', 'utilidad_aplicada') + ' as utilidad',
      CH('Propuesta Cotizacion', 'en_rango') + ' as en_rango', CH('Propuesta Cotizacion', 'estado') + ' as estado', CH('Propuesta Cotizacion', 'fase_madre') + ' as fase_madre',
      CH('Propuesta Cotizacion', 'jornada') + ' as jornada', CH('Propuesta Cotizacion', 'regimen') + ' as regimen',
      CH('Propuesta Cotizacion', 'aprob_linea') + ' as ap', CH('Propuesta Cotizacion', 'aprob_linea_por') + ' as ap_por', CH('Propuesta Cotizacion', 'aprob_linea_fecha') + ' as ap_fecha',
      CH('Propuesta Cotizacion', 'aprob_linea_coment') + ' as ap_com', CH('Propuesta Cotizacion', 'aprob_linea_costo') + ' as ap_costo', CH('Propuesta Cotizacion', 'ot_hija') + ' as ot_hija'],
    order_by: 'modified desc' });
  D.hijas = rows.filter((r) => r.cz);
  try {
    D.ots = await list('Project', { filters: [['metasil_linea', '=', 'FAB']], fields: ['name', 'project_name', 'status', 'metasil_tipo_ot', 'metasil_ot_madre', 'metasil_propuesta', 'metasil_cotizacion', 'metasil_estado_pmo', 'percent_complete', 'expected_end_date'], order_by: 'creation desc' });
  } catch (e) { D.ots = []; }
}
async function cargarMant() {
  const q = (dt, o) => list(dt, o).catch(() => []);
  [D.eq, D.mant, D.vales, D.reps, D.infs] = await Promise.all([
    q('Equipo Propio', { fields: ['*'], order_by: 'codigo_activo asc' }),
    q('Mantenimiento de Equipo', { fields: ['name', 'equipo', 'equipo_nombre', 'tipo', 'fecha', 'estado', 'horometro', 'falla', 'horas_fuera', 'costo_total', 'mal_uso', 'ot_cargo', 'estado_final', 'proveedor'], order_by: 'fecha desc' }),
    q('Vale de Equipo', { fields: ['name', 'tipo', 'equipo', 'equipo_nombre', 'ot', 'fecha', 'horometro', 'estado_equipo', 'recibe', 'mal_uso', 'cargo_mal_uso'], order_by: 'fecha desc, creation desc' }),
    q('Reprogramacion de Preventivo', { fields: ['name', 'equipo', 'vencia', 'nueva_fecha', 'motivo', 'estado', 'solicitado_por', 'aprobado_por', 'fecha_decision'], order_by: 'creation desc' }),
    q('Informe Tecnico de Equipo', { fields: ['name', 'equipo', 'fecha', 'motivo', 'recomendacion', 'estado', 'costo_reparacion', 'valor_reposicion', 'pct_reposicion'], order_by: 'fecha desc' })]);
  const items = D.eq.map((e) => e.item_catalogo).filter(Boolean);
  D.partes = items.length ? await q('Parte de Equipo', { filters: [['equipo', 'in', items], ['docstatus', '<', 2]], fields: ['name', 'equipo', 'fecha', 'horometro_fin', 'horas_operacion', 'horas_espera', 'horas_mantenimiento'] }) : [];
}
async function cargar() {
  S.err = '';
  try { await Promise.all([cargarFab(), cargarMant(), cargarAvance()]); } catch (e) { S.err = (e && e.message) || String(e); }
  S.loaded = true;
}

// ---------- reglas de la aprobación F-05 (mismas que Oficina Técnica) ----------
function estadoHija(doc, c) {
  if (N(c.costo) === 0) return '';
  if (!c.linea) return 'SIN LÍNEA';
  const fm = (doc.fases || []).some((f) => f.codigo === c.fase_madre && (!f.ambito || f.ambito === 'MADRE'));
  if (!c.fase_madre || !fm) return 'SIN FASE EN LA MADRE';
  if (!c.f05_firma || !c.f05_fecha || (c.aprob_linea && (c.aprob_linea !== 'Aprobada' || Math.abs(N(c.aprob_linea_costo) - N(c.costo)) > 0.01))) return 'PENDIENTE';
  return 'CONFORME';
}
async function decidir(prop, cz, dec) {
  if (!esGerFab()) { frappe.msgprint('Solo la Gerencia de Fabricación puede aprobar u observar una hija de fabricación.'); return; }
  const doc = await call('frappe.client.get', { doctype: 'Propuesta', name: prop });
  const c = (doc.cotizaciones || []).find((x) => x.cotizacion === cz);
  if (!c) return;
  if (c.aprob_linea !== 'Enviada') { frappe.msgprint('La hija ' + esc(cz) + ' ya no está enviada a aprobación (estado: ' + esc(c.aprob_linea || 'sin enviar') + '). Actualice la bandeja.'); return; }
  let com = '';
  if (dec === 'Observada') {
    com = await pedir('Qué debe corregir Oficina Técnica', 'Observar hija ' + cz + ' de ' + prop, 'Observar');
    if (!com) return;
  } else if (!(await confirmar('¿Aprobar la hija <b>' + esc(cz) + '</b> de ' + esc(prop) + ' con costo ' + esc(doc.moneda) + ' ' + fmt(c.costo) + ' y precio interno ' + fmt(c.precio_interno) + '?<br><small>Equivale a la firma del F-05 por la Gerencia de Fabricación.</small>'))) return;
  const ok = dec === 'Aprobada';
  Object.assign(c, { aprob_linea: dec, aprob_linea_por: frappe.session.user, aprob_linea_fecha: frappe.datetime.now_datetime(), aprob_linea_coment: com || '',
    aprob_linea_costo: ok ? Math.round(N(c.costo) * 100) / 100 : 0,
    f05_firma: ok ? 'Aprobado en el ERP · Gerencia de Fabricación · ' + frappe.session.user : '', f05_fecha: ok ? hoy() : null });
  (doc.cotizaciones || []).forEach((x) => { if (x.cotizacion !== 'MADRE') x.estado = estadoHija(doc, x); });
  const pend = (doc.cotizaciones || []).filter((x) => x.cotizacion !== 'MADRE' && x.estado === 'PENDIENTE').length;
  (doc.controles || []).forEach((r) => { if (/^Hijas sin conformidad/.test(r.control || '')) { r.valor = String(pend); r.estado = pend === 0 ? 'OK' : 'ERROR'; } });
  if ((doc.controles || []).length) { doc.errores = doc.controles.filter((r) => r.estado === 'ERROR').length; doc.por_revisar = doc.controles.filter((r) => r.estado === 'REVISAR').length; }
  try { await call('frappe.client.save', { doc: doc }); }
  catch (e) { frappe.msgprint('No se pudo guardar: ' + esc((e && e.message) || e) + '<br>Si Oficina Técnica está editando la propuesta, espere a que guarde y vuelva a intentarlo.'); return; }
  try { await call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Propuesta', reference_name: prop, content: 'Gerencia de Fabricación: hija ' + cz + ' ' + dec.toLowerCase() + (com ? ' — ' + com : '') + ' (desde el módulo Fabricación).' } }); } catch (e) { /* sin bloqueo */ }
  toast(ok ? 'Hija ' + cz + ' aprobada' : 'Hija ' + cz + ' observada: vuelve a Oficina Técnica', ok ? 'green' : 'orange');
  await cargarFab(); render();
}
const f05url = (prop) => '/printview?doctype=Propuesta&name=' + encodeURIComponent(prop) + '&format=' + encodeURIComponent('Resumen de hija por fase F-05') + '&no_letterhead=1';

// ---------- mantenimiento: cálculos ----------
const eqBy = () => Object.fromEntries(D.eq.map((e) => [e.name, e]));
function horometro(e) {
  let h = N(e.horometro_actual), f = e.horometro_fecha || '';
  D.partes.filter((p) => p.equipo === e.item_catalogo).forEach((p) => { if (N(p.horometro_fin) > h) { h = N(p.horometro_fin); f = p.fecha; } });
  return { h: h, f: f };
}
function programa(e) {
  const o = { e: e, hor: horometro(e), prox: '', rest: null, est: '', cls: 'gy' };
  if (e.estado === 'Dado de baja') { o.est = 'Dado de baja'; return o; }
  if (!N(e.prev_dias) && !N(e.prev_horas)) { o.est = 'Sin frecuencia'; o.cls = 'gy'; return o; }
  if (!e.ultimo_preventivo) { o.est = 'Sin preventivo registrado'; o.cls = 'am'; }
  if (e.ultimo_preventivo && N(e.prev_dias)) {
    o.prox = addDays(e.ultimo_preventivo, N(e.prev_dias));
    const rp = D.reps.filter((r) => r.equipo === e.name && r.estado === 'Aprobada' && r.vencia === o.prox).sort((a, b) => (a.nueva_fecha < b.nueva_fecha ? 1 : -1))[0];
    if (rp) { o.prox = rp.nueva_fecha; o.reprog = rp.name; }
  }
  if (e.tiene_horometro && N(e.prev_horas) && e.ultimo_preventivo) o.rest = N(e.horometro_ultimo_prev) + N(e.prev_horas) - o.hor.h;
  if (!o.est) {
    const venc = (o.prox && o.prox <= hoy()) || (o.rest != null && o.rest <= 0);
    const porv = (o.prox && o.prox <= addDays(hoy(), 7)) || (o.rest != null && o.rest <= 0.1 * N(e.prev_horas));
    o.est = venc ? 'Vencido' : (porv ? 'Por vencer' : 'Al día'); o.cls = venc ? 'rd' : (porv ? 'am' : 'ok');
  }
  return o;
}
function diasHab(mes) { const [y, m] = mes.split('-').map(Number); const n = new Date(y, m, 0).getDate(); let c = 0; for (let d = 1; d <= n; d++) if (new Date(y, m - 1, d).getDay() !== 0) c++; return c; }
function indicadores(mes) {
  const act = D.eq.filter((e) => e.estado !== 'Dado de baja' && e.estado !== 'Por verificar');
  const hab = diasHab(mes) * HAB_DIA * act.length;
  const enMes = (f) => String(f || '').slice(0, 7) === mes;
  const fuera = D.mant.filter((m) => enMes(m.fecha)).reduce((t, m) => t + N(m.horas_fuera), 0);
  const items = new Set(act.map((e) => e.item_catalogo).filter(Boolean));
  const pm = D.partes.filter((p) => enMes(p.fecha) && items.has(p.equipo));
  const oper = pm.reduce((t, p) => t + N(p.horas_operacion), 0), cargadas = pm.reduce((t, p) => t + N(p.horas_operacion) + N(p.horas_espera), 0);
  const costo = D.mant.filter((m) => enMes(m.fecha)).reduce((t, m) => t + N(m.costo_total), 0);
  const prevMes = D.mant.filter((m) => enMes(m.fecha) && m.tipo === 'Preventivo' && m.estado === 'Cerrado');
  const fam = {};
  act.forEach((e) => { const k = e.familia_tarifa || '(sin familia)'; fam[k] = fam[k] || { n: 0, oper: 0, costo: 0 }; fam[k].n++; });
  pm.forEach((p) => { const e = act.find((x) => x.item_catalogo === p.equipo); if (e) fam[e.familia_tarifa || '(sin familia)'].oper += N(p.horas_operacion); });
  D.mant.filter((m) => enMes(m.fecha)).forEach((m) => { const e = act.find((x) => x.name === m.equipo); if (e) fam[e.familia_tarifa || '(sin familia)'].costo += N(m.costo_total); });
  return { n: act.length, hab: hab, fuera: fuera, disp: hab ? (hab - fuera) / hab : null, util: (hab - fuera) > 0 ? cargadas / (hab - fuera) : null, costoH: oper ? costo / oper : null, costo: costo, oper: oper, prev: prevMes.length, fam: fam };
}

// ---------- vistas ----------
const st = (t, c) => '<span class="st ' + c + '">' + esc(t) + '</span>';
const apSt = (a) => a === 'Aprobada' ? st('Aprobada', 'ok') : a === 'Enviada' ? st('Por aprobar', 'am') : a === 'Observada' ? st('Observada', 'rd') : st('Sin enviar', 'gy');
const estSt = (e) => ({ 'Operativo': 'ok', 'En mantenimiento': 'am', 'Inoperativo': 'rd', 'Dado de baja': 'gy', 'Por verificar': 'bl' }[e] || 'gy');
const vacio = (t, b) => '<div class="box"><div class="empty">' + t + '</div>' + (b ? '<div class="row" style="justify-content:center">' + b + '</div>' : '') + '</div>';

function vAprob() {
  const pend = D.hijas.filter((h) => h.ap === 'Enviada');
  const fl = D.hijas.filter((h) => (S.fAp === 'todas' ? true : S.fAp === '' ? !h.ap : h.ap === S.fAp));
  const chips = [['Enviada', 'Por aprobar'], ['Observada', 'Observadas'], ['Aprobada', 'Aprobadas'], ['', 'Sin enviar'], ['todas', 'Todas']]
    .map(([k, t]) => '<button class="chip" data-fap="' + k + '" aria-pressed="' + (S.fAp === k) + '">' + t + ' <i>' + (k === 'todas' ? D.hijas.length : D.hijas.filter((h) => (k === '' ? !h.ap : h.ap === k)).length) + '</i></button>').join('');
  const card = (h) => {
    let acc = '<a class="btn" href="' + f05url(h.name) + '" target="_blank">Resumen por fase (F-05)</a><a class="btn" href="/desk/metasil/oficina-tecnica" target="_blank">Ver en Oficina Técnica</a>';
    if (h.ap === 'Enviada' && esGerFab()) acc = '<button class="btn ok" data-dec="Aprobada" data-p="' + esc(h.name) + '" data-cz="' + esc(h.cz) + '">Aprobar</button><button class="btn warn" data-dec="Observada" data-p="' + esc(h.name) + '" data-cz="' + esc(h.cz) + '">Observar</button>' + acc;
    const rango = h.en_rango === 'FUERA' ? st('Utilidad fuera de rango', 'rd') : (h.en_rango ? st('Utilidad en rango', 'ok') : '');
    const cambio = h.ap === 'Aprobada' && Math.abs(N(h.ap_costo) - N(h.costo)) > 0.01 ? '<div class="msg a">El costo cambió después de la aprobación (aprobado ' + fmt(h.ap_costo) + '): Oficina Técnica debe volver a enviarla.</div>' : '';
    return '<div class="box"><div class="head"><div class="t"><span class="mono">' + esc(h.name) + ' · ' + esc(h.cz) + (h.codigo_hija ? ' · ' + esc(h.codigo_hija) : '') + '</span><h2>' + esc(h.cliente_nombre || '') + '</h2><span class="sub">' + esc(h.asunto || h.alcance || '') + '</span></div><div class="row">' + apSt(h.ap) + rango + (h.ot_hija ? st('OT ' + h.ot_hija, 'bl') : '') + '</div></div>' +
      '<div class="kpis"><div class="kpi"><span>Costo de la hija</span><b>' + esc(h.moneda || '') + ' ' + fmt(h.costo) + '</b></div><div class="kpi"><span>Precio interno a la madre</span><b>' + fmt(h.precio_interno) + '</b></div><div class="kpi"><span>Utilidad de la hija</span><b>' + fmt(h.utilidad) + ' %</b><small>Rango FAB 7–12 %</small></div><div class="kpi"><span>Entra en la madre</span><b>' + esc(h.fase_madre || '—') + '</b><small>' + esc(h.regimen || '') + (h.jornada ? ' · ' + fmt(h.jornada, 0) + ' h/día' : '') + '</small></div></div>' +
      cambio + (h.ap_por ? '<div class="sub">' + esc(h.ap === 'Enviada' ? '' : (h.ap + ' por ' + nom(h.ap_por) + ' el ' + fdate(h.ap_fecha))) + (h.ap_com ? ' — ' + esc(h.ap_com) : '') + '</div>' : '') +
      '<div class="row">' + acc + '</div></div>';
  };
  return '<div class="head"><div class="t"><span class="crumb">Fabricación</span><h1>Aprobación de hijas de fabricación</h1><span class="sub">Conformidad F-05 de la Gerencia de Fabricación a cada presupuesto hijo FAB antes de que la propuesta siga su curso.</span></div></div>' +
    (esGerFab() ? '' : '<div class="msg b">Solo consulta: aprueban los usuarios con el rol «Gerencia Fabricacion».</div>') +
    '<div class="kpis"><div class="kpi hi"><span>Por aprobar</span><b>' + pend.length + '</b></div><div class="kpi"><span>Observadas</span><b>' + D.hijas.filter((h) => h.ap === 'Observada').length + '</b></div><div class="kpi"><span>Aprobadas</span><b>' + D.hijas.filter((h) => h.ap === 'Aprobada').length + '</b></div><div class="kpi"><span>Costo por aprobar</span><b>' + fmt(pend.reduce((t, h) => t + N(h.costo), 0)) + '</b></div></div>' +
    '<div class="chips">' + chips + '</div>' +
    (fl.length ? fl.map(card).join('') : vacio(S.fAp === 'Enviada' ? 'No hay hijas de fabricación esperando su aprobación.' : 'No hay hijas en este filtro.'));
}
function vOts() {
  const rows = D.ots.map((o) => '<tr><td><b class="mono">' + flink('Project', o.name) + '</b><small>' + esc(o.project_name || '') + '</small></td><td>' + esc(o.metasil_tipo_ot || '—') + (o.metasil_ot_madre ? '<small>Madre ' + esc(o.metasil_ot_madre) + '</small>' : '') + '</td><td>' + (o.metasil_propuesta ? flink('Propuesta', o.metasil_propuesta) : '—') + '<small>' + esc(o.metasil_cotizacion || '') + '</small></td><td>' + esc(o.status || '') + '<small>' + esc(o.metasil_estado_pmo || '') + '</small></td><td class="n">' + fmt(o.percent_complete, 1) + ' %</td><td>' + fdate(o.expected_end_date) + '</td><td><a class="lk" href="/desk/metasil/logistica?ot=' + encodeURIComponent(o.name) + '" target="_blank">Status de procura</a></td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Fabricación</span><h1>Órdenes del taller</h1><span class="sub">OT de la línea Fabricación: las de venta externa (madre) y las hijas que otra línea encarga al taller.</span></div></div>' +
    (D.ots.length ? '<div class="tw"><table><thead><tr><th>OT</th><th>Tipo</th><th>Propuesta</th><th>Estado</th><th class="n">Avance</th><th>Fin previsto</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('Todavía no hay OT de fabricación.')) +
    '<div class="msg b">El avance de cada orden (lista de piezas, planos de taller y estado de materiales) está en «Avance por orden». Pendiente de la serie: programa semanal del taller (F-02) y lista de embarque (F-03).</div>';
}
function vEquipos() {
  const q = S.q.toLowerCase();
  const fl = D.eq.filter((e) => (!S.fEst || e.estado === S.fEst) && (!q || [e.codigo_activo, e.descripcion, e.familia_tarifa, e.serie, e.marca, e.codigo_etiqueta].join(' ').toLowerCase().includes(q)));
  const cnt = (s) => D.eq.filter((e) => e.estado === s).length;
  const venc = D.eq.filter((e) => e.requiere_certificado && e.estado !== 'Dado de baja' && (!e.certificado_vence || e.certificado_vence < hoy())).length;
  const chips = ['', 'Por verificar', 'Operativo', 'En mantenimiento', 'Inoperativo', 'Dado de baja'].map((s) => '<button class="chip" data-fest="' + s + '" aria-pressed="' + (S.fEst === s) + '">' + (s || 'Todos') + ' <i>' + (s ? cnt(s) : D.eq.length) + '</i></button>').join('');
  const rows = fl.map((e) => { const h = horometro(e); const ctl = [];
    if (e.estado !== 'Dado de baja' && e.estado !== 'Por verificar') { if (!e.familia_tarifa) ctl.push('Sin familia de tarifa'); if (!e.item_catalogo) ctl.push('Sin código de catálogo'); if (!N(e.prev_dias) && !N(e.prev_horas)) ctl.push('Sin frecuencia de preventivo'); }
    if (e.requiere_certificado && e.estado !== 'Dado de baja' && (!e.certificado_vence || e.certificado_vence < hoy())) ctl.push('Certificado vencido o sin fecha');
    return '<tr><td><b class="mono">' + flink('Equipo Propio', e.name) + '</b><small>' + esc(e.codigo_etiqueta || '') + '</small></td><td>' + esc(e.descripcion) + '<small>' + esc([e.marca, e.modelo, e.serie].filter(Boolean).join(' · ')) + '</small></td><td>' + esc(e.familia_tarifa || '—') + '<small>' + esc(e.item_catalogo || '') + '</small></td><td>' + st(e.estado, estSt(e.estado)) + (e.etiqueta === 'Roja' ? ' ' + st('Etiqueta roja', 'rd') : '') + '</td><td>' + esc(e.ot_actual || e.ubicacion || '—') + '</td><td class="n">' + (e.tiene_horometro ? fmt(h.h, 0) + ' h' : '—') + '</td><td>' + (e.requiere_certificado ? fdate(e.certificado_vence) : '—') + '</td><td>' + (ctl.length ? '<span class="trd">' + esc(ctl.join(' · ')) + '</span>' : '') + '</td></tr>'; }).join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Maestro de equipos propios</h1><span class="sub">MS-FAB-PR-02-F-01. Fabricación custodia toda la flota. Sin código de activo y familia de tarifa un equipo no se asigna a una orden.</span></div><div class="row"><button class="btn pri" data-new="Equipo Propio">Nuevo equipo</button></div></div>' +
    '<div class="kpis"><div class="kpi"><span>Equipos registrados</span><b>' + D.eq.length + '</b></div><div class="kpi"><span>Operativos</span><b>' + cnt('Operativo') + '</b></div><div class="kpi"><span>En mantenimiento / inoperativos</span><b>' + (cnt('En mantenimiento') + cnt('Inoperativo')) + '</b></div><div class="kpi"><span>Por verificar</span><b>' + cnt('Por verificar') + '</b></div><div class="kpi"><span>Certificados vencidos</span><b class="' + (venc ? 'trd' : '') + '">' + venc + '</b></div></div>' +
    '<div class="toolbar"><div class="chips">' + chips + '</div><input class="inp" id="fbq" placeholder="Buscar código, descripción, familia, serie" value="' + esc(S.q) + '"></div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>Código de activo</th><th>Equipo</th><th>Familia / catálogo</th><th>Estado</th><th>Ubicación</th><th class="n">Horómetro</th><th>Certificado</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      : vacio(D.eq.length ? 'Ningún equipo con este filtro.' : 'Aún no hay equipos en el maestro. La flota se carga cuando Fabricación termine de verificarla en físico.', '<button class="btn pri" data-new="Equipo Propio">Registrar el primer equipo</button>'));
}
function vPrev() {
  const pr = D.eq.map(programa).filter((o) => o.est !== 'Dado de baja');
  const c = (s) => pr.filter((o) => o.est === s).length;
  const ord = { 'Vencido': 0, 'Por vencer': 1, 'Sin preventivo registrado': 2, 'Al día': 3, 'Sin frecuencia': 4 };
  pr.sort((a, b) => (ord[a.est] - ord[b.est]) || String(a.prox).localeCompare(String(b.prox)));
  const rows = pr.map((o) => { const e = o.e;
    return '<tr><td><b class="mono">' + flink('Equipo Propio', e.name) + '</b><small>' + esc(e.descripcion) + '</small></td><td>' + esc(e.ot_actual || e.ubicacion || '—') + '</td><td>' + (N(e.prev_horas) ? fmt(e.prev_horas, 0) + ' h' : '') + (N(e.prev_horas) && N(e.prev_dias) ? ' · ' : '') + (N(e.prev_dias) ? fmt(e.prev_dias, 0) + ' días' : '') + (!N(e.prev_horas) && !N(e.prev_dias) ? '—' : '') + '</td><td>' + fdate(e.ultimo_preventivo) + '</td><td class="n">' + (e.tiene_horometro ? fmt(o.hor.h, 0) + ' h<small>' + fdate(o.hor.f) + '</small>' : '—') + '</td><td>' + fdate(o.prox) + (o.reprog ? '<small>reprogramado</small>' : '') + '</td><td class="n">' + (o.rest == null ? '—' : fmt(o.rest, 0) + ' h') + '</td><td>' + st(o.est, o.cls) + '</td><td class="row"><button class="btn" data-prev="' + esc(e.name) + '">Registrar preventivo</button>' + (o.prox ? '<button class="btn" data-rep="' + esc(e.name) + '" data-venc="' + esc(o.prox) + '">Reprogramar</button>' : '') + '</td></tr>'; }).join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Programa de mantenimiento preventivo</h1><span class="sub">MS-FAB-PR-02-F-02. La próxima fecha sale del último preventivo y la frecuencia en días; las horas restantes, del horómetro de los partes de equipo. Avisa lo vencido y lo que vence en 7 días o en el último 10 % de sus horas.</span></div></div>' +
    '<div class="kpis"><div class="kpi"><span>Vencidos</span><b class="' + (c('Vencido') ? 'trd' : '') + '">' + c('Vencido') + '</b></div><div class="kpi"><span>Por vencer</span><b>' + c('Por vencer') + '</b></div><div class="kpi"><span>Al día</span><b>' + c('Al día') + '</b></div><div class="kpi"><span>Sin preventivo registrado</span><b>' + c('Sin preventivo registrado') + '</b></div><div class="kpi"><span>Sin frecuencia</span><b>' + c('Sin frecuencia') + '</b></div></div>' +
    (pr.length ? '<div class="tw"><table><thead><tr><th>Equipo</th><th>Ubicación</th><th>Frecuencia</th><th>Último</th><th class="n">Horómetro</th><th>Próximo</th><th class="n">Horas restantes</th><th>Estado</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('El programa aparece cuando haya equipos con su frecuencia de preventivo en el maestro.'));
}
function vCorr() {
  const ab = D.mant.filter((m) => m.tipo !== 'Preventivo' && m.estado !== 'Cerrado');
  const rows = D.mant.map((m) => '<tr><td><b class="mono">' + flink('Mantenimiento de Equipo', m.name) + '</b></td><td>' + fdate(m.fecha) + '</td><td>' + esc(m.tipo) + '</td><td>' + esc(m.equipo) + '<small>' + esc(m.equipo_nombre || '') + '</small></td><td>' + esc(m.falla || '') + '</td><td>' + st(m.estado, m.estado === 'Cerrado' ? 'ok' : 'am') + (m.estado_final ? '<small>' + esc(m.estado_final) + '</small>' : '') + '</td><td class="n">' + fmt(m.horas_fuera, 1) + '</td><td class="n">' + fmt(m.costo_total) + '</td><td>' + (m.mal_uso ? st('Mal uso · ' + (m.ot_cargo || ''), 'rd') : '') + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Registro de mantenimiento</h1><span class="sub">Cada intervención con su horómetro, trabajo, repuestos, horas fuera de servicio y costo. El costo es de la flota, salvo el daño por mal uso, que se carga a la OT que lo causó. Los repuestos se piden con requerimiento y pasan por Cotizaciones y OC.</span></div><div class="row"><button class="btn pri" data-new="Mantenimiento de Equipo" data-tipo="Correctivo">Reportar falla (correctivo)</button><button class="btn" data-new="Mantenimiento de Equipo" data-tipo="Preventivo">Registrar preventivo</button></div></div>' +
    '<div class="kpis"><div class="kpi hi"><span>Correctivos abiertos</span><b>' + ab.length + '</b></div><div class="kpi"><span>Intervenciones registradas</span><b>' + D.mant.length + '</b></div><div class="kpi"><span>Costo registrado S/</span><b>' + fmt(D.mant.reduce((t, m) => t + N(m.costo_total), 0)) + '</b></div><div class="kpi"><span>Con mal uso</span><b>' + D.mant.filter((m) => m.mal_uso).length + '</b></div></div>' +
    (D.mant.length ? '<div class="tw"><table><thead><tr><th>N°</th><th>Fecha</th><th>Tipo</th><th>Equipo</th><th>Falla</th><th>Estado</th><th class="n">Horas fuera</th><th class="n">Costo S/</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('Todavía no hay mantenimientos registrados.'));
}
function vVales() {
  const fuera = D.eq.filter((e) => e.ot_actual);
  const rows = D.vales.map((v) => '<tr><td><b class="mono">' + flink('Vale de Equipo', v.name) + '</b></td><td>' + st(v.tipo, v.tipo === 'Salida' ? 'bl' : 'ok') + '</td><td>' + fdate(v.fecha) + '</td><td>' + esc(v.equipo) + '<small>' + esc(v.equipo_nombre || '') + '</small></td><td>' + esc(v.ot) + '</td><td class="n">' + (N(v.horometro) ? fmt(v.horometro, 0) : '—') + '</td><td>' + esc(v.estado_equipo || '') + (v.mal_uso ? '<small class="trd">Mal uso · S/ ' + fmt(v.cargo_mal_uso) + '</small>' : '') + '</td><td>' + esc(v.recibe || '') + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Salida y retorno de equipos</h1><span class="sub">MS-FAB-PR-02-F-03. Todo equipo sale a una orden con vale: horómetro, estado, accesorios y certificado. Un equipo no operativo, sin familia de tarifa o con certificado vencido no sale.</span></div><div class="row"><button class="btn pri" data-new="Vale de Equipo" data-tipo="Salida">Vale de salida</button><button class="btn" data-new="Vale de Equipo" data-tipo="Retorno">Vale de retorno</button></div></div>' +
    '<div class="kpis"><div class="kpi hi"><span>Equipos fuera del taller</span><b>' + fuera.length + '</b></div><div class="kpi"><span>Vales emitidos</span><b>' + D.vales.length + '</b></div><div class="kpi"><span>Daños por mal uso S/</span><b>' + fmt(D.vales.reduce((t, v) => t + (v.mal_uso ? N(v.cargo_mal_uso) : 0), 0)) + '</b></div></div>' +
    (fuera.length ? '<h2>En órdenes ahora</h2><div class="tw"><table><thead><tr><th>Equipo</th><th>OT</th><th></th></tr></thead><tbody>' + fuera.map((e) => '<tr><td><b class="mono">' + esc(e.name) + '</b><small>' + esc(e.descripcion) + '</small></td><td>' + esc(e.ot_actual) + '</td><td><button class="btn" data-ret="' + esc(e.name) + '" data-ot="' + esc(e.ot_actual) + '">Registrar retorno</button></td></tr>').join('') + '</tbody></table></div>' : '') +
    (D.vales.length ? '<h2>Vales</h2><div class="tw"><table><thead><tr><th>N°</th><th>Tipo</th><th>Fecha</th><th>Equipo</th><th>OT</th><th class="n">Horómetro</th><th>Estado</th><th>Recibe</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('Todavía no hay vales de salida ni de retorno.'));
}
function vReps() {
  const rows = D.reps.map((r) => '<tr><td><b class="mono">' + flink('Reprogramacion de Preventivo', r.name) + '</b></td><td>' + esc(r.equipo) + '</td><td>' + fdate(r.vencia) + '</td><td>' + fdate(r.nueva_fecha) + '</td><td>' + esc(r.motivo) + '</td><td>' + st(r.estado, r.estado === 'Aprobada' ? 'ok' : r.estado === 'Rechazada' ? 'rd' : 'am') + '<small>' + esc(nom(r.solicitado_por)) + (r.aprobado_por ? ' → ' + esc(nom(r.aprobado_por)) : '') + '</small></td><td>' + (r.estado === 'Pendiente' && esGerFab() ? '<button class="btn ok" data-drep="Aprobada" data-n="' + esc(r.name) + '">Aprobar</button><button class="btn warn" data-drep="Rechazada" data-n="' + esc(r.name) + '">Rechazar</button>' : '') + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Reprogramación de preventivos</h1><span class="sub">Un preventivo que no se puede hacer en su fecha se reprograma con motivo y lo aprueba la Jefatura de Fabricación. La nueva fecha reemplaza la del programa.</span></div></div>' +
    (D.reps.length ? '<div class="tw"><table><thead><tr><th>N°</th><th>Equipo</th><th>Vencía</th><th>Nueva fecha</th><th>Motivo</th><th>Estado</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay reprogramaciones. Se piden desde el programa preventivo.'));
}
function vInf() {
  const rows = D.infs.map((r) => '<tr><td><b class="mono">' + flink('Informe Tecnico de Equipo', r.name) + '</b></td><td>' + fdate(r.fecha) + '</td><td>' + esc(r.equipo) + '</td><td>' + esc(r.motivo) + '</td><td class="n">' + fmt(r.pct_reposicion, 1) + ' %</td><td>' + esc(r.recomendacion) + '</td><td>' + st(r.estado, r.estado === 'Aprobado' ? 'ok' : r.estado === 'Rechazado' ? 'rd' : r.estado === 'Borrador' ? 'gy' : 'am') + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Informes técnicos de falla o baja</h1><span class="sub">MS-FAB-PR-02-F-04. Cuando la reparación cuesta la mitad o más del valor de reposición, la falla se repite o el equipo llega al fin de su vida útil. La baja la aprueba la Gerencia General.</span></div><div class="row"><button class="btn pri" data-new="Informe Tecnico de Equipo">Nuevo informe</button></div></div>' +
    (D.infs.length ? '<div class="tw"><table><thead><tr><th>N°</th><th>Fecha</th><th>Equipo</th><th>Motivo</th><th class="n">Reparación / reposición</th><th>Recomendación</th><th>Estado</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay informes técnicos.'));
}
function vInd() {
  const k = indicadores(S.fMes); const pc = (x) => x == null ? '—' : fmt(x * 100, 1) + ' %';
  const fam = Object.entries(k.fam).sort((a, b) => b[1].n - a[1].n).map(([f, v]) => '<tr><td>' + esc(f) + '</td><td class="n">' + v.n + '</td><td class="n">' + fmt(v.oper, 1) + '</td><td class="n">' + fmt(v.costo) + '</td><td class="n">' + (v.oper ? fmt(v.costo / v.oper) : '—') + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Mantenimiento de equipos</span><h1>Indicadores de la flota</h1><span class="sub">Disponibilidad, utilización (horas cargadas a órdenes según los partes de equipo) y costo de mantenimiento por hora. Horas hábiles: lunes a sábado, ' + HAB_DIA + ' h por día y por equipo activo.</span></div><label>Mes<input type="month" id="fbmes" value="' + esc(S.fMes) + '" style="max-width:180px"></label></div>' +
    '<div class="kpis"><div class="kpi"><span>Equipos activos</span><b>' + k.n + '</b></div><div class="kpi hi"><span>Disponibilidad</span><b>' + pc(k.disp) + '</b><small>' + fmt(k.fuera, 1) + ' h fuera de servicio</small></div><div class="kpi"><span>Utilización</span><b>' + pc(k.util) + '</b></div><div class="kpi"><span>Costo de mantenimiento por hora</span><b>' + (k.costoH == null ? '—' : 'S/ ' + fmt(k.costoH)) + '</b><small>S/ ' + fmt(k.costo) + ' · ' + fmt(k.oper, 1) + ' h de operación</small></div><div class="kpi"><span>Preventivos cerrados en el mes</span><b>' + k.prev + '</b></div></div>' +
    (fam ? '<h2>Por familia de tarifa</h2><div class="tw"><table><thead><tr><th>Familia</th><th class="n">Equipos</th><th class="n">Horas de operación</th><th class="n">Costo de mantenimiento S/</th><th class="n">Costo por hora S/</th></tr></thead><tbody>' + fam + '</tbody></table></div><div class="sub">Oficina Técnica contrasta el costo por hora de cada familia con el componente de mantenimiento de su tarifa.</div>' : vacio('Los indicadores se calculan cuando haya equipos activos en el maestro.'));
}

function render() {
  const pend = D.hijas.filter((h) => h.ap === 'Enviada').length;
  const venc = D.eq.map(programa).filter((o) => o.est === 'Vencido').length;
  const corr = D.mant.filter((m) => m.tipo !== 'Preventivo' && m.estado !== 'Cerrado').length;
  const reps = D.reps.filter((r) => r.estado === 'Pendiente').length;
  const infs = D.infs.filter((r) => r.estado === 'Enviado a Gerencia General').length;
  const b = (n) => n ? '<span class="badge">' + n + '</span>' : '';
  const nb = (v, t, n) => '<button data-v="' + v + '"' + (S.view === v ? ' aria-current="page"' : '') + '>' + t + b(n) + '</button>';
  const V = { aprob: vAprob, ots: vOts, av: vAvOts, lp: vLp, eq: vEquipos, prev: vPrev, corr: vCorr, vales: vVales, reps: vReps, inf: vInf, ind: vInd };
  host.innerHTML = '<div class="app"><nav class="nav"><div class="brand"><div class="logo">F</div><div><b>FABRICACIÓN</b><small>METASIL · taller y equipos</small></div></div>' +
    '<div class="navh">Fabricación</div>' + nb('aprob', 'Aprobación de hijas', pend) + nb('ots', 'Órdenes del taller', 0) + nb('av', 'Avance por orden', 0) + (AV.ot && AV.listas[AV.ot] ? nb('lp', 'Avance · ' + esc((D.ots.find((o) => o.name === AV.ot) || {}).project_name || AV.ot), 0) : '') +
    '<div class="navh">Mantenimiento de equipos</div>' + nb('eq', 'Maestro de equipos', 0) + nb('prev', 'Programa preventivo', venc) + nb('corr', 'Registro de mantenimiento', corr) + nb('vales', 'Salidas y retornos', 0) + nb('reps', 'Reprogramaciones', reps) + nb('inf', 'Informes técnicos', infs) + nb('ind', 'Indicadores', 0) +
    '<div class="navh"></div><button class="soft" data-act="refresh">↻ Actualizar</button></nav>' +
    '<main class="main">' + (S.err ? '<div class="msg r">' + esc(S.err) + '</div>' : '') + (S.loaded ? V[S.view]() : '<div class="load">Cargando…</div>') + '</main></div>';
}

// ---------- avance de fabricación (MS-FAB-PR-01-F-01 y F-04) ----------
const AV = { listas: {}, piezas: [], planos: [], mats: [], horas: {}, faseOT: {}, ot: '', corte: hoy(), tab: 'piezas', q: '', fEt: '' };
const pct = (x) => (x === '' || x == null) ? '—' : fmt(x * 100, 1) + ' %';
const ctlB = (c) => !c ? st('Conforme', 'ok') : st(c, FAB.esError(c) ? 'rd' : 'am');
async function cargarAvance() {
  const q = (dt, o) => list(dt, o).catch(() => []);
  const [ls, hm, pz, pl, mt, fo, ts] = await Promise.all([
    q('Lista de Piezas', { fields: ['name', 'ot', 'cliente', 'nivel', 'medicion', 'inicio', 'termino', 'toneladas_meta', 'merma_apu', 'kg_entregado', 'pres_principales', 'pres_secundarios', 'ultimo_corte', 'avance_total'] }),
    q('HH META Fase FAB', { parent: 'Lista de Piezas', fields: ['parent', 'fase', 'hh'] }),
    q('Pieza de Fabricacion', { fields: ['name', 'ot', 'marca', 'descripcion', 'tipo', 'plano', 'revision', 'perfil', 'material', 'cantidad', 'peso_unit', 'coladas', 'hab_term', 'hab_lib', 'arm_term', 'arm_lib', 'sol_term', 'sol_lib', 'tercero', 'tercero_rec', 'pintura', 'pin_term', 'pin_lib', 'premontaje', 'pre_lib', 'guia', 'despachado', 'reprocesos', 'hh_std_unit'], order_by: 'marca asc' }),
    q('Plano de Taller', { fields: ['name', 'ot', 'plano', 'titulo', 'revision', 'elaborado_por', 'emitido', 'aprobado', 'aprobado_por'], order_by: 'plano asc' }),
    q('Material de Fabricacion', { fields: ['name', 'ot', 'clase', 'perfil', 'material', 'codigo', 'descripcion', 'unidad', 'cantidad', 'requerido_taller', 'requerimiento', 'orden_compra', 'proveedor', 'fecha_comprometida', 'recibida', 'certificado', 'coladas', 'recibido', 'entregada'], order_by: 'clase asc, perfil asc' }),
    q('Fase de OT', { filters: [['fase', 'like', 'FAB-%']], fields: ['ot', 'fase', 'hh_meta', 'inicio', 'fin'] }),
    q('Timesheet', { filters: [['docstatus', '<', 2]], fields: ['metasil_ot', CH('Timesheet Detail', 'fase_de_ejecucion') + ' as fase', CH('Timesheet Detail', 'hours') + ' as hours', CH('Timesheet Detail', 'project') + ' as project'] }),
  ]);
  AV.listas = {}; ls.forEach((l) => { AV.listas[l.ot] = Object.assign(l, { _meta: {} }); });
  hm.forEach((r) => { if (AV.listas[r.parent]) AV.listas[r.parent]._meta[r.fase] = r.hh; });
  AV.faseOT = {}; fo.forEach((r) => { (AV.faseOT[r.ot] = AV.faseOT[r.ot] || {})[r.fase] = r; });
  AV.horas = {}; ts.forEach((t) => { const ot = t.project || t.metasil_ot; if (!ot || !String(t.fase || '').startsWith('FAB-')) return; const h = (AV.horas[ot] = AV.horas[ot] || {}); h[t.fase] = (h[t.fase] || 0) + N(t.hours); });
  AV.piezas = pz; AV.planos = pl; AV.mats = mt;
}
function calcFab(ot, K) {
  const l = AV.listas[ot] || {};
  const piezas = AV.piezas.filter((x) => x.ot === ot), planos = AV.planos.filter((x) => x.ot === ot), mats = AV.mats.filter((x) => x.ot === ot);
  const planosMap = {}; planos.forEach((p) => { planosMap[p.plano] = p; });
  const cntM = {}; piezas.forEach((x) => { cntM[x.marca] = (cntM[x.marca] || 0) + 1; });
  const cntP = {}; planos.forEach((p) => { cntP[p.plano] = (cntP[p.plano] || 0) + 1; });
  const PZ = piezas.map((x) => { const r = FAB.pieza(x, { corte: K, nivel: l.nivel, medicion: l.medicion, planos: planosMap, dup: cntM[x.marca] > 1 }); return Object.assign({}, x, { _r: r, _control: r.control }); });
  const PL = planos.map((p) => { const r = FAB.plano(p, K, piezas, cntP[p.plano] > 1); return Object.assign({}, p, { _r: r, _control: r.control }); });
  const merma = (l.merma_apu === null || l.merma_apu === undefined || l.merma_apu === '') ? '' : N(l.merma_apu) / 100;
  const prin = mats.filter((m) => m.clase === 'Principal').map((m) => ({ perfil: m.perfil, material: m.material, kg_comprar: m.cantidad, requerido_taller: m.requerido_taller, requerimiento: m.requerimiento, orden_compra: m.orden_compra, proveedor: m.proveedor, fecha_comprometida: m.fecha_comprometida, kg_recibido: m.recibida, certificado: m.certificado, coladas: m.coladas, recibido: m.recibido, kg_entregado: m.entregada, _name: m.name }));
  const sec = mats.filter((m) => m.clase === 'Secundario').map((m) => ({ codigo: m.codigo, descripcion: m.descripcion, unidad: m.unidad, cantidad: m.cantidad, requerido_taller: m.requerido_taller, requerimiento: m.requerimiento, orden_compra: m.orden_compra, proveedor: m.proveedor, fecha_comprometida: m.fecha_comprometida, recibida: m.recibida, recibido: m.recibido, entregada: m.entregada, _name: m.name }));
  const MT = mats.length ? FAB.materiales({ ot, corte: K, merma, pp: l.pres_principales, ps: l.pres_secundarios }, prin, sec, piezas) : null;
  const fo = AV.faseOT[ot] || {};
  const hh_meta = {}; FAB.FASES.forEach((f) => { const v1 = l._meta ? l._meta[f] : undefined; hh_meta[f] = (v1 !== undefined && v1 !== null && N(v1) > 0) ? v1 : (fo[f] && N(fo[f].hh_meta) > 0 ? fo[f].hh_meta : ''); });
  const kgEnt = N(l.kg_entregado) || (MT ? MT.kgEnt : 0);
  const R = FAB.resumen({ ot, nivel: l.nivel, medicion: l.medicion, toneladas_meta: l.toneladas_meta, merma_apu: merma, kg_entregado: kgEnt, hh_meta, horas: AV.horas[ot] || {}, inicio: l.inicio, termino: l.termino }, PZ, PL, K, MT);
  return { l, PZ, PL, MT, R };
}
function vAvOts() {
  const K = hoy();
  const rows = D.ots.map((o) => {
    const l = AV.listas[o.name]; let av = '—', ton = '—', res = '';
    if (l) { const c = calcFab(o.name, K); av = pct(c.R.tot.avance); ton = fmt(c.R.side.tLista, 2) + ' t'; res = c.R.ok ? st('Conforme', 'ok') : st('Con controles', 'rd'); }
    return '<tr><td><b class="mono">' + flink('Project', o.name) + '</b><small>' + esc(o.project_name || '') + '</small></td><td>' + esc(o.metasil_tipo_ot || '—') + (o.metasil_ot_madre ? '<small>Madre ' + esc(o.metasil_ot_madre) + '</small>' : '') + '</td><td class="n">' + ton + '</td><td class="n">' + av + '</td><td>' + res + '</td><td>' + (l ? '<button class="btn pri" data-lpopen="' + esc(o.name) + '">Abrir avance</button>' : (frappe.model.can_create('Lista de Piezas') ? '<button class="btn" data-lpnew="' + esc(o.name) + '">Crear lista de piezas</button>' : st('Sin lista', 'gy'))) + '</td></tr>';
  }).join('');
  return '<div class="head"><div class="t"><span class="crumb">Fabricación</span><h1>Avance por orden</h1><span class="sub">MS-FAB-PR-01: el taller se controla por lo que produce. Cada marca avanza etapa por etapa y cuenta solo cuando Calidad corporativa la libera; las horas gastadas no son avance.</span></div></div>' +
    (D.ots.length ? '<div class="tw"><table><thead><tr><th>OT</th><th>Tipo</th><th class="n">Toneladas de la lista</th><th class="n">Avance hoy</th><th>Controles</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div><div class="sub">Avance hoy = promedio de las fases medidas pesado por sus HH del META (referencial). La PMO pondera cada fase por su presupuesto en el libro de control.</div>' : vacio('Todavía no hay OT de fabricación.'));
}
function vLp() {
  const ot = AV.ot, l = AV.listas[ot];
  if (!ot || !l) return vacio('Elija una orden en «Avance por orden».', '<button class="btn" data-v="av">Ver órdenes</button>');
  const K = AV.corte || hoy();
  const c = calcFab(ot, K), R = c.R, hhMed = l.medicion === 'HH estándar';
  const nm = (D.ots.find((o) => o.name === ot) || {}).project_name || ot;
  const fases = R.fases.map((f) => '<tr><td class="mono">' + f.fase + '</td><td>' + esc(f.nombre) + '</td><td class="n">' + (f.E === '' ? '—' : fmt(f.E, 2)) + '</td><td class="n">' + (f.F === '' ? '—' : fmt(f.F, 2)) + '</td><td class="n"><b>' + pct(f.G) + '</b></td><td class="n">' + (f.H === '' ? '—' : fmt(f.H, 0)) + '</td><td class="n">' + (f.I === '' ? '—' : fmt(f.I, 1)) + '</td><td class="n">' + (f.J === '' ? '—' : fmt(f.J, 0)) + '</td><td class="n">' + (f.K === '' ? '—' : (f.K < 0.9 ? st(fmt(f.K, 2), 'am') : fmt(f.K, 2))) + '</td><td class="n">' + (f.L === '' ? '—' : fmt(f.L, 2)) + '</td><td class="n">' + (f.M === '' ? '—' : fmt(f.M, 2)) + '</td></tr>').join('');
  const T = R.tot;
  const ctls = R.ctl.map(([k, x]) => '<tr><td>' + esc(k) + '</td><td>' + (x === 'Conforme' || x.startsWith('Lista conforme') ? st(x, 'ok') : x.startsWith('Aviso') ? st(x, 'am') : st(x, 'rd')) + '</td></tr>').join('');
  const kp = (t, x, s, hi) => '<div class="kpi' + (hi ? ' hi' : '') + '"><span>' + t + '</span><b>' + x + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
  const S_ = R.side;
  const tabs = [['piezas', 'Piezas (' + c.PZ.length + ')'], ['planos', 'Planos de taller (' + c.PL.length + ')'], ['mat', 'Materiales (' + (AV.mats.filter((m) => m.ot === ot).length) + ')']].map(([k, t]) => '<button class="chip" data-lptab="' + k + '" aria-pressed="' + (AV.tab === k) + '">' + t + '</button>').join('');
  let tabla = '';
  const q = AV.q.toLowerCase();
  if (AV.tab === 'piezas') {
    const ETS = ['Por habilitar', 'Habilitado por liberar', 'Habilitado liberado', 'Armado liberado', 'Soldadura liberada', 'Tercero recibido', 'Pintura liberada', 'Premontaje liberado', 'Despachado'];
    const ch = ['', '__ctl'].concat(ETS).map((k) => { const n = k === '' ? c.PZ.length : k === '__ctl' ? c.PZ.filter((x) => FAB.esError(x._control)).length : c.PZ.filter((x) => x._r.etapa === k).length; return (n || k === '' || AV.fEt === k) ? '<button class="chip" data-lpet="' + esc(k) + '" aria-pressed="' + (AV.fEt === k) + '">' + (k === '' ? 'Todas' : k === '__ctl' ? 'Con control pendiente' : k) + ' <i>' + n + '</i></button>' : ''; }).join('');
    const fl = c.PZ.filter((x) => (!AV.fEt || (AV.fEt === '__ctl' ? FAB.esError(x._control) : x._r.etapa === AV.fEt)) && (!q || [x.marca, x.descripcion, x.plano, x.perfil].join(' ').toLowerCase().includes(q)));
    const d = (x) => x ? fdate(x) : '·';
    tabla = '<div class="toolbar"><div class="chips">' + ch + '</div><input class="inp" id="lpq" placeholder="Buscar marca, descripción, plano, perfil" value="' + esc(AV.q) + '"></div>' +
      (fl.length ? '<div class="tw"><table><thead><tr><th>Marca</th><th>Plano · rev.</th><th>Tipo</th><th class="n">kg</th>' + (hhMed ? '<th class="n">HH std</th>' : '') + '<th>Habilitado</th><th>Armado</th><th>Soldadura</th><th>Pintura</th><th>Despacho</th><th>Etapa</th><th>Control</th></tr></thead><tbody>' +
        fl.slice(0, 500).map((x) => '<tr><td><b class="mono">' + flink('Pieza de Fabricacion', x.name, x.marca) + '</b><small>' + esc(x.descripcion || '') + '</small></td><td class="mono">' + esc(x.plano) + ' · ' + esc(x.revision) + '</td><td>' + esc(x.tipo === 'Conjunto soldado' ? 'Conjunto' : 'Suelta') + '</td><td class="n">' + fmt(x._r.kg, 1) + '</td>' + (hhMed ? '<td class="n">' + fmt(x._r.hh, 1) + '</td>' : '') + '<td>' + d(x.hab_lib) + '</td><td>' + (x.tipo === 'Conjunto soldado' ? d(x.arm_lib) : '—') + '</td><td>' + (x.tipo === 'Conjunto soldado' ? d(x.sol_lib) : '—') + '</td><td>' + (x.pintura === 'Sí' ? d(x.pin_lib) : '—') + '</td><td>' + d(x.despachado) + '</td><td>' + st(x._r.etapa, x._r.etapa === 'Despachado' ? 'ok' : 'bl') + '</td><td>' + ctlB(x._control) + '</td></tr>').join('') + '</tbody></table></div>' : vacio(c.PZ.length ? 'Ninguna marca con este filtro.' : 'La lista no tiene marcas. Ingeniería de taller las carga con los planos aprobados.'));
  } else if (AV.tab === 'planos') {
    tabla = c.PL.length ? '<div class="tw"><table><thead><tr><th>Plano</th><th>Título</th><th>Rev.</th><th>Emitido</th><th>Aprobado</th><th class="n">kg que cubre</th><th class="n">Avance</th><th>Estado</th><th>Control</th></tr></thead><tbody>' +
      c.PL.map((p) => '<tr><td><b class="mono">' + flink('Plano de Taller', p.name, p.plano) + '</b></td><td>' + esc(p.titulo) + '</td><td class="mono">' + esc(p.revision) + '</td><td>' + fdate(p.emitido) + '</td><td>' + fdate(p.aprobado) + '<small>' + esc(p.aprobado_por || '') + '</small></td><td class="n">' + fmt(p._r.kg, 1) + '</td><td class="n">' + pct(p._r.av) + '</td><td>' + st(p._r.estado, p._r.estado === 'Aprobado' ? 'ok' : 'am') + '</td><td>' + ctlB(p._control) + '</td></tr>').join('') + '</tbody></table></div><div class="sub">FAB-01: plano emitido para aprobación 50 %, aprobado 100 %, pesado por los kg (o HH estándar) que cubre. No se habilita una marca cuyo plano no está aprobado.</div>' : vacio('No hay planos de taller registrados.');
  } else {
    const M = c.MT;
    tabla = !M ? vacio('No hay materiales registrados. Ingeniería de taller arma el estado con la lista de piezas: principales por perfil y material, secundarios por ítem.') :
      '<div class="kpis">' + kp('Toneladas a comprar', fmt(M.tComp, 2), fmt(M.tOC, 2) + ' t con orden de compra') + kp('Recibidas con certificado', fmt(M.tRec, 2) + ' t', pct(M.avP) + ' de principales') + kp('Secundarios recibidos completos', pct(M.avS)) + kp('Avance FAB-02', pct(M.av), N(l.pres_principales) && N(l.pres_secundarios) ? 'pondera por presupuesto' : 'solo principales', 1) + kp('Kg entregados a la orden', fmt(M.kgEnt, 0)) + '</div>' +
      '<h2>Principales</h2><div class="tw"><table><thead><tr><th>Perfil · material</th><th class="n">kg lista</th><th class="n">kg a comprar</th><th>OC · proveedor</th><th>Comprometida</th><th class="n">Recibidos</th><th>Cert.</th><th class="n">Entregados</th><th>Estado</th><th>Control</th></tr></thead><tbody>' +
      M.P.map((r) => '<tr><td><b>' + flink('Material de Fabricacion', r.m._name, r.m.perfil) + '</b><small>' + esc(r.m.material) + '</small></td><td class="n">' + fmt(r.kg_lista, 0) + '</td><td class="n">' + fmt(r.m.kg_comprar, 0) + '</td><td>' + esc(r.m.orden_compra || '—') + '<small>' + esc(r.m.proveedor || '') + '</small></td><td>' + fdate(r.m.fecha_comprometida) + '</td><td class="n">' + fmt(r.m.kg_recibido, 0) + '</td><td>' + esc(r.m.certificado || '—') + '</td><td class="n">' + fmt(r.m.kg_entregado, 0) + '</td><td>' + st(r.estado, r.estado === 'Atrasado' || r.estado === 'Recibido sin certificado' ? 'rd' : r.estado.startsWith('Entregado') || r.estado === 'Recibido' ? 'ok' : 'am') + '</td><td>' + ctlB(r.control) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<h2>Secundarios</h2><div class="tw"><table><thead><tr><th>Ítem</th><th>Und.</th><th class="n">Requerido</th><th>OC</th><th>Comprometida</th><th class="n">Recibido</th><th class="n">Entregado</th><th>Estado</th><th>Control</th></tr></thead><tbody>' +
      M.S.map((r) => '<tr><td><b>' + flink('Material de Fabricacion', r.m._name, r.m.descripcion) + '</b><small>' + esc(r.m.codigo || '') + '</small></td><td>' + esc(r.m.unidad) + '</td><td class="n">' + fmt(r.m.cantidad, 2) + '</td><td>' + esc(r.m.orden_compra || '—') + '</td><td>' + fdate(r.m.fecha_comprometida) + '</td><td class="n">' + fmt(r.m.recibida, 2) + '</td><td class="n">' + fmt(r.m.entregada, 2) + '</td><td>' + st(r.estado, r.estado === 'Atrasado' ? 'rd' : r.estado.startsWith('Entregado') || r.estado === 'Recibido' ? 'ok' : 'am') + '</td><td>' + ctlB(r.control) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<h2>Controles del estado de materiales</h2><div class="tw"><table><tbody>' + M.ctl.map(([k, x]) => '<tr><td>' + esc(k) + '</td><td>' + (x === 'Conforme' || x.startsWith('Estado conforme') ? st(x, 'ok') : x.startsWith('Aviso') ? st(x, 'am') : st(x, 'rd')) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  const nuevo = (dt, t) => frappe.model.can_create(dt) ? '<button class="btn" data-lpnuevo="' + esc(dt) + '">' + t + '</button>' : '';
  return '<div class="head"><div class="t"><span class="crumb"><a class="lk" data-v="av">Avance por orden</a> › ' + esc(nm) + '</span><h1>Lista de piezas y control de producción</h1><span class="sub">' + esc(l.cliente || '') + ' · nivel ' + esc(l.nivel || '—') + ' · medición por ' + esc(l.medicion || 'Toneladas') + '</span></div>' +
    '<div class="row"><label>Fecha de corte <input type="date" class="inp" id="lpcorte" value="' + esc(K) + '"></label>' + nuevo('Pieza de Fabricacion', 'Nueva marca') + nuevo('Plano de Taller', 'Nuevo plano') + nuevo('Material de Fabricacion', 'Nuevo material') + '<a class="btn" href="' + esc(frappe.utils.get_form_link('Lista de Piezas', ot)) + '" target="_blank">Cabecera y HH del META</a>' + (frappe.model.can_write('Corte de Control OT') ? '<button class="btn pri" data-lpcorte="' + esc(ot) + '">Pasar avance al corte de control</button>' : '') + '</div></div>' +
    '<div class="kpis">' + kp('Avance de la fabricación', pct(T.avance), 'fases medidas, pesadas por HH del META', 1) + kp('Toneladas de la lista', fmt(S_.tLista, 2), S_.difMeta === '' ? 'META sin toneladas' : (S_.difMeta >= 0 ? '+' : '') + fmt(S_.difMeta * 100, 1) + ' % contra el META') + kp('Índice de productividad', T.K === '' ? '—' : fmt(T.K, 2), 'FAB-01 a FAB-08 · meta ≥ 0,90') + kp('Merma real', S_.mermaReal === '' ? '—' : pct(S_.mermaReal), S_.merma_apu === '' ? '' : 'APU ' + pct(S_.merma_apu)) + (hhMed ? kp('HH estándar de la lista', fmt(S_.hhLista, 0)) : '') + '</div>' +
    '<h2>Avance por fase al ' + fdate(K) + '</h2><div class="tw"><table><thead><tr><th>Fase</th><th>Etapa</th><th class="n">t que la llevan</th><th class="n">t liberadas</th><th class="n">Avance</th><th class="n">HH META</th><th class="n">HH ganadas</th><th class="n">Horas tareadas</th><th class="n">Índice</th><th class="n">HH/t real</th><th class="n">HH/t META</th></tr></thead><tbody>' + fases +
    '<tr class="tot"><td colspan="5"><b>Ingeniería de taller y fabricación (FAB-01 a FAB-08)</b></td><td class="n">' + (T.H === '' ? '—' : fmt(T.H, 0)) + '</td><td class="n">' + (T.I === '' ? '—' : fmt(T.I, 1)) + '</td><td class="n">' + (T.J === '' ? '—' : fmt(T.J, 0)) + '</td><td class="n"><b>' + (T.K === '' ? '—' : fmt(T.K, 2)) + '</b></td><td></td><td></td></tr></tbody></table></div>' +
    '<div class="sub">FAB-02 sale del estado de materiales (toneladas recibidas con certificado). FAB-09 (pruebas y dossier) lo registra la PMO con Calidad corporativa. FAB-11 avanza por tiempo. Las horas tareadas salen del tareo por OT y fase; las HH del META, de la cabecera o de las fases de la OT.</div>' +
    '<h2>Controles</h2><div class="tw"><table><tbody>' + ctls + '</tbody></table></div>' +
    '<div class="chips">' + tabs + '</div>' + tabla;
}
async function pasarCorteFab(ot) {
  const cortes = await list('Corte de Control OT', { filters: { ot }, fields: ['name', 'numero', 'fecha', 'estado'], order_by: 'fecha desc' });
  if (!cortes.length) { frappe.msgprint('La OT no tiene cortes de control. La PMO los programa en el módulo PMO.'); return; }
  const d = new frappe.ui.Dialog({ title: 'Pasar avance al corte de control', fields: [{ fieldname: 'c', fieldtype: 'Select', label: 'Corte', reqd: 1, default: (() => { const pend = cortes.filter((c) => c.estado !== 'Revisado por PMO').sort((a, b) => (a.fecha < b.fecha ? -1 : 1)); const d = pend.find((c) => c.fecha >= hoy()) || pend[pend.length - 1] || cortes[0]; return d.name; })(), options: cortes.map((c) => ({ value: c.name, label: 'Corte ' + (c.numero || '') + ' · ' + fdate(c.fecha) + ' · ' + (c.estado || '') })) }, { fieldtype: 'HTML', options: '<div class="text-muted small">Se calcula el avance de cada fase FAB a la fecha del corte con la lista de piezas, los planos y el estado de materiales, y se escribe en su tabla de avances. FAB-09 no se toca: lo registra la PMO con Calidad.</div>' }],
    primary_action_label: 'Pasar avance', primary_action: async (val) => {
      d.hide(); S.busy = true;
      try {
        const doc = await call('frappe.client.get', { doctype: 'Corte de Control OT', name: val.c });
        await cargarAvance();
        const c = calcFab(ot, doc.fecha);
        if (!c.R.ok && !(await confirmar('La lista tiene controles pendientes al ' + fdate(doc.fecha) + ' («no da avance» según el formato). ¿Pasar el avance igual?'))) return;
        const prevC = cortes.filter((x) => x.fecha < doc.fecha).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
        const prev = {};
        if (prevC) { const pd = await call('frappe.client.get', { doctype: 'Corte de Control OT', name: prevC.name }); (pd.avances || []).forEach((r) => { prev[r.fase] = N(r.avance); }); }
        const escribir = c.R.fases.filter((f) => f.G !== '' && f.fase !== 'FAB-09');
        const set = new Set(escribir.map((f) => f.fase));
        doc.avances = (doc.avances || []).filter((r) => !set.has(r.fase));
        escribir.forEach((f) => { const a = Math.round(f.G * 1000) / 10; doc.avances.push({ fase: f.fase, avance: a, nota: (prev[f.fase] !== undefined && a < prev[f.fase] - 1e-9 ? 'Baja respecto al corte anterior (reproceso o corrección de la lista). ' : '') + 'Lista de piezas FAB al ' + fdate(doc.fecha) }); });
        await call('frappe.client.save', { doc });
        await call('frappe.client.set_value', { doctype: 'Lista de Piezas', name: ot, fieldname: { ultimo_corte: doc.fecha, avance_total: c.R.tot.avance === '' ? 0 : Math.round(c.R.tot.avance * 1000) / 10, resultado: c.R.ctl[c.R.ctl.length - 1][1] } });
        toast('Avance FAB pasado al corte ' + (doc.numero || doc.name));
        await cargarAvance(); render();
      } catch (e) { frappe.msgprint('No se pudo pasar el avance: ' + esc((e && e.message) || e)); } finally { S.busy = false; }
    } });
  d.show();
}

// ---------- eventos ----------
host.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button,[data-v]'); if (!t || S.busy) return;
  const ds = t.dataset;
  if (ds.v) { S.view = ds.v; S.q = ''; lpURL(); render(); return; }
  if (ds.act === 'refresh') { S.loaded = false; render(); await cargar(); render(); return; }
  if (ds.fap != null) { S.fAp = ds.fap; render(); return; }
  if (ds.lpopen) { AV.ot = ds.lpopen; AV.corte = hoy(); AV.tab = 'piezas'; AV.q = ''; AV.fEt = ''; S.view = 'lp'; lpURL(); render(); return; }
  if (ds.lpnew) { const o = D.ots.find((x) => x.name === ds.lpnew) || {}; nuevo('Lista de Piezas', { ot: ds.lpnew }); return; }
  if (ds.lptab) { AV.tab = ds.lptab; AV.q = ''; render(); return; }
  if (ds.lpet != null) { AV.fEt = ds.lpet; render(); return; }
  if (ds.lpnuevo) { nuevo(ds.lpnuevo, { ot: AV.ot }); return; }
  if (ds.lpcorte) { await pasarCorteFab(ds.lpcorte); return; }
  if (ds.fest != null) { S.fEst = ds.fest; render(); return; }
  if (ds.dec) { S.busy = true; try { await decidir(ds.p, ds.cz, ds.dec); } finally { S.busy = false; } return; }
  if (ds.new) { const v = {}; if (ds.tipo) v.tipo = ds.tipo; nuevo(ds.new, v); return; }
  if (ds.prev) { nuevo('Mantenimiento de Equipo', { equipo: ds.prev, tipo: 'Preventivo' }); return; }
  if (ds.rep) { nuevo('Reprogramacion de Preventivo', { equipo: ds.rep, vencia: ds.venc }); return; }
  if (ds.ret) { nuevo('Vale de Equipo', { equipo: ds.ret, tipo: 'Retorno', ot: ds.ot }); return; }
  if (ds.drep) {
    if (!esGerFab()) return; S.busy = true; try {
    let com = '';
    if (ds.drep === 'Rechazada') { com = await pedir('Motivo del rechazo', 'Rechazar reprogramación', 'Rechazar'); if (!com) return; }
    else if (!(await confirmar('¿Aprobar la reprogramación ' + esc(ds.n) + '?'))) return;
    await call('frappe.client.set_value', { doctype: 'Reprogramacion de Preventivo', name: ds.n, fieldname: { estado: ds.drep, aprobado_por: frappe.session.user, fecha_decision: frappe.datetime.now_datetime(), comentario: com || '' } });
    toast('Reprogramación ' + ds.drep.toLowerCase()); await cargarMant(); render(); } finally { S.busy = false; } return;
  }
});
function lpURL() { try { const u = new URL(location.href); u.searchParams.set('v', S.view); if (S.view === 'lp' && AV.ot) u.searchParams.set('ot', AV.ot); else u.searchParams.delete('ot'); history.replaceState(history.state, '', u.toString()); } catch (e) {} }
host.addEventListener('input', (ev) => {
  if (ev.target.id === 'lpq') { AV.q = ev.target.value; const pos = ev.target.selectionStart; render(); const i = host.querySelector('#lpq'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return; }
  if (ev.target.id === 'fbq') { S.q = ev.target.value; const pos = ev.target.selectionStart; render(); const i = host.querySelector('#fbq'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
});
host.addEventListener('change', (ev) => { if (ev.target.id === 'lpcorte' && ev.target.value) { AV.corte = ev.target.value; render(); return; } if (ev.target.id === 'fbmes' && ev.target.value) { S.fMes = ev.target.value; render(); } });

(async () => {
  const p = new URLSearchParams(location.search); if (p.get('v')) S.view = p.get('v'); if (p.get('ot')) AV.ot = p.get('ot');
  render(); await cargar(); render();
  setInterval(async () => { if (document.hidden || !host.isConnected || S.busy) return; await cargar(); render(); }, 90000);
})();
})();
