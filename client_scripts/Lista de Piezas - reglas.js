// METASIL · serie MS-FAB-PR-01 · reglas de la lista de piezas, planos y estado de materiales (motor FAB_LIB v1)
(function(){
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

async function traerMeta(frm, forzar) {
  if (!frm.doc.ot) return;
  const fo = (await frappe.call('frappe.client.get_list', { doctype: 'Fase de OT', filters: { ot: frm.doc.ot }, fields: ['fase', 'hh_meta', 'inicio', 'fin'], limit_page_length: 0 })).message || [];
  const m = {}; fo.forEach((r) => { m[r.fase] = r.hh_meta; });
  if (forzar || !(frm.doc.hh_meta || []).length) { frm.clear_table('hh_meta'); FAB.FASES.forEach((f) => frm.add_child('hh_meta', { fase: f, hh: m[f] || 0 })); frm.refresh_field('hh_meta'); }
  const ini = fo.map((r) => r.inicio).filter(Boolean).sort()[0], fin = fo.map((r) => r.fin).filter(Boolean).sort().pop();
  if (!frm.doc.inicio && ini) frm.set_value('inicio', ini);
  if (!frm.doc.termino && fin) frm.set_value('termino', fin);
  return fo.length;
}
frappe.ui.form.on('Lista de Piezas', {
  onload(frm) { if (frm.is_new() && !(frm.doc.hh_meta || []).length) { if (frm.doc.ot) traerMeta(frm); else { FAB.FASES.forEach((f) => frm.add_child('hh_meta', { fase: f, hh: 0 })); frm.refresh_field('hh_meta'); } } },
  async ot(frm) {
    if (!frm.doc.ot) return;
    const p = (await frappe.db.get_value('Project', frm.doc.ot, ['project_name', 'customer', 'metasil_linea', 'metasil_tipo_ot', 'metasil_ot_madre', 'expected_start_date', 'expected_end_date'])).message || {};
    if (p.metasil_linea !== 'FAB') frappe.msgprint('La OT ' + (p.project_name || frm.doc.ot) + ' no es de la línea FAB.');
    if (!frm.doc.cliente) { let c = p.customer || ''; if (p.metasil_tipo_ot === 'Hija' && p.metasil_ot_madre) { const m = (await frappe.db.get_value('Project', p.metasil_ot_madre, 'project_name')).message || {}; c = 'Orden madre ' + (m.project_name || p.metasil_ot_madre); } frm.set_value('cliente', c); }
    await traerMeta(frm, true);
    if (!frm.doc.inicio && p.expected_start_date) frm.set_value('inicio', p.expected_start_date);
    if (!frm.doc.termino && p.expected_end_date) frm.set_value('termino', p.expected_end_date);
  },
  async validate(frm) {
    const p = (await frappe.db.get_value('Project', frm.doc.ot, 'metasil_linea')).message || {};
    if (p.metasil_linea !== 'FAB') frappe.throw('La lista de piezas es solo para órdenes de la línea FAB (MS-FAB-PR-01).');
    if (frm.doc.inicio && frm.doc.termino && frm.doc.termino <= frm.doc.inicio) frappe.throw('El término vigente debe ser posterior al inicio.');
    const vistos = new Set();
    (frm.doc.hh_meta || []).forEach((r) => { if (!FAB.FASES.includes(r.fase)) frappe.throw('La fase ' + r.fase + ' no es de Fabricación.'); if (vistos.has(r.fase)) frappe.throw('La fase ' + r.fase + ' está repetida.'); vistos.add(r.fase); });
  },
  refresh(frm) {
    if (frm.is_new()) return;
    frm.add_custom_button('Traer HH del META (fases de la OT)', async () => { const n = await traerMeta(frm, true); frappe.show_alert({ message: n ? 'HH del META copiadas de las fases de la OT' : 'La OT no tiene fases con HH', indicator: n ? 'green' : 'orange' }); });
    frm.add_custom_button('Ver en Fabricación', () => { window.location.href = '/desk/metasil/fabricacion?v=lp&ot=' + encodeURIComponent(frm.doc.ot); });
  },
});

})();
