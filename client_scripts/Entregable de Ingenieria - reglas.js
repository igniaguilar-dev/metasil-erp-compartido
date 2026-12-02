// METASIL · serie MS-ING · reglas de los formatos (motor ING_LIB v1)
(function(){
/* ING_LIB v1 · motor de la serie MS-ING (PR-01-F-01, F-02, F-03, PR-04-F-02). Reproduce las fórmulas de los formatos Excel. */
var ING = (function () {
  const FER = ['2026-01-01','2026-04-02','2026-04-03','2026-05-01','2026-06-07','2026-06-29','2026-07-23','2026-07-28','2026-07-29','2026-08-06','2026-08-30','2026-10-08','2026-11-01','2026-12-08','2026-12-09','2026-12-25','2027-01-01','2027-03-25','2027-03-26','2027-05-01','2027-06-07','2027-06-29','2027-07-23','2027-07-28','2027-07-29','2027-08-06','2027-08-30','2027-10-08','2027-11-01','2027-12-08','2027-12-09','2027-12-25','2028-01-01','2028-04-13','2028-04-14','2028-05-01','2028-06-07','2028-06-29','2028-07-23','2028-07-28','2028-07-29','2028-08-06','2028-08-30','2028-10-08','2028-11-01','2028-12-08','2028-12-09','2028-12-25'];
  const FASES = ['ING-01','ING-02','ING-03','ING-04','ING-05','ING-06','ING-07','ING-08','ING-09','ING-10','ING-11','ING-12'];
  const ESPEC = ['ING-02','ING-03','ING-04','ING-05','ING-06','ING-07','ING-08','ING-09'];
  const v = (x) => (x === undefined || x === null) ? '' : String(x).trim();
  const fmt = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const D = (s) => new Date(s + 'T12:00:00');
  const util = (d, fer) => { const w = d.getDay(); return w > 0 && w < 6 && !fer.has(fmt(d)); };
  function workday(start, n, fer) { const d = D(start); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (util(d, fer)) k++; } return fmt(d); }
  function networkdays(a, b, fer) { let d = D(a), e = D(b), sg = 1; if (d > e) { const t = d; d = e; e = t; sg = -1; } let c = 0; while (d <= e) { if (util(d, fer)) c++; d.setDate(d.getDate() + 1); } return c * sg; }
  const dias = (a, b) => Math.round((D(b) - D(a)) / 86400000);
  // Código de proyecto: OT-CCC-TT-AA → CCCTTTAA
  function codigoProyecto(otName) {
    const s = v(otName).toUpperCase().replace(/^OT-/, '').split('-');
    const n = s.slice(0, 3).map((x) => parseInt(x, 10));
    if (s.length < 3 || n.some((x) => isNaN(x))) return 'Revise la OT';
    return String(n[0]).padStart(3, '0') + String(n[1]).padStart(3, '0') + String(n[2]).padStart(2, '0');
  }
  async function ctxOT(ot) { // feriados y plazos de la orden
    let hl = 'Peru 2026-2027', l = {};
    try { l = (await frappe.db.get_value('Lista de Entregables', ot, ['lista_feriados', 'plazo_rfi', 'plazo_revision', 'codigo_proyecto'])).message || {}; if (l.lista_feriados) hl = l.lista_feriados; } catch (e) {}
    let fer = new Set(FER);
    try { const h = (await frappe.call({ method: 'frappe.client.get', args: { doctype: 'Holiday List', name: hl }, error_handlers: {}, freeze: false })).message; if (h && h.holidays) fer = new Set(h.holidays.filter((x) => !x.weekly_off).map((x) => x.holiday_date)); } catch (e) {}
    return { fer, prfi: parseInt(l.plazo_rfi) || 0, prev: parseInt(l.plazo_revision) || 0, proy: l.codigo_proyecto || '' };
  }
  // ===== Entregable (F-02, hoja Entregables) =====
  // e: doc; c: {corte, proy, espSet, tipoSet, espFase, tipoFase, dup(bool), rfiExiste:Set, rfiAbierta:Set}
  function fase_usual(e, c) { const t = v(e.tipo); if (['MT','PR','AC','NI','CO','CR'].includes(t)) return 'ING-09'; if (t === 'LI') return 'ING-10'; return (c.espFase && c.espFase[v(e.especialidad)]) || ''; }
  function entregable(e, c) {
    const K = c.corte, f = v(e.fase), le = (x) => v(x) !== '' && v(x) <= K;
    const B = v(e.codigo), Cc = v(e.titulo);
    const r = { rev: '', estado: '', avance: null, hg: null, a_tiempo: '', sin_c: '', atraso: null, control: '' };
    if (!B && !Cc) return r;
    r.rev = v(e.rev_posterior) || (v(e.rev_0) ? '0' : v(e.rev_c) ? 'C' : v(e.rev_b) ? 'B' : v(e.rev_a) ? 'A' : '');
    const anul = v(e.anulado) !== '';
    if (anul) r.estado = 'Anulado';
    else if (!K) r.estado = '';
    else if (f === 'ING-11' && le(e.campo_fecha)) r.estado = 'Recibido conforme';
    else if (le(e.rev_0)) r.estado = 'Aprobado';
    else if (v(e.rfi) && c.rfiAbierta && c.rfiAbierta.has(v(e.rfi))) r.estado = 'Detenido por RFI';
    else if (le(e.rev_b) || le(e.rev_c)) r.estado = 'En revisión del cliente';
    else if (v(e.emision_prog) && K > v(e.emision_prog)) r.estado = 'Atrasado';
    else if (f === 'ING-10' && le(e.campo_fecha)) r.estado = 'Campo concluido';
    else if (le(e.rev_a)) r.estado = 'En revisión interna';
    else if (v(e.inicio_prog) && K >= v(e.inicio_prog)) r.estado = 'En elaboración';
    else r.estado = 'Por iniciar';
    if (!anul && K) {
      if (f === 'ING-10') r.avance = (le(e.rev_b) || le(e.rev_c) || le(e.rev_0)) ? 1 : le(e.campo_fecha) ? 0.7 : 0;
      else if (f === 'ING-11') r.avance = le(e.campo_fecha) ? 1 : 0;
      else r.avance = le(e.rev_0) ? 1 : le(e.rev_c) ? 0.8 : le(e.rev_b) ? 0.6 : le(e.rev_a) ? 0.3 : 0;
      r.hg = (parseFloat(e.hh_meta) || 0) * r.avance;
    }
    if (v(e.rev_b) && v(e.emision_prog) && !anul) r.a_tiempo = v(e.rev_b) <= v(e.emision_prog) ? 'Sí' : 'No';
    if (v(e.rev_0) && !anul) r.sin_c = v(e.rev_c) ? 'No' : 'Sí';
    if (!anul && v(e.emision_prog)) r.atraso = v(e.rev_b) ? Math.max(0, dias(e.emision_prog, e.rev_b)) : (K && K > v(e.emision_prog) ? dias(e.emision_prog, K) : 0);
    const nd = (B.match(/-/g) || []).length, seg = B.split('-');
    const fu = fase_usual(e, c);
    const fechas = [e.rev_a, e.rev_b, e.rev_c, e.rev_0, e.campo_fecha, e.verificado].map(v).filter(Boolean);
    const M = v(e.rev_a), N = v(e.rev_b), P = v(e.rev_c), Q = v(e.rev_0);
    r.control =
      (!B || !Cc || !v(e.especialidad) || !v(e.tipo) || !f || v(e.hh_meta) === '') ? 'Faltan datos: código, título, especialidad, tipo, fase u horas-hombre' :
      c.dup ? 'Código repetido' :
      !(f.startsWith('ING-') && FASES.includes(f)) ? 'La fase no es de Ingeniería' :
      f === 'ING-12' ? 'ING-12 se mide con las verificaciones: asigne el entregable a su especialidad' :
      (c.espSet && !c.espSet.has(v(e.especialidad))) ? 'Especialidad fuera de la tabla del MS-ING-IS-04' :
      (c.tipoSet && !c.tipoSet.has(v(e.tipo))) ? 'Tipo de archivo fuera de la tabla del MS-ING-IS-04' :
      (!anul && !v(e.emision_prog) && f !== 'ING-01' && f !== 'ING-11') ? 'Falta la emisión al cliente programada' :
      (v(e.emision_prog) && v(e.aprobacion_prog) && v(e.aprobacion_prog) < v(e.emision_prog)) ? 'La aprobación programada es anterior a la emisión programada' :
      (K && fechas.some((x) => x > K)) ? 'Fecha posterior a la fecha de corte' :
      (M && N && N < M) ? 'Rev. B anterior a la Rev. A' :
      (P && (!N || P < N)) ? 'Rev. C sin Rev. B o anterior a ella' :
      (Q && !N && f !== 'ING-11') ? 'Aprobado sin emisión al cliente (Rev. B)' :
      (Q && N && Q < N) ? 'Rev. 0 anterior a la Rev. B' :
      (N && !v(e.trm_b)) ? 'Falta el transmittal de la Rev. B' :
      (Q && !v(e.trm_0)) ? 'Falta el transmittal de la Rev. 0' :
      (N && !v(e.verificado) && f !== 'ING-11') ? 'Emitido al cliente sin verificación (check list MS-ING-PR-01-F-03)' :
      (v(e.rev_posterior) && !Q) ? 'Revisión posterior sin Rev. 0' :
      (v(e.rfi) && c.rfiExiste && !c.rfiExiste.has(v(e.rfi))) ? 'El RFI no existe' :
      (c.proy && B.slice(0, 8) !== c.proy) ? 'Aviso: el código no empieza con el código de proyecto ' + c.proy :
      (nd !== 5 && nd !== 7) ? 'Aviso: el código no sigue la estructura del MS-ING-IS-04' :
      ((seg[(nd === 7 ? 6 : 4) - 1] || '') !== v(e.especialidad) || (seg[(nd === 7 ? 7 : 5) - 1] || '') !== v(e.tipo)) ? 'Aviso: la especialidad o el tipo no coinciden con los del código' :
      (fu && fu !== f) ? 'Aviso: la fase usual de la especialidad ' + v(e.especialidad) + ' es ' + fu :
      (r.estado === 'Atrasado') ? 'Aviso: emisión al cliente atrasada ' + r.atraso + ' días' : '';
    return r;
  }
  const esError = (c) => !!c && !String(c).startsWith('Aviso');
  // ===== Resumen de la lista (F-02, hoja Resumen) =====
  // L: {inicio, termino, hh_meta:{fase:hh}}; ents: [{e, r, hhr}]
  function resumen(L, ents, K, rfis) {
    const vig = ents.filter((x) => !v(x.e.anulado));
    const fases = FASES.map((fa) => {
      const of = vig.filter((x) => v(x.e.fase) === fa);
      const E = of.length, F = of.reduce((s, x) => s + (parseFloat(x.e.hh_meta) || 0), 0);
      const G = parseFloat((L.hh_meta || {})[fa]) || 0;
      let I = '';
      if (fa === 'ING-01') { if (K && L.inicio && L.termino && L.termino > L.inicio) I = Math.max(0, Math.min(1, dias(L.inicio, K) / dias(L.inicio, L.termino))); }
      else if (fa === 'ING-12') { const pv = vig.filter((x) => ESPEC.includes(v(x.e.fase)) && v(x.e.codigo)); if (K && pv.length) I = pv.filter((x) => v(x.e.verificado) && v(x.e.verificado) <= K).length / pv.length; }
      else if (K && F) I = of.reduce((s, x) => s + (x.r.hg || 0), 0) / F;
      const base = G > 0 ? G : F;
      const J = I === '' ? '' : I * base, M = I === '' ? 0 : base;
      const Kr = of.reduce((s, x) => s + (parseFloat(x.hhr) || 0), 0);
      return { fase: fa, E, F, G, H: G ? F - G : '', I, J, M, K: Kr, L: (Kr && J !== '') ? J / Kr : '' };
    });
    const sM = fases.reduce((s, f) => s + f.M, 0), sJ = fases.reduce((s, f) => s + (f.J || 0), 0), sK = fases.reduce((s, f) => s + f.K, 0);
    const tot = { E: fases.reduce((s, f) => s + f.E, 0), F: fases.reduce((s, f) => s + f.F, 0), G: fases.reduce((s, f) => s + f.G, 0), I: sM ? sJ / sM : '', J: sJ, K: sK, L: sK ? sJ / sK : '' };
    tot.H = tot.G ? tot.F - tot.G : '';
    const cnt = (st) => ents.filter((x) => x.r.estado === st).length;
    const at = ents.filter((x) => x.r.a_tiempo), sc = ents.filter((x) => x.r.sin_c);
    const rf = rfis || [];
    const ind = {
      vigentes: vig.filter((x) => v(x.e.codigo)).length, aprobados: cnt('Aprobado') + cnt('Recibido conforme'), en_cliente: cnt('En revisión del cliente'),
      en_interna: cnt('En revisión interna') + cnt('En elaboración') + cnt('Campo concluido'), por_iniciar: cnt('Por iniciar'), atrasados: cnt('Atrasado'), detenidos: cnt('Detenido por RFI'),
      debian_emitirse: K ? vig.filter((x) => v(x.e.emision_prog) && v(x.e.emision_prog) <= K).length : '', emitidos: K ? vig.filter((x) => v(x.e.rev_b) && v(x.e.rev_b) <= K).length : '',
      debian_aprobarse: K ? vig.filter((x) => v(x.e.aprobacion_prog) && v(x.e.aprobacion_prog) <= K).length : '', aprobados_fecha: K ? vig.filter((x) => v(x.e.rev_0) && v(x.e.rev_0) <= K).length : '',
      a_tiempo: at.length ? at.filter((x) => x.r.a_tiempo === 'Sí').length / at.length : '', sin_c: sc.length ? sc.filter((x) => x.r.sin_c === 'Sí').length / sc.length : '',
      rfi_abiertas: rf.filter((x) => !v(x.respondida)).length, rfi_vencidas: rf.filter((x) => x.estado === 'Vencida').length,
      rfi_dias: (() => { const d = rf.filter((x) => x.dias !== '' && x.dias !== null && x.dias !== undefined); return d.length ? d.reduce((s, x) => s + x.dias, 0) / d.length : ''; })(),
      rfi_impacto: rf.filter((x) => String(x.control || '').startsWith('Impacto')).length,
    };
    const errEnt = ents.filter((x) => esError(x.r.control)).length;
    const ctl = [
      ['Cabecera completa', (!L.ot || !L.cliente || !L.inicio || !L.termino || !K) ? 'Faltan datos de la cabecera: orden, cliente, inicio, término o corte' : 'Conforme'],
      ['Código de proyecto', L.proy === 'Revise la OT' ? 'La OT no tiene la forma OT-CCC-TT-AA' : 'Conforme'],
      ['Filas de entregables', errEnt ? errEnt + ' filas con control pendiente en Entregables' : 'Conforme'],
      ['Filas de RFI', rf.some((x) => esError(x.control)) ? 'Hay RFI con control pendiente' : 'Conforme'],
      ['Filas de entradas', (L.entradas_err || 0) > 0 ? 'Hay entradas con control pendiente' : 'Conforme'],
      ['HH de la lista contra el META', !tot.G ? 'Aviso: anote las HH del META por fase' : Math.abs(tot.F / tot.G - 1) > 0.05 ? 'Aviso: las HH de la lista difieren del META en más de 5 %; explique o corrija con Oficina Técnica' : 'Conforme'],
      ['Emitidos a tiempo', ind.a_tiempo === '' ? 'Conforme' : ind.a_tiempo < 0.9 ? 'Aviso: menos de 90 % emitidos a tiempo; explíquelo en el reporte semanal' : 'Conforme'],
      ['Aprobados sin Rev. C', ind.sin_c === '' ? 'Conforme' : ind.sin_c < 0.95 ? 'Aviso: menos de 95 % aprobados sin Rev. C; revise la verificación interna' : 'Conforme'],
      ['RFI vencidas', ind.rfi_vencidas ? 'Aviso: ' + ind.rfi_vencidas + ' RFI vencidas; reitérelas y avise a Administración de contratos' : 'Conforme'],
      ['RFI con impacto', ind.rfi_impacto ? 'RFI con impacto sin cambio de ingeniería registrado' : 'Conforme'],
    ];
    const ok = ctl.every((x) => x[1] === 'Conforme' || x[1].startsWith('Aviso'));
    ctl.push(['Resultado', ok ? 'Lista conforme: se informa el corte' : 'Corrija los controles antes de informar el corte']);
    return { fases, tot, ind, ctl, ok };
  }
  // ===== RFI (F-02, hoja RFI) =====
  function rfi(q, K, cx) {
    const C = v(q.fecha), J = v(q.respondida), L = v(q.impacto);
    const r = { exigible: '', estado: '', dias: '', a_tiempo: '', control: '' };
    if (!C) return Object.assign(r, { control: 'Faltan datos: fecha, quién la emite o asunto' });
    r.exigible = workday(C, cx.prfi > 0 ? cx.prfi : 3, cx.fer);
    r.estado = J ? 'Respondida' : !K ? 'Abierta' : K > r.exigible ? 'Vencida' : (networkdays(K, r.exigible, cx.fer) - 1 <= 1 ? 'Por vencer' : 'Abierta');
    if (J) { r.dias = networkdays(C, J, cx.fer) - 1; r.a_tiempo = J <= r.exigible ? 'Sí' : 'No'; }
    r.control = (!C || !v(q.emitida_por) || !v(q.asunto)) ? 'Faltan datos: fecha, quién la emite o asunto' :
      (J && J < C) ? 'Respondida antes de emitida' :
      (K && (C > K || (J && J > K))) ? 'Fecha posterior a la fecha de corte' :
      (J && !L) ? 'Evalúe el impacto de la respuesta' :
      (['Costo', 'Plazo', 'Costo y plazo'].includes(L) && !v(q.cambio) && !v(q.orden_cambio)) ? 'Impacto sin cambio registrado: abra la solicitud de cambio de ingeniería' :
      r.estado === 'Vencida' ? 'Aviso: RFI vencida; reitérela por escrito y avise a Administración de contratos' : '';
    return r;
  }
  // ===== Entrada de diseño (F-02, hoja Entradas) =====
  function entrada(x, K, cx, rfiExiste) {
    const D_ = v(x.recibido), G = v(x.revisado), H = v(x.resultado);
    return (!v(x.documento) || !D_ || !v(x.especialidad)) ? 'Faltan datos: documento, fecha de recepción o especialidad' :
      (G && G < D_) ? 'Revisado antes de recibido' :
      (G && !H) ? 'Falta el resultado de la revisión' :
      (H === 'Con observaciones' && !v(x.rfi)) ? 'Con observaciones: emita el RFI y anote su número' :
      (v(x.rfi) && rfiExiste && !rfiExiste.has(v(x.rfi))) ? 'El RFI no existe' :
      (!G && K && networkdays(D_, K, cx.fer) - 1 > 5) ? 'Aviso: más de cinco días útiles sin revisar' : '';
  }
  // ===== Solicitud de cambio (PR-01-F-01, hoja Registro) =====
  function cambio(s, HOY) {
    const proc = ['Procede', 'Procede con observaciones'].includes(v(s.decision));
    const imp = (v(s.imp_alcance) === 'Sí' || v(s.imp_costo) === 'Sí' || v(s.imp_plazo) === 'Sí') && v(s.origen) !== 'Error u omisión de METASIL';
    const C = v(s.fecha), U = v(s.decidida), X = v(s.aceptacion_cliente), Z = v(s.reemitido), AB = v(s.avisado), O = v(s.afecta);
    const estado = v(s.decision) === 'Rechazada' ? 'Rechazada' : !proc ? 'En evaluación' : (imp && !X) ? 'Esperando al cliente' : !Z ? 'Por reemitir' : (O && O !== 'No' && !AB) ? 'Por avisar a obra o taller' : 'Cerrada';
    const mx = [U, Z, AB].filter(Boolean).sort().pop();
    const da = !C || !HOY ? '' : ['Cerrada', 'Rechazada'].includes(estado) ? (mx ? dias(C, mx) : '') : dias(C, HOY);
    const blank = [s.imp_alcance, s.imp_costo, s.imp_plazo, s.imp_calidad, s.afecta, s.cambia_compras].some((x) => !v(x));
    const control = (!C || !v(s.solicita) || !v(s.origen) || !v(s.especialidad) || !(s.entregables || []).length || !v(s.cambio) || !v(s.justificacion)) ? 'Faltan datos: fecha, quién solicita, origen, especialidad, entregables, cambio o justificación' :
      blank ? 'Complete la evaluación de impacto' :
      (v(s.decision) && v(s.decision) !== 'En evaluación' && !U) ? 'Falta la fecha de la decisión' :
      (U && U < C) ? 'Decidida antes de solicitada' :
      (HOY && [C, U, X, Z, AB].some((x) => x && x > HOY)) ? 'Fecha posterior a la fecha de situación' :
      (Z && !proc) ? 'Reemitido sin decisión que proceda' :
      (proc && imp && !v(s.orden_cambio)) ? 'Con impacto en alcance, costo o plazo: falta la orden de cambio' :
      (Z && imp && (!X || Z < X)) ? 'Reemitido sin aceptación escrita del cliente (decisión 40)' :
      (Z && (!v(s.reemitido_rev) || !v(s.transmittal))) ? 'Falta la revisión o el transmittal de la reemisión' :
      (Z && U && Z < U) ? 'Reemitido antes de decidido' :
      (AB && Z && AB < Z) ? 'Aviso a obra o taller anterior a la reemisión' :
      (v(s.imp_costo) === 'Sí' && !(parseFloat(s.costo_estimado) > 0) && v(s.origen) !== 'Error u omisión de METASIL') ? 'Con impacto en costo: estime el costo adicional' :
      (v(s.imp_plazo) === 'Sí' && !(parseFloat(s.dias_estimados) > 0)) ? 'Con impacto en plazo: estime los días' :
      estado === 'Por avisar a obra o taller' ? 'Aviso: avise a obra o taller el retiro de la revisión anterior' :
      (v(s.origen) === 'Error u omisión de METASIL' && proc) ? 'Aviso: sin costo para el cliente; registre la lección aprendida (MS-PMO-PR-01-F-08)' :
      (estado === 'En evaluación' && da > 5) ? 'Aviso: más de cinco días en evaluación' : '';
    return { estado, dias: da, control };
  }
  // ===== Verificación (F-03) =====
  const CRITERIOS = [
    ['Código del MS-ING-IS-04 y revisión correctos, iguales en el archivo, en el rótulo y en la lista de entregables', 'todos'],
    ['Formato y rótulo vigentes (METASIL o del cliente, según el contrato), con fechas y responsables completos', 'todos'],
    ['Elementos de entrada usados vigentes y revisados (entradas de diseño de la orden)', 'todos'],
    ['Criterios de diseño, normas y especificaciones del cliente cumplidos', 'todos'],
    ['Cálculos verificados: memoria de cálculo o cálculo de respaldo revisado', 'todos'],
    ['Coherencia con las otras especialidades revisada: interfaces, cotas, cargas, conexiones', 'todos'],
    ['Comentarios del cliente de la revisión anterior levantados, cada uno con su respuesta', 'todos'],
    ['Cuadro de revisiones actualizado y cambios marcados', 'todos'],
    ['Redacción, ortografía y unidades del sistema internacional revisadas', 'todos'],
    ['Documentos y planos de referencia citados con su código y revisión', 'todos'],
    ['Estándares de dibujo del MS-ING-PR-03: capas, escalas, textos, acotado y bloques METASIL', 'plano o modelo'],
    ['Notas, leyenda y límites de batería completos y coherentes con el dibujo', 'plano o modelo'],
    ['Líneas de entrada y salida y continuaciones coinciden con los planos relacionados', 'plano o modelo'],
    ['Equipos, instrumentos, válvulas y líneas numerados con el MS-ING-IS-03', 'plano o modelo'],
    ['Plantilla de documento técnico (MS-ING-PR-01-F-04): carátula, encabezado, índice, anexos y pendientes (HOLD) completos; en Rev. 0, sin HOLD abiertos', 'documento'],
    ['Listados de materiales, equipos o cables cuadran con los planos y el modelo', 'documento'],
  ];
  function verificacion(x, HOY) {
    const res = (x.criterios || []).map((c) => v(c.resultado));
    const nres = res.filter(Boolean).length, nc = res.filter((r) => r === 'No cumple').length;
    const resultado = nc > 0 ? 'Devuelto para corregir' : nres < 16 ? 'Incompleta' : 'Liberado para emisión';
    const comunes = res.slice(0, 10), dib = res.slice(10, 14), doc = v(x.clase) === 'Documento';
    const control = (!v(x.entregable) || !v(x.clase) || !v(x.revision) || !v(x.autor) || !v(x.verificador) || !v(x.fecha)) ? 'Faltan datos: entregable, especialidad, clase, revisión, autor, verificador o fecha' :
      v(x.autor).toLowerCase() === v(x.verificador).toLowerCase() ? 'Quien verifica no puede ser quien elaboró' :
      nres < 16 ? 'Responda los 16 criterios (No aplica cuando no corresponde)' :
      comunes.filter((r) => r === 'No aplica').length > 2 ? 'Aviso: más de dos criterios comunes marcados No aplica' :
      (!doc && dib.some((r) => r === 'No aplica')) ? 'En un plano o modelo los criterios 11 a 14 aplican' :
      (doc && dib.filter((r) => r === 'No aplica').length < 4) ? 'En un documento los criterios 11 a 14 no aplican' :
      (resultado === 'Devuelto para corregir' && !v(x.observaciones)) ? 'Devuelto: anote qué se corrige' :
      (HOY && v(x.fecha) > HOY) ? 'Fecha posterior a la fecha de situación' : '';
    return { resultado, no_cumplen: nc, control };
  }
  // ===== Transmittal (PR-04-F-02) =====
  const esRev0oMas = (r) => r === '0' || r === 'AB' || /^\d+$/.test(r);
  function transmittal(t, HOY, cx) {
    const docs = t.documentos || [], Cs = v(t.sentido), Dd = v(t.fecha), H = v(t.proposito);
    const exigible = (Dd && Cs === 'Emitido' && H === 'Para aprobación') ? workday(Dd, cx.prev > 0 ? cx.prev : 10, cx.fer) : '';
    const respondido = (exigible && docs.length && docs.every((d) => v(d.respuesta))) ? docs.map((d) => v(d.respondido)).filter(Boolean).sort().pop() || '' : '';
    const dias_ = (respondido && Dd) ? networkdays(Dd, respondido, cx.fer) - 1 : '';
    const estado = (!Cs && !Dd) ? '' : !exigible ? (Cs === 'Recibido' ? 'Recibido' : 'No requiere respuesta') : respondido ? 'Respondido' : !HOY ? 'Esperando respuesta' : HOY > exigible ? 'Vencido' : (networkdays(HOY, exigible, cx.fer) - 1 <= 2 ? 'Por vencer' : 'Esperando respuesta');
    const items = docs.map((d, i) => {
      const F = v(d.respuesta), G = v(d.respondido), R = v(d.revision);
      const sig = !F ? '' : F[0] === '1' ? 'Emitir en Rev. 0' : F[0] === '2' ? 'Levantar y emitir en Rev. 0' : F[0] === '3' ? 'Corregir y reemitir' : 'Sin acción';
      const ctl = (!v(d.codigo) && !v(d.entregable)) || !R ? 'Faltan datos: documento o revisión' :
        docs.filter((o) => (v(o.entregable) || v(o.codigo)) === (v(d.entregable) || v(d.codigo))).length > 1 ? 'Documento repetido en el transmittal' :
        (F && (Cs !== 'Emitido' || H !== 'Para aprobación')) ? 'Solo los envíos para aprobación llevan respuesta del cliente' :
        (F && !G) ? 'Falta la fecha de la respuesta' :
        (G && Dd && G < Dd) ? 'Respuesta anterior al envío' :
        ((F[0] === '2' || F[0] === '3') && !v(d.comentarios)) ? 'Anote los comentarios del cliente' :
        (H === 'Para aprobación' && esRev0oMas(R)) ? 'Una Rev. 0 o posterior no se envía para aprobación' :
        ((H === 'Para construcción' || H === 'Para fabricación') && !esRev0oMas(R)) ? 'Para construcción o fabricación solo se emite en Rev. 0 o posterior' : '';
      return { siguiente: sig, control: ctl ? 'Documento ' + (i + 1) + ': ' + ctl : '' };
    });
    const control = (!Cs || !Dd || !v(t.a_o_de) || !v(t.destinatario) || !v(t.medio) || !H) ? 'Faltan datos: sentido, fecha, a o de quién, destinatario, medio o propósito' :
      !docs.length ? 'El transmittal no tiene documentos' :
      (HOY && Dd > HOY) ? 'Fecha posterior a la fecha de situación' :
      (Cs === 'Recibido' && !v(t.ref_cliente)) ? 'Recibido: anote el número del cliente o el envío al que responde' :
      (Cs === 'Emitido' && H === 'Respuesta del cliente') ? 'Un envío de METASIL no es respuesta del cliente' :
      (items.find((x) => x.control) || {}).control ||
      (estado === 'Vencido' ? 'Aviso: revisión del cliente vencida; reitérela y avise a Administración de contratos' : '');
    return { exigible, respondido, dias: dias_, estado, items, control };
  }
  return { FER, FASES, ESPEC, v, fmt, workday, networkdays, dias, codigoProyecto, ctxOT, entregable, fase_usual, esError, resumen, rfi, entrada, cambio, CRITERIOS, verificacion, transmittal };
})();

const HOY = () => frappe.datetime.get_today();
async function ctxEnt(d) {
  const c = { corte: HOY() };
  const l = (await frappe.db.get_value('Lista de Entregables', d.ot, 'codigo_proyecto')).message || {};
  c.lista = !!l.codigo_proyecto; c.proy = l.codigo_proyecto || '';
  c.dup = (await frappe.call('frappe.client.get_count', { doctype: 'Entregable de Ingenieria', filters: { ot: d.ot, codigo: d.codigo, name: ['!=', d.name || ''] } })).message > 0;
  if (d.especialidad) { const f = (await frappe.db.get_value('Especialidad ING', d.especialidad, ['fase_usual', 'estado'])).message || {}; c.espFase = { [d.especialidad]: f.fase_usual }; c.espSet = new Set(f.estado === 'Vigente' ? [d.especialidad] : []); }
  if (d.tipo) { const t = (await frappe.db.get_value('Tipo de Archivo ING', d.tipo, ['estado'])).message || {}; c.tipoSet = new Set(t.estado === 'Vigente' ? [d.tipo] : []); }
  if (d.rfi) { const q = (await frappe.db.get_value('Consulta Tecnica', d.rfi, ['name', 'respondida'])).message || {}; c.rfiExiste = new Set(q.name ? [d.rfi] : []); c.rfiAbierta = new Set(q.name && !q.respondida ? [d.rfi] : []); }
  return c;
}
async function horasReales(name) {
  try {
    const r = (await frappe.call({ method: 'frappe.client.get_list', args: { doctype: 'Timesheet Detail', parent: 'Timesheet', filters: { entregable: name }, fields: ['hours'], limit_page_length: 0 } })).message || [];
    return r.reduce((s, x) => s + (parseFloat(x.hours) || 0), 0);
  } catch (e) { return null; }
}
async function faseUsual(frm) {
  if (!frm.doc.especialidad && !frm.doc.tipo) return;
  const c = {};
  if (frm.doc.especialidad) { const f = (await frappe.db.get_value('Especialidad ING', frm.doc.especialidad, 'fase_usual')).message || {}; c.espFase = { [frm.doc.especialidad]: f.fase_usual }; }
  const fu = ING.fase_usual(frm.doc, c);
  if (fu && !frm.doc.fase) frm.set_value('fase', fu);
}
frappe.ui.form.on('Entregable de Ingenieria', {
  codigo(frm) {
    const s = (frm.doc.codigo || '').trim().toUpperCase(); if (s !== frm.doc.codigo) { frm.set_value('codigo', s); return; }
    const seg = s.split('-'), nd = seg.length - 1;
    if (nd === 5 || nd === 7) {
      if (!frm.doc.especialidad) frm.set_value('especialidad', seg[nd === 7 ? 5 : 3]);
      if (!frm.doc.tipo) frm.set_value('tipo', seg[nd === 7 ? 6 : 4]);
    }
  },
  especialidad: faseUsual, tipo: faseUsual,
  async validate(frm) {
    const d = frm.doc;
    const p = (await frappe.db.get_value('Project', d.ot, 'metasil_linea')).message || {};
    if (p.metasil_linea !== 'ING') frappe.throw('Los entregables solo existen en órdenes de la línea ING.');
    const c = await ctxEnt(d);
    if (!c.lista) frappe.throw('Primero cree la lista de entregables de la OT (Ingeniería → Órdenes).');
    if (d.rev_b && d.fase !== 'ING-11' && !d.__islocal) {
      const v = (await frappe.call('frappe.client.get_list', { doctype: 'Verificacion de Entregable', filters: { entregable: d.name, resultado: 'Liberado para emisión' }, fields: ['fecha', 'revision'], order_by: 'fecha desc', limit_page_length: 1 })).message || [];
      if (!v.length) frappe.throw('No se registra la Rev. B sin una verificación liberada con el check list (MS-ING-PR-01-F-03).');
      if (!d.verificado) d.verificado = v[0].fecha;
    } else if (d.rev_b && d.fase !== 'ING-11' && d.__islocal && !d.verificado) {
      frappe.throw('No se registra la Rev. B sin una verificación liberada con el check list (MS-ING-PR-01-F-03).');
    }
    const r = ING.entregable(d, c);
    d.rev_vigente = r.rev; d.estado = r.estado; d.avance = r.avance === null ? 0 : Math.round(r.avance * 1000) / 10; d.control = r.control;
    if (!d.__islocal) { const h = await horasReales(d.name); if (h) d.hh_reales = h; }
    if (ING.esError(r.control)) frappe.throw(r.control);
  },
  refresh(frm) {
    if (frm.is_new()) return;
    const col = { 'Aprobado': 'green', 'Recibido conforme': 'green', 'Atrasado': 'red', 'Detenido por RFI': 'red', 'En revisión del cliente': 'blue', 'Anulado': 'gray' }[frm.doc.estado] || 'orange';
    frm.dashboard.clear_headline();
    frm.dashboard.set_headline_alert('<b>' + (frm.doc.estado || '') + '</b> · Rev. ' + (frm.doc.rev_vigente || '—') + ' · avance ' + (frm.doc.avance || 0) + ' %' + (frm.doc.control ? ' · ' + frappe.utils.escape_html(frm.doc.control) : ''), col);
    frm.add_custom_button('Verificar (check list F-03)', () => frappe.new_doc('Verificacion de Entregable', { entregable: frm.doc.name }), 'Crear');
    frm.add_custom_button('Transmittal', () => frappe.new_doc('Transmittal', { ot: frm.doc.ot }), 'Crear');
    frm.add_custom_button('RFI', () => frappe.new_doc('Consulta Tecnica', { ot: frm.doc.ot, especialidad: frm.doc.especialidad }), 'Crear');
    frm.add_custom_button('Solicitud de cambio', () => frappe.new_doc('Cambio de Ingenieria', { ot: frm.doc.ot, especialidad: frm.doc.especialidad }), 'Crear');
    frm.add_custom_button('Lista de la OT', () => { window.location.href = '/desk/metasil/ingenieria?v=lista&ot=' + encodeURIComponent(frm.doc.ot); });
  },
});

})();
