(function () {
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

// ===== METASIL ERP · Módulo Ingeniería (2026-11-19) =====
// Serie MS-ING (decisión 58): lista de entregables con avance por fase, RFI, entradas de diseño, solicitudes de cambio,
// verificaciones (check list), transmittals, tablas de codificación e indicadores. Las reglas viven en los formularios (Client Scripts)
// y este bloque recalcula todo a la fecha de corte con el mismo motor (ING_LIB), validado contra los ejemplos LJM (prueba P13).
const R = root_element;
const host = R.querySelector('#ig-app');
if (!host) return;
if (!document.getElementById('ig-global')) {
  const s = document.createElement('style'); s.id = 'ig-global';
  s.textContent = 'body.ig-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(s);
  const sync = () => document.body.classList.toggle('ig-wide', /\/ingenieria/i.test(location.pathname));
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('ig-wide');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const pc = (x) => (x === '' || x == null) ? '—' : fmt(x * 100, 1) + ' %';
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0].slice(2) : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const toast = (m, i) => frappe.show_alert({ message: m, indicator: i || 'green' }, 6);
const hoy = () => frappe.datetime.get_today();
const flink = (dt, n, t) => '<a class="lk" href="' + esc(frappe.utils.get_form_link(dt, n)) + '" target="_blank">' + esc(t || n) + '</a>';
const st = (t, c) => t ? '<span class="st ' + c + '">' + esc(t) + '</span>' : '';
const vacio = (t, b) => '<div class="box"><div class="empty">' + t + '</div>' + (b ? '<div class="row" style="justify-content:center">' + b + '</div>' : '') + '</div>';
const ctl = (c) => !c ? '<span class="st ok">Conforme</span>' : '<span class="st ' + (ING.esError(c) ? 'rd' : 'am') + '">' + esc(c) + '</span>';
const puede = (dt) => frappe.model.can_create(dt);
const ESTC = { 'Aprobado': 'ok', 'Recibido conforme': 'ok', 'Respondida': 'ok', 'Respondido': 'ok', 'Cerrada': 'ok', 'Liberado para emisión': 'ok', 'Atrasado': 'rd', 'Detenido por RFI': 'rd', 'Vencida': 'rd', 'Vencido': 'rd', 'Devuelto para corregir': 'rd', 'En revisión del cliente': 'bl', 'Esperando respuesta': 'bl', 'Por vencer': 'am', 'Esperando al cliente': 'am', 'Por avisar a obra o taller': 'am', 'Anulado': 'gy', 'Rechazada': 'gy', 'No requiere respuesta': 'gy', 'Recibido': 'gy' };
const est = (t) => st(t, ESTC[t] || 'am');

const S = { view: 'ots', fAp: 'Enviada', ot: '', corte: hoy(), fEst: '', fFase: '', q: '', loaded: false, err: '', busy: false };
const D = { hijas: [], ots: [], listas: {}, ents: [], rfis: [], entr: [], sci: [], ver: [], verNo: [], trm: [], hh: {}, fer: {}, esp: [], tip: [], tabs: {}, oc: {} };
const otName = (ot) => { const o = D.ots.find((x) => x.name === ot); return o ? o.project_name : ot; };

// ---------- datos ----------
async function feriados(hl) {
  hl = hl || 'Peru 2026-2027';
  if (D.fer[hl]) return D.fer[hl];
  let s = new Set(ING.FER);
  try { const h = await call('frappe.client.get', { doctype: 'Holiday List', name: hl }); s = new Set(h.holidays.filter((x) => !x.weekly_off).map((x) => x.holiday_date)); } catch (e) {}
  D.fer[hl] = s; return s;
}
async function cx(ot) { const l = D.listas[ot] || {}; return { fer: await feriados(l.lista_feriados), prfi: N(l.plazo_rfi), prev: N(l.plazo_revision), proy: l.codigo_proyecto || '' }; }
async function cargar() {
  S.err = '';
  try {
    const [ots, ls, ents, rfis, entr, sci, ver, trm, esp, tip] = await Promise.all([
      list('Project', { filters: { metasil_linea: 'ING' }, fields: ['name', 'project_name', 'customer', 'metasil_tipo_ot', 'metasil_ot_madre', 'status', 'metasil_estado_pmo', 'expected_start_date', 'expected_end_date'], order_by: 'creation desc' }),
      list('Lista de Entregables', { fields: ['name', 'ot', 'codigo_proyecto', 'cliente', 'titulo', 'responsable', 'inicio', 'termino', 'plazo_rfi', 'plazo_revision', 'lista_feriados', 'avance_total', 'ultimo_corte'] }),
      list('Entregable de Ingenieria', { fields: ['name', 'ot', 'codigo', 'titulo', 'especialidad', 'tipo', 'fase', 'responsable', 'hh_meta', 'inicio_prog', 'emision_prog', 'aprobacion_prog', 'rev_a', 'rev_b', 'trm_b', 'rev_c', 'rev_0', 'trm_0', 'campo_fecha', 'verificado', 'rev_posterior', 'rfi', 'anulado', 'hh_reales'], order_by: 'codigo asc' }),
      list('Consulta Tecnica', { fields: ['name', 'origen', 'ot', 'fecha', 'emitida_por', 'especialidad', 'asunto', 'respondida', 'impacto', 'cambio', 'orden_cambio'], order_by: 'fecha desc' }),
      list('Entrada de Diseno', { fields: ['name', 'ot', 'documento', 'codigo_cliente', 'recibido', 'especialidad', 'revisado', 'resultado', 'rfi'], order_by: 'recibido desc' }),
      list('Cambio de Ingenieria', { fields: ['name', 'ot', 'fecha', 'solicita', 'origen', 'especialidad', 'cambio', 'justificacion', 'imp_alcance', 'imp_costo', 'imp_plazo', 'imp_calidad', 'afecta', 'cambia_compras', 'hh_estimadas', 'costo_estimado', 'dias_estimados', 'decision', 'decidida', 'orden_cambio', 'aceptacion_cliente', 'reemitido_rev', 'reemitido', 'transmittal', 'avisado', 'control'], order_by: 'fecha desc' }),
      list('Verificacion de Entregable', { fields: ['name', 'entregable', 'codigo', 'ot', 'especialidad', 'clase', 'revision', 'autor', 'verificador', 'fecha', 'resultado', 'no_cumplen', 'control'], order_by: 'fecha desc' }),
      list('Transmittal', { fields: ['name', 'ot', 'codigo', 'sentido', 'fecha', 'a_o_de', 'destinatario', 'medio', 'proposito', 'respuesta_exigible', 'respondido', 'dias_revision', 'estado', 'control'], order_by: 'fecha desc' }),
      list('Especialidad ING', { fields: ['codigo', 'nombre', 'fase_usual', 'estado'] }),
      list('Tipo de Archivo ING', { fields: ['codigo', 'nombre', 'clase', 'fase_fija', 'estado'] }),
    ]);
    D.ots = ots; D.listas = {}; ls.forEach((l) => { D.listas[l.ot] = Object.assign(l, { _meta: {} }); });
    const hm = await list('HH META Fase ING', { parent: 'Lista de Entregables', fields: ['parent', 'fase', 'hh'] }).catch(() => []);
    hm.forEach((r) => { if (D.listas[r.parent]) D.listas[r.parent]._meta[r.fase] = r.hh; });
    D.ents = ents; D.rfis = rfis; D.entr = entr; D.sci = sci; D.ver = ver; D.trm = trm; D.esp = esp; D.tip = tip;
    D.verNo = await list('Criterio de Verificacion', { parent: 'Verificacion de Entregable', filters: { resultado: 'No cumple' }, fields: ['parent', 'n'] }).catch(() => []);
    D.hh = {};
    const ts = await list('Timesheet Detail', { parent: 'Timesheet', filters: [['entregable', 'is', 'set'], ['docstatus', '<', 2]], fields: ['entregable', 'hours'] }).catch(() => []);
    ts.forEach((t) => { D.hh[t.entregable] = (D.hh[t.entregable] || 0) + N(t.hours); });
    const otsSet = new Set([...ents.map((e) => e.ot), ...rfis.map((e) => e.ot)]);
    for (const ot of otsSet) await cx(ot);
    await cargarHijas().catch(() => { D.hijas = []; });
    S.loaded = true;
  } catch (e) { S.err = 'No se pudo cargar: ' + (e.message || e); S.loaded = true; }
}
async function cargarLista(ot) { // cabecera completa con HH del META
  try { const l = await call('frappe.client.get', { doctype: 'Lista de Entregables', name: ot }); const m = {}; (l.hh_meta || []).forEach((r) => { m[r.fase] = r.hh; }); D.listas[ot] = Object.assign(D.listas[ot] || {}, l, { _meta: m }); } catch (e) {}
}
// ---------- cálculo ----------
function calcOT(ot, K) {
  const l = D.listas[ot] || {};
  const fer = D.fer[l.lista_feriados || 'Peru 2026-2027'] || new Set(ING.FER);
  const cxo = { fer, prfi: N(l.plazo_rfi), prev: N(l.plazo_revision) };
  const rf = D.rfis.filter((q) => q.ot === ot).map((q) => Object.assign({}, q, ING.rfi(q, K, cxo)));
  const espFase = {}; D.esp.forEach((e) => { espFase[e.codigo] = e.fase_usual; });
  const es = D.ents.filter((e) => e.ot === ot);
  const cnt = {}; es.forEach((e) => { cnt[e.codigo] = (cnt[e.codigo] || 0) + 1; });
  const c = { corte: K, proy: l.codigo_proyecto || '', espSet: new Set(D.esp.filter((x) => x.estado === 'Vigente').map((x) => x.codigo)), tipoSet: new Set(D.tip.filter((x) => x.estado === 'Vigente').map((x) => x.codigo)), espFase,
    rfiExiste: new Set(D.rfis.map((q) => q.name)), rfiAbierta: new Set(D.rfis.filter((q) => !q.respondida).map((q) => q.name)) };
  const ents = es.map((e) => ({ e, r: ING.entregable(e, Object.assign({}, c, { dup: cnt[e.codigo] > 1 })), hhr: D.hh[e.name] != null ? D.hh[e.name] : N(e.hh_reales) }));
  const exist = new Set(D.rfis.map((q) => q.name));
  const entrErr = D.entr.filter((x) => x.ot === ot && ING.esError(ING.entrada(x, K, cxo, exist))).length;
  const L = { ot, cliente: l.cliente, inicio: l.inicio, termino: l.termino, hh_meta: l._meta || {}, proy: l.codigo_proyecto || ING.codigoProyecto(otName(ot)), entradas_err: entrErr };
  return { ents, rf, res: ING.resumen(L, ents, K, rf), l };
}
// ---------- vistas ----------
function vOts() {
  const K = hoy();
  const rows = D.ots.map((o) => {
    const l = D.listas[o.name], n = D.ents.filter((e) => e.ot === o.name).length;
    let av = '—', atr = '', rfa = '';
    if (l) { const c = calcOT(o.name, K); av = pc(c.res.tot.I); atr = c.res.ind.atrasados; rfa = c.res.ind.rfi_vencidas; }
    return '<tr><td><b class="mono">' + flink('Project', o.name) + '</b><small>' + esc(o.project_name || '') + '</small></td><td>' + esc(o.metasil_tipo_ot || '—') + (o.metasil_ot_madre ? '<small>Madre ' + esc(otName(o.metasil_ot_madre)) + '</small>' : '') + '</td><td>' + esc(o.customer || (l && l.cliente) || '—') + '</td><td class="mono">' + esc(l ? l.codigo_proyecto : ING.codigoProyecto(o.project_name)) + '</td><td class="n">' + n + '</td><td class="n">' + av + '</td><td class="n">' + (atr ? st(atr, 'rd') : (l ? '0' : '—')) + '</td><td class="n">' + (rfa ? st(rfa, 'rd') : (l ? '0' : '—')) + '</td><td>' +
      (l ? '<button class="btn pri" data-open="' + esc(o.name) + '">Abrir lista</button>' : (puede('Lista de Entregables') ? '<button class="btn" data-newlista="' + esc(o.name) + '">Crear lista de entregables</button>' : st('Sin lista', 'gy'))) + '</td></tr>';
  }).join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Órdenes de ingeniería</h1><span class="sub">OT de la línea ING, madre (estudio directo) o hija (diseño para Proyectos o Fabricación). Cada una lleva una lista de entregables (MS-ING-PR-01-F-02).</span></div></div>' +
    (D.ots.length ? '<div class="tw"><table><thead><tr><th>OT</th><th>Tipo</th><th>Cliente</th><th>Código de proyecto</th><th class="n">Entregables</th><th class="n">Avance hoy</th><th class="n">Atrasados</th><th class="n">RFI vencidas</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('Todavía no hay OT de la línea ING. Nacen al registrar como ganada una propuesta (madre ING o hija ING).'));
}
function vLista() {
  const ot = S.ot, l = D.listas[ot];
  if (!ot || !l) return vacio('Elija una orden en «Órdenes de ingeniería».', '<button class="btn" data-v="ots">Ver órdenes</button>');
  const K = S.corte || hoy();
  const c = calcOT(ot, K), R_ = c.res, I = R_.ind;
  const fases = R_.fases.map((f) => '<tr><td class="mono">' + f.fase + '</td><td>' + esc(FASEN[f.fase] || '') + '</td><td class="n">' + f.E + '</td><td class="n">' + fmt(f.F, 0) + '</td><td class="n">' + (f.G ? fmt(f.G, 0) : '—') + '</td><td class="n">' + (f.H === '' ? '—' : fmt(f.H, 0)) + '</td><td class="n"><b>' + pc(f.I) + '</b></td><td class="n">' + (f.J === '' ? '—' : fmt(f.J, 1)) + '</td><td class="n">' + fmt(f.K, 0) + '</td><td class="n">' + (f.L === '' ? '—' : fmt(f.L, 2)) + '</td></tr>').join('');
  const T = R_.tot;
  const tot = '<tr class="tot"><td colspan="2"><b>TOTAL</b></td><td class="n">' + T.E + '</td><td class="n">' + fmt(T.F, 0) + '</td><td class="n">' + fmt(T.G, 0) + '</td><td class="n">' + (T.H === '' ? '—' : fmt(T.H, 0)) + '</td><td class="n"><b>' + pc(T.I) + '</b></td><td class="n">' + fmt(T.J, 1) + '</td><td class="n">' + fmt(T.K, 0) + '</td><td class="n">' + (T.L === '' ? '—' : fmt(T.L, 2)) + '</td></tr>';
  const ESTS = ['Atrasado', 'Detenido por RFI', 'En revisión del cliente', 'En revisión interna', 'En elaboración', 'Por iniciar', 'Campo concluido', 'Aprobado', 'Recibido conforme', 'Anulado'];
  const chips = [['', 'Todos'], ['__ctl', 'Con control pendiente']].concat(ESTS.map((s) => [s, s])).map(([k, t]) => { const n = k === '' ? c.ents.length : k === '__ctl' ? c.ents.filter((x) => ING.esError(x.r.control)).length : c.ents.filter((x) => x.r.estado === k).length; return (n || k === '' || k === S.fEst) ? '<button class="chip" data-fest="' + esc(k) + '" aria-pressed="' + (S.fEst === k) + '">' + t + ' <i>' + n + '</i></button>' : ''; }).join('');
  const q = S.q.toLowerCase();
  const fl = c.ents.filter((x) => (!S.fEst || (S.fEst === '__ctl' ? ING.esError(x.r.control) : x.r.estado === S.fEst)) && (!S.fFase || x.e.fase === S.fFase) && (!q || [x.e.codigo, x.e.titulo, x.e.especialidad, x.e.responsable].join(' ').toLowerCase().includes(q)));
  const rows = fl.slice(0, 400).map((x) => { const e = x.e, r = x.r; return '<tr><td><b class="mono">' + flink('Entregable de Ingenieria', e.name, e.codigo) + '</b><small>' + esc(e.titulo) + '</small></td><td>' + esc(e.especialidad) + ' · ' + esc(e.tipo) + '</td><td class="mono">' + esc(e.fase) + '</td><td class="n">' + fmt(e.hh_meta, 0) + '</td><td>' + fdate(e.emision_prog) + '</td><td class="mono">' + esc(r.rev || '—') + '</td><td>' + est(r.estado) + '</td><td class="n">' + (r.avance == null ? '—' : fmt(r.avance * 100, 0) + ' %') + '</td><td class="n">' + fmt(x.hhr, 0) + '</td><td>' + ctl(r.control) + '</td></tr>'; }).join('');
  const kp = (t, v, s, hi) => '<div class="kpi' + (hi ? ' hi' : '') + '"><span>' + t + '</span><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
  const ctls = R_.ctl.map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + (v === 'Conforme' || v.startsWith('Lista conforme') ? st(v, 'ok') : v.startsWith('Aviso') ? st(v, 'am') : st(v, 'rd')) + '</td></tr>').join('');
  const fopts = '<option value="">Todas las fases</option>' + ING.FASES.map((f) => '<option value="' + f + '"' + (S.fFase === f ? ' selected' : '') + '>' + f + ' ' + esc(FASEN[f]) + '</option>').join('');
  return '<div class="head"><div class="t"><span class="crumb"><a class="lk" data-v="ots">Órdenes de ingeniería</a> › ' + esc(otName(ot)) + '</span><h1>Lista de entregables</h1><span class="sub">' + esc(l.cliente || '') + ' · código de proyecto <b class="mono">' + esc(l.codigo_proyecto || '') + '</b> · ' + esc(l.titulo || '') + '</span></div>' +
    '<div class="row"><label>Fecha de corte <input type="date" class="inp" id="igcorte" value="' + esc(K) + '"></label>' + (puede('Entregable de Ingenieria') ? '<button class="btn pri" data-newent="' + esc(ot) + '">Nuevo entregable</button>' : '') + '<a class="btn" href="' + esc(frappe.utils.get_form_link('Lista de Entregables', ot)) + '" target="_blank">Cabecera y HH del META</a>' + (frappe.model.can_write('Corte de Control OT') ? '<button class="btn" data-corte="' + esc(ot) + '">Pasar avance al corte de control</button>' : '') + '</div></div>' +
    '<div class="kpis">' + kp('Avance de la ingeniería', pc(T.I), 'cada fase pesa sus HH del META', 1) + kp('Entregables vigentes', I.vigentes, I.aprobados + ' aprobados · ' + I.en_cliente + ' en el cliente') + kp('Atrasados', I.atrasados, I.detenidos + ' detenidos por RFI') + kp('Emitidos a tiempo', pc(I.a_tiempo), 'meta ≥ 90 %') + kp('Aprobados sin Rev. C', pc(I.sin_c), 'meta ≥ 95 %') + kp('Índice HG ÷ HR', T.L === '' ? '—' : fmt(T.L, 2), fmt(T.K, 0) + ' HH reales · meta ≥ 0,90') + kp('RFI', I.rfi_abiertas + ' abiertas', I.rfi_vencidas + ' vencidas') + '</div>' +
    '<h2>Avance por fase al ' + fdate(K) + '</h2><div class="tw"><table><thead><tr><th>Fase</th><th>Nombre</th><th class="n">Entregables</th><th class="n">HH de la lista</th><th class="n">HH del META</th><th class="n">Diferencia</th><th class="n">Avance</th><th class="n">HH ganadas</th><th class="n">HH reales</th><th class="n">Índice HG ÷ HR</th></tr></thead><tbody>' + fases + tot + '</tbody></table></div>' +
    '<div class="sub">ING-01 por tiempo · ING-02 a ING-09 por entregables (A 30 · B 60 · C 80 · 0 100, pesados por HH) · ING-10 campo 70 %, emitido 100 % · ING-11 recibido conforme · ING-12 verificados ÷ previstos (MS-PMO-PR-02-A-02).</div>' +
    '<h2>Controles</h2><div class="tw"><table><tbody>' + ctls + '</tbody></table></div>' +
    '<h2>Entregables</h2><div class="toolbar"><div class="chips">' + chips + '</div></div><div class="toolbar"><select class="inp" id="igfase">' + fopts + '</select><input class="inp" id="igq" placeholder="Buscar código, título, especialidad, responsable" value="' + esc(S.q) + '"></div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>Código · título</th><th>Esp. · tipo</th><th>Fase</th><th class="n">HH META</th><th>Emisión prog.</th><th>Rev.</th><th>Estado</th><th class="n">Avance</th><th class="n">HH reales</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (fl.length > 400 ? '<div class="sub">Se muestran 400 de ' + fl.length + '; filtre para ver el resto.</div>' : '')
      : vacio(c.ents.length ? 'Ningún entregable con este filtro.' : 'La lista no tiene entregables. Cárguelos con las HH del Presupuesto META de Oficina Técnica.', puede('Entregable de Ingenieria') ? '<button class="btn pri" data-newent="' + esc(ot) + '">Registrar el primer entregable</button>' : ''));
}
const FASEN = { 'ING-01': 'Gestión de la ingeniería', 'ING-02': 'Procesos', 'ING-03': 'Civil y estructural', 'ING-04': 'Arquitectura', 'ING-05': 'Mecánica', 'ING-06': 'Piping', 'ING-07': 'Eléctrica', 'ING-08': 'Instrumentación y control', 'ING-09': 'Costos y planificación', 'ING-10': 'Levantamiento de campo', 'ING-11': 'Estudios de terceros', 'ING-12': 'Revisión y QA/QC' };
function otSel() { return '<select class="inp" id="igot"><option value="">Todas las órdenes</option>' + D.ots.map((o) => '<option value="' + esc(o.name) + '"' + (S.ot === o.name ? ' selected' : '') + '>' + esc(o.project_name) + '</option>').join('') + '</select>'; }
const nuevoBtn = (dt, t) => puede(dt) ? '<button class="btn pri" data-new="' + esc(dt) + '">' + t + '</button>' : '';
const enOT = (x) => !S.ot || x.ot === S.ot;
function chipsDe(arr, key) { const vals = [...new Set(arr.map((x) => x[key]).filter(Boolean))]; return '<button class="chip" data-fest="" aria-pressed="' + (!S.fEst) + '">Todos <i>' + arr.length + '</i></button>' + vals.map((s) => '<button class="chip" data-fest="' + esc(s) + '" aria-pressed="' + (S.fEst === s) + '">' + esc(s) + ' <i>' + arr.filter((x) => x[key] === s).length + '</i></button>').join(''); }
function vRfi() {
  const K = hoy();
  const all = D.rfis.filter(enOT).map((q) => { const l = D.listas[q.ot] || {}; const r = ING.rfi(q, K, { fer: D.fer[l.lista_feriados || 'Peru 2026-2027'] || new Set(ING.FER), prfi: N(l.plazo_rfi) }); return Object.assign({}, q, r); });
  const fl = all.filter((x) => !S.fEst || x.estado === S.fEst);
  const rows = fl.map((q) => '<tr><td><b class="mono">' + flink('Consulta Tecnica', q.name) + '</b><small>' + esc(q.origen) + '</small></td><td>' + esc(otName(q.ot)) + '</td><td>' + fdate(q.fecha) + '<small>' + esc(q.emitida_por) + '</small></td><td>' + esc(q.especialidad || '—') + '</td><td>' + esc(String(q.asunto || '').slice(0, 140)) + '</td><td>' + fdate(q.exigible) + '</td><td>' + fdate(q.respondida) + (q.dias !== '' ? '<small>' + q.dias + ' días útiles</small>' : '') + '</td><td>' + esc(q.impacto || '—') + '</td><td>' + est(q.estado) + '</td><td>' + ctl(q.control) + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>RFI · consultas técnicas</h1><span class="sub">Consultas al cliente durante el diseño (origen Ingeniería) y en obra (origen Obra, para Proyectos). Respuesta exigible = fecha + plazo del contrato en días útiles (en blanco, 3), con los feriados del Perú.</span></div><div class="row">' + otSel() + nuevoBtn('Consulta Tecnica', 'Nueva RFI') + '</div></div>' +
    '<div class="chips">' + chipsDe(all, 'estado') + '</div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>RFI</th><th>OT</th><th>Fecha · emite</th><th>Esp.</th><th>Asunto</th><th>Exigible</th><th>Respondida</th><th>Impacto</th><th>Estado</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay RFI en este filtro.'));
}
function vEntr() {
  const K = hoy(), ex = new Set(D.rfis.map((q) => q.name));
  const all = D.entr.filter(enOT).map((x) => { const l = D.listas[x.ot] || {}; return Object.assign({}, x, { control: ING.entrada(x, K, { fer: D.fer[l.lista_feriados || 'Peru 2026-2027'] || new Set(ING.FER) }, ex), est: x.revisado ? (x.resultado || 'Revisado') : 'Sin revisar' }); });
  const fl = all.filter((x) => !S.fEst || x.est === S.fEst);
  const rows = fl.map((x) => '<tr><td><b class="mono">' + flink('Entrada de Diseno', x.name) + '</b></td><td>' + esc(otName(x.ot)) + '</td><td>' + esc(x.documento) + '<small>' + esc(x.codigo_cliente || '') + '</small></td><td>' + esc(x.especialidad) + '</td><td>' + fdate(x.recibido) + '</td><td>' + fdate(x.revisado) + '</td><td>' + st(x.est, x.est === 'Conforme' ? 'ok' : x.est === 'Sin revisar' ? 'am' : x.est === 'Con observaciones' ? 'rd' : 'gy') + '</td><td>' + (x.rfi ? flink('Consulta Tecnica', x.rfi) : '—') + '</td><td>' + ctl(x.control) + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Elementos de entrada del diseño</h1><span class="sub">Todo lo que entrega el cliente se registra al recibirlo y lo revisa el líder de su especialidad antes de usarlo (MS-ING-PR-01, 6.2; ISO 9001, 8.3.3). Con observaciones se convierte en RFI.</span></div><div class="row">' + otSel() + nuevoBtn('Entrada de Diseno', 'Registrar entrada') + '</div></div>' +
    '<div class="chips">' + chipsDe(all, 'est') + '</div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>N°</th><th>OT</th><th>Documento</th><th>Esp.</th><th>Recibido</th><th>Revisado</th><th>Resultado</th><th>RFI</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay entradas registradas en este filtro.'));
}
function vSci() {
  const K = hoy();
  const all = D.sci.filter(enOT).map((s) => Object.assign({}, s, ING.cambio(Object.assign({}, s, { entregables: [1] }), K), { control: s.control }));
  const fl = all.filter((x) => !S.fEst || x.estado === S.fEst);
  const si = (x) => x === 'Sí' ? '●' : '·';
  const rows = fl.map((s) => '<tr><td><b class="mono">' + flink('Cambio de Ingenieria', s.name) + '</b></td><td>' + esc(otName(s.ot)) + '</td><td>' + fdate(s.fecha) + '<small>' + esc(s.solicita) + '</small></td><td>' + esc(s.origen) + '</td><td>' + esc(String(s.cambio || '').slice(0, 120)) + '</td><td class="mono" title="Alcance · Costo · Plazo">' + si(s.imp_alcance) + ' ' + si(s.imp_costo) + ' ' + si(s.imp_plazo) + '</td><td>' + esc(s.decision || '—') + '</td><td>' + (s.orden_cambio ? flink('Orden de Cambio OT', s.orden_cambio) : '—') + '</td><td>' + est(s.estado) + (s.dias !== '' ? '<small>' + s.dias + ' días</small>' : '') + '</td><td>' + ctl(s.control) + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Solicitudes de cambio de ingeniería</h1><span class="sub">MS-ING-PR-01-F-01. Con impacto en alcance, costo o plazo (y origen distinto de un error de METASIL) no se reemite sin orden de cambio de la PMO y aceptación escrita del cliente (decisión 40).</span></div><div class="row">' + otSel() + nuevoBtn('Cambio de Ingenieria', 'Nueva solicitud') + '</div></div>' +
    '<div class="kpis"><div class="kpi"><span>Solicitudes</span><b>' + all.length + '</b></div><div class="kpi"><span>En evaluación</span><b>' + all.filter((x) => x.estado === 'En evaluación').length + '</b></div><div class="kpi"><span>Esperando al cliente</span><b>' + all.filter((x) => x.estado === 'Esperando al cliente').length + '</b></div><div class="kpi"><span>Por error u omisión de METASIL</span><b>' + all.filter((x) => x.origen === 'Error u omisión de METASIL').length + '</b></div><div class="kpi"><span>HH estimadas de las que proceden</span><b>' + fmt(all.filter((x) => String(x.decision || '').startsWith('Procede')).reduce((t, x) => t + N(x.hh_estimadas), 0), 0) + '</b></div></div>' +
    '<div class="chips">' + chipsDe(all, 'estado') + '</div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>N°</th><th>OT</th><th>Fecha · solicita</th><th>Origen</th><th>Cambio</th><th>A · C · P</th><th>Decisión</th><th>Orden de cambio</th><th>Estado</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay solicitudes de cambio en este filtro.'));
}
function vVer() {
  const all = D.ver.filter(enOT);
  const fl = all.filter((x) => !S.fEst || x.resultado === S.fEst);
  const vistos = {}; let prim = 0, grupos = 0;
  [...all].reverse().forEach((v) => { const k = v.entregable + '|' + v.revision; if (!vistos[k]) { vistos[k] = 0; grupos++; } vistos[k]++; });
  Object.keys(vistos).forEach((k) => { if (vistos[k] === 1 && all.find((v) => v.entregable + '|' + v.revision === k && v.resultado === 'Liberado para emisión')) prim++; });
  const ids = new Set(all.map((v) => v.name)); const veces = {}; D.verNo.filter((c) => ids.has(c.parent)).forEach((c) => { veces[c.n] = (veces[c.n] || 0) + 1; });
  const crit = ING.CRITERIOS.map((c, i) => veces[i + 1] ? '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(c[0]) + '</td><td class="n">' + veces[i + 1] + '</td></tr>' : '').join('');
  const rows = fl.map((v) => '<tr><td><b class="mono">' + flink('Verificacion de Entregable', v.name) + '</b></td><td class="mono">' + (v.entregable ? flink('Entregable de Ingenieria', v.entregable, v.codigo) : '—') + '</td><td>' + esc(v.especialidad || '') + ' · ' + esc(v.clase || '') + '</td><td class="mono">' + esc(v.revision) + '</td><td>' + esc(v.autor) + '</td><td>' + esc(v.verificador) + '</td><td>' + fdate(v.fecha) + '</td><td>' + est(v.resultado) + (v.no_cumplen ? '<small>' + v.no_cumplen + ' no cumplen</small>' : '') + '</td><td>' + ctl(v.control) + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Verificaciones con check list</h1><span class="sub">MS-ING-PR-01-F-03: 16 criterios antes de cada emisión; quien verifica no es quien elaboró. Sin verificación liberada no se registra la Rev. B ni se emite al cliente (ISO 9001, 8.3.4).</span></div><div class="row">' + otSel() + '</div></div>' +
    '<div class="kpis"><div class="kpi"><span>Verificaciones</span><b>' + all.length + '</b></div><div class="kpi"><span>Liberadas para emisión</span><b>' + all.filter((x) => x.resultado === 'Liberado para emisión').length + '</b></div><div class="kpi"><span>Devueltas para corregir</span><b>' + all.filter((x) => x.resultado === 'Devuelto para corregir').length + '</b></div><div class="kpi hi"><span>Liberadas a la primera</span><b>' + (grupos ? pc(prim / grupos) : '—') + '</b></div></div>' +
    (crit ? '<h2>Veces que no cumple cada criterio</h2><div class="tw"><table><tbody>' + crit + '</tbody></table></div>' : '') +
    '<div class="chips">' + chipsDe(all, 'resultado') + '</div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>N°</th><th>Entregable</th><th>Esp. · clase</th><th>Rev.</th><th>Autor</th><th>Verificador</th><th>Fecha</th><th>Resultado</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay verificaciones en este filtro. Se crean desde cada entregable con «Crear › Verificar».'));
}
function vTrm() {
  const K = hoy();
  const all = D.trm.filter(enOT).map((t) => { let e = t.estado; if (t.respuesta_exigible && !t.respondido) { const l = D.listas[t.ot] || {}; const fer = D.fer[l.lista_feriados || 'Peru 2026-2027'] || new Set(ING.FER); e = K > t.respuesta_exigible ? 'Vencido' : (ING.networkdays(K, t.respuesta_exigible, fer) - 1 <= 2 ? 'Por vencer' : 'Esperando respuesta'); } return Object.assign({}, t, { estado: e }); });
  const fl = all.filter((x) => !S.fEst || x.estado === S.fEst);
  const rows = fl.map((t) => '<tr><td><b class="mono">' + flink('Transmittal', t.name, t.codigo || t.name) + '</b></td><td>' + esc(otName(t.ot)) + '</td><td>' + esc(t.sentido) + '<small>' + esc(t.a_o_de || '') + ' · ' + esc(t.destinatario || '') + '</small></td><td>' + fdate(t.fecha) + '</td><td>' + esc(t.proposito) + '<small>' + esc(t.medio || '') + '</small></td><td>' + fdate(t.respuesta_exigible) + '</td><td>' + fdate(t.respondido) + (t.dias_revision != null && t.respondido ? '<small>' + t.dias_revision + ' días útiles</small>' : '') + '</td><td>' + est(t.estado) + '</td><td>' + ctl(t.estado === 'Vencido' ? 'Aviso: revisión del cliente vencida; reitérela y avise a Administración de contratos' : t.control) + '</td></tr>').join('');
  const resp = all.filter((t) => t.respondido && t.dias_revision != null);
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Transmittals</h1><span class="sub">MS-ING-PR-04-F-02. Todo envío y recepción de documentos. Para aprobación: respuesta exigible = fecha + plazo de revisión del contrato en días útiles (en blanco, 10). Al guardar un envío, la fecha de la Rev. B, C o 0 pasa a cada entregable.</span></div><div class="row">' + otSel() + nuevoBtn('Transmittal', 'Nuevo transmittal') + '</div></div>' +
    '<div class="kpis"><div class="kpi"><span>Transmittals</span><b>' + all.length + '</b></div><div class="kpi"><span>Esperando respuesta</span><b>' + all.filter((x) => x.estado === 'Esperando respuesta' || x.estado === 'Por vencer').length + '</b></div><div class="kpi hi"><span>Vencidos</span><b>' + all.filter((x) => x.estado === 'Vencido').length + '</b></div><div class="kpi"><span>Días útiles de revisión del cliente</span><b>' + (resp.length ? fmt(resp.reduce((s, t) => s + N(t.dias_revision), 0) / resp.length, 1) : '—') + '</b><small>promedio</small></div></div>' +
    '<div class="chips">' + chipsDe(all, 'estado') + '</div>' +
    (fl.length ? '<div class="tw"><table><thead><tr><th>Código</th><th>OT</th><th>Sentido · a o de</th><th>Fecha</th><th>Propósito</th><th>Exigible</th><th>Respondido</th><th>Estado</th><th>Control</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('No hay transmittals en este filtro.'));
}
const TABS = [['Sistema WBS', 'A.1 Sistemas o áreas de trabajo (WBS)'], ['Componente de Sistema', 'A.2 Componentes del sistema'], ['Especialidad ING', 'A.3 Especialidades y su fase usual'], ['Tipo de Archivo ING', 'A.4 Tipos de archivo'], ['Tipo de Valvula', 'Tipos de válvula (MS-ING-IS-03)'], ['Material de Tuberia', 'Materiales de tubería (MS-ING-IS-03)'], ['Letra de Instrumento', 'Letras de instrumento: variable y función (MS-ING-IS-03)']];
function vTab() {
  const rows = TABS.map(([dt, t]) => '<tr><td><a class="lk" data-lst="' + esc(dt) + '">' + esc(t) + '</a></td><td class="n">' + (D.tabs[dt] == null ? '…' : D.tabs[dt]) + '</td><td>' + (frappe.model.can_write(dt) ? st('Puede editar', 'ok') : st('Solo consulta', 'gy')) + '</td></tr>').join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Tablas de codificación</h1><span class="sub">MS-ING-IS-04-A-01, Rev. 02. Validan la especialidad y el tipo de cada código de entregable y la fase usual. Las mantiene la Coordinación BIM (rol «Coordinacion BIM»); mientras no tenga usuarios, la Gerencia de Ingeniería. Un código no se borra: se cierra.</span></div></div>' +
    '<div class="tw"><table><thead><tr><th>Tabla</th><th class="n">Códigos</th><th>Su permiso</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div class="msg b">Código de entregable: <b class="mono">16100726-MS-145-PI-ET-001</b> (documento, 5 guiones: proyecto · MS · WBS · especialidad · tipo · correlativo) o con 7 guiones para planos (con componente y número). El código de proyecto son los 8 dígitos de la OT madre: OT-161-07-26 → 16100726.</div>';
}
function vInd() {
  const K = hoy();
  const rows = D.ots.filter((o) => D.listas[o.name]).map((o) => { const c = calcOT(o.name, K), I = c.res.ind, T = c.res.tot;
    const trv = D.trm.filter((t) => t.ot === o.name && t.respuesta_exigible && !t.respondido && K > t.respuesta_exigible).length;
    const g = (x, m) => x === '' ? '—' : (x < m ? st(pc(x), 'am') : st(pc(x), 'ok'));
    return '<tr><td><b>' + esc(o.project_name) + '</b><small>' + esc(o.customer || '') + '</small></td><td class="n"><b>' + pc(T.I) + '</b></td><td class="n">' + I.vigentes + '</td><td class="n">' + g(I.a_tiempo, 0.9) + '</td><td class="n">' + g(I.sin_c, 0.95) + '</td><td class="n">' + (T.L === '' ? '—' : (T.L < 0.9 ? st(fmt(T.L, 2), 'am') : st(fmt(T.L, 2), 'ok'))) + '</td><td class="n">' + (I.atrasados ? st(I.atrasados, 'rd') : 0) + '</td><td class="n">' + (I.rfi_vencidas ? st(I.rfi_vencidas, 'rd') : 0) + '</td><td class="n">' + (trv ? st(trv, 'rd') : 0) + '</td><td>' + (c.res.ok ? st('Conforme', 'ok') : st('Con controles', 'rd')) + '</td></tr>'; }).join('');
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Indicadores de la Jefatura de Ingeniería</h1><span class="sub">Al día de hoy, por orden. Metas: emitidos a tiempo ≥ 90 %, aprobados sin Rev. C ≥ 95 %, índice HH ganadas ÷ HH reales ≥ 0,90. El valor ganado, el CPI y el SPI los calcula el libro de control de la PMO con el avance por fase.</span></div></div>' +
    (rows ? '<div class="tw"><table><thead><tr><th>Orden</th><th class="n">Avance</th><th class="n">Entregables</th><th class="n">A tiempo</th><th class="n">Sin Rev. C</th><th class="n">Índice HG ÷ HR</th><th class="n">Atrasados</th><th class="n">RFI vencidas</th><th class="n">Transmittals vencidos</th><th>Controles</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : vacio('Todavía no hay listas de entregables.'));
}
const BT = String.fromCharCode(96); const CH = (t, f) => BT + 'tab' + t + BT + '.' + f;
const esGerIng = () => frappe.user.has_role('System Manager') || frappe.user.has_role('Gerencia Ingenieria');
function confirmar(msg) { return new Promise((res) => frappe.confirm(msg, () => res(true), () => res(false))); }
function pedir(label, title, btn) { return new Promise((res) => { let done = false; const d = new frappe.ui.Dialog({ title: title, fields: [{ fieldname: 'c', fieldtype: 'Small Text', label: label, reqd: 1 }], primary_action_label: btn, primary_action: (x) => { done = true; res((x && x.c) || null); d.hide(); } }); d.onhide = () => { if (!done) res(null); }; d.show(); }); }
const apSt = (a) => a === 'Aprobada' ? st('Aprobada', 'ok') : a === 'Enviada' ? st('Por aprobar', 'am') : a === 'Observada' ? st('Observada', 'rd') : st('Sin enviar', 'gy');
const nom = (u) => (u ? String(u).split('@')[0] : '—');
// ---------- aprobación F-05 de hijas ING (misma lógica que Oficina Técnica y Fabricación; la Gerencia no edita: aprueba u observa) ----------
async function cargarHijas() {
  const rows = await list('Propuesta', { filters: [['Propuesta Cotizacion', 'linea', '=', 'ING'], ['Propuesta Cotizacion', 'cotizacion', '!=', 'MADRE']],
    fields: ['name', 'cliente', 'cliente_nombre', 'asunto', 'revision', 'moneda', 'estado_comercial', 'modified',
      CH('Propuesta Cotizacion', 'cotizacion') + ' as cz', CH('Propuesta Cotizacion', 'codigo_hija') + ' as codigo_hija', CH('Propuesta Cotizacion', 'alcance') + ' as alcance',
      CH('Propuesta Cotizacion', 'costo') + ' as costo', CH('Propuesta Cotizacion', 'precio_interno') + ' as precio_interno', CH('Propuesta Cotizacion', 'utilidad_aplicada') + ' as utilidad',
      CH('Propuesta Cotizacion', 'en_rango') + ' as en_rango', CH('Propuesta Cotizacion', 'estado') + ' as estado', CH('Propuesta Cotizacion', 'fase_madre') + ' as fase_madre',
      CH('Propuesta Cotizacion', 'jornada') + ' as jornada', CH('Propuesta Cotizacion', 'regimen') + ' as regimen',
      CH('Propuesta Cotizacion', 'aprob_linea') + ' as ap', CH('Propuesta Cotizacion', 'aprob_linea_por') + ' as ap_por', CH('Propuesta Cotizacion', 'aprob_linea_fecha') + ' as ap_fecha',
      CH('Propuesta Cotizacion', 'aprob_linea_coment') + ' as ap_com', CH('Propuesta Cotizacion', 'aprob_linea_costo') + ' as ap_costo', CH('Propuesta Cotizacion', 'ot_hija') + ' as ot_hija'],
    order_by: 'modified desc' });
  D.hijas = rows.filter((r) => r.cz);
}
function estadoHija(doc, c) {
  if (N(c.costo) === 0) return '';
  if (!c.linea) return 'SIN LÍNEA';
  const fm = (doc.fases || []).some((f) => f.codigo === c.fase_madre && (!f.ambito || f.ambito === 'MADRE'));
  if (!c.fase_madre || !fm) return 'SIN FASE EN LA MADRE';
  if (!c.f05_firma || !c.f05_fecha || (c.aprob_linea && (c.aprob_linea !== 'Aprobada' || Math.abs(N(c.aprob_linea_costo) - N(c.costo)) > 0.01))) return 'PENDIENTE';
  return 'CONFORME';
}
async function decidir(prop, cz, dec) {
  if (!esGerIng()) { frappe.msgprint('Solo la Gerencia de Ingeniería puede aprobar u observar una hija de ingeniería.'); return; }
  const doc = await call('frappe.client.get', { doctype: 'Propuesta', name: prop });
  const c = (doc.cotizaciones || []).find((x) => x.cotizacion === cz);
  if (!c) return;
  if (c.aprob_linea !== 'Enviada') { frappe.msgprint('La hija ' + esc(cz) + ' ya no está enviada a aprobación (estado: ' + esc(c.aprob_linea || 'sin enviar') + '). Actualice la bandeja.'); return; }
  let com = '';
  if (dec === 'Observada') {
    com = await pedir('Qué debe corregir Oficina Técnica', 'Observar hija ' + cz + ' de ' + prop, 'Observar');
    if (!com) return;
  } else if (!(await confirmar('¿Aprobar la hija <b>' + esc(cz) + '</b> de ' + esc(prop) + ' con costo ' + esc(doc.moneda) + ' ' + fmt(c.costo) + ' y precio interno ' + fmt(c.precio_interno) + '?<br><small>Equivale a la firma del F-05 por la Gerencia de Ingeniería.</small>'))) return;
  const ok = dec === 'Aprobada';
  Object.assign(c, { aprob_linea: dec, aprob_linea_por: frappe.session.user, aprob_linea_fecha: frappe.datetime.now_datetime(), aprob_linea_coment: com || '',
    aprob_linea_costo: ok ? Math.round(N(c.costo) * 100) / 100 : 0,
    f05_firma: ok ? 'Aprobado en el ERP · Gerencia de Ingeniería · ' + frappe.session.user : '', f05_fecha: ok ? hoy() : null });
  (doc.cotizaciones || []).forEach((x) => { if (x.cotizacion !== 'MADRE') x.estado = estadoHija(doc, x); });
  const pend = (doc.cotizaciones || []).filter((x) => x.cotizacion !== 'MADRE' && x.estado === 'PENDIENTE').length;
  (doc.controles || []).forEach((r) => { if (/^Hijas sin conformidad/.test(r.control || '')) { r.valor = String(pend); r.estado = pend === 0 ? 'OK' : 'ERROR'; } });
  if ((doc.controles || []).length) { doc.errores = doc.controles.filter((r) => r.estado === 'ERROR').length; doc.por_revisar = doc.controles.filter((r) => r.estado === 'REVISAR').length; }
  try { await call('frappe.client.save', { doc: doc }); }
  catch (e) { frappe.msgprint('No se pudo guardar: ' + esc((e && e.message) || e) + '<br>Si Oficina Técnica está editando la propuesta, espere a que guarde y vuelva a intentarlo.'); return; }
  try { await call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Propuesta', reference_name: prop, content: 'Gerencia de Ingeniería: hija ' + cz + ' ' + dec.toLowerCase() + (com ? ' — ' + com : '') + ' (desde el módulo Ingeniería).' } }); } catch (e) { /* sin bloqueo */ }
  toast(ok ? 'Hija ' + cz + ' aprobada' : 'Hija ' + cz + ' observada: vuelve a Oficina Técnica', ok ? 'green' : 'orange');
  await cargarHijas(); render();
}
const f05url = (prop) => '/printview?doctype=Propuesta&name=' + encodeURIComponent(prop) + '&format=' + encodeURIComponent('Resumen de hija por fase F-05') + '&no_letterhead=1';
function vAprob() {
  const pend = D.hijas.filter((h) => h.ap === 'Enviada');
  const fl = D.hijas.filter((h) => (S.fAp === 'todas' ? true : S.fAp === '' ? !h.ap : h.ap === S.fAp));
  const chips = [['Enviada', 'Por aprobar'], ['Observada', 'Observadas'], ['Aprobada', 'Aprobadas'], ['', 'Sin enviar'], ['todas', 'Todas']]
    .map(([k, t]) => '<button class="chip" data-fap="' + k + '" aria-pressed="' + (S.fAp === k) + '">' + t + ' <i>' + (k === 'todas' ? D.hijas.length : D.hijas.filter((h) => (k === '' ? !h.ap : h.ap === k)).length) + '</i></button>').join('');
  const card = (h) => {
    let acc = '<a class="btn" href="' + f05url(h.name) + '" target="_blank">Resumen por fase (F-05)</a><a class="btn" href="/desk/metasil/oficina-tecnica" target="_blank">Ver en Oficina Técnica</a>';
    if (h.ap === 'Enviada' && esGerIng()) acc = '<button class="btn ok" data-dec="Aprobada" data-p="' + esc(h.name) + '" data-cz="' + esc(h.cz) + '">Aprobar</button><button class="btn warn" data-dec="Observada" data-p="' + esc(h.name) + '" data-cz="' + esc(h.cz) + '">Observar</button>' + acc;
    const rango = h.en_rango === 'FUERA' ? st('Utilidad fuera de rango', 'rd') : (h.en_rango ? st('Utilidad en rango', 'ok') : '');
    const cambio = h.ap === 'Aprobada' && Math.abs(N(h.ap_costo) - N(h.costo)) > 0.01 ? '<div class="msg a">El costo cambió después de la aprobación (aprobado ' + fmt(h.ap_costo) + '): Oficina Técnica debe volver a enviarla.</div>' : '';
    return '<div class="box"><div class="head"><div class="t"><span class="mono">' + esc(h.name) + ' · ' + esc(h.cz) + (h.codigo_hija ? ' · ' + esc(h.codigo_hija) : '') + '</span><h2>' + esc(h.cliente_nombre || '') + '</h2><span class="sub">' + esc(h.asunto || h.alcance || '') + '</span></div><div class="row">' + apSt(h.ap) + rango + (h.ot_hija ? st('OT ' + h.ot_hija, 'bl') : '') + '</div></div>' +
      '<div class="kpis"><div class="kpi"><span>Costo de la hija</span><b>' + esc(h.moneda || '') + ' ' + fmt(h.costo) + '</b></div><div class="kpi"><span>Precio interno a la madre</span><b>' + fmt(h.precio_interno) + '</b></div><div class="kpi"><span>Utilidad de la hija</span><b>' + fmt(h.utilidad) + ' %</b></div><div class="kpi"><span>Entra en la madre</span><b>' + esc(h.fase_madre || '—') + '</b><small>' + esc(h.regimen || '') + (h.jornada ? ' · ' + fmt(h.jornada, 0) + ' h/día' : '') + '</small></div></div>' +
      cambio + (h.ap_por ? '<div class="sub">' + esc(h.ap === 'Enviada' ? '' : (h.ap + ' por ' + nom(h.ap_por) + ' el ' + fdate(h.ap_fecha))) + (h.ap_com ? ' — ' + esc(h.ap_com) : '') + '</div>' : '') +
      '<div class="row">' + acc + '</div></div>';
  };
  return '<div class="head"><div class="t"><span class="crumb">Ingeniería</span><h1>Aprobación de hijas de ingeniería</h1><span class="sub">Conformidad F-05 de la Gerencia de Ingeniería a cada presupuesto hijo ING antes de que la propuesta siga su curso.</span></div></div>' +
    (esGerIng() ? '' : '<div class="msg b">Solo consulta: aprueban los usuarios con el rol «Gerencia Ingenieria».</div>') +
    '<div class="kpis"><div class="kpi hi"><span>Por aprobar</span><b>' + pend.length + '</b></div><div class="kpi"><span>Observadas</span><b>' + D.hijas.filter((h) => h.ap === 'Observada').length + '</b></div><div class="kpi"><span>Aprobadas</span><b>' + D.hijas.filter((h) => h.ap === 'Aprobada').length + '</b></div><div class="kpi"><span>Costo por aprobar</span><b>' + fmt(pend.reduce((t, h) => t + N(h.costo), 0)) + '</b></div></div>' +
    '<div class="chips">' + chips + '</div>' +
    (fl.length ? fl.map(card).join('') : vacio(S.fAp === 'Enviada' ? 'No hay hijas de ingeniería esperando su aprobación.' : 'No hay hijas en este filtro.'));
}
// ---------- acciones ----------
async function pasarCorte(ot) {
  const cortes = await list('Corte de Control OT', { filters: { ot }, fields: ['name', 'numero', 'fecha', 'estado'], order_by: 'fecha desc' });
  if (!cortes.length) { frappe.msgprint('La OT no tiene cortes de control. La PMO los programa en el módulo PMO.'); return; }
  const d = new frappe.ui.Dialog({ title: 'Pasar avance al corte de control', fields: [{ fieldname: 'c', fieldtype: 'Select', label: 'Corte', reqd: 1, default: (() => { const pend = cortes.filter((c) => c.estado !== 'Revisado por PMO').sort((a, b) => (a.fecha < b.fecha ? -1 : 1)); const d = pend.find((c) => c.fecha >= hoy()) || pend[pend.length - 1] || cortes[0]; return d.name; })(), options: cortes.map((c) => ({ value: c.name, label: 'Corte ' + (c.numero || '') + ' · ' + fdate(c.fecha) + ' · ' + (c.estado || '') })) }, { fieldtype: 'HTML', options: '<div class="text-muted small">Se calcula el avance de cada fase ING a la fecha del corte y se escribe en su tabla de avances (reemplaza solo las fases ING que calcula).</div>' }],
    primary_action_label: 'Pasar avance', primary_action: async (v) => {
      d.hide(); S.busy = true;
      try {
        const doc = await call('frappe.client.get', { doctype: 'Corte de Control OT', name: v.c });
        await cargarLista(ot);
        const c = calcOT(ot, doc.fecha);
        if (!c.res.ok && !(await new Promise((res) => frappe.confirm('La lista tiene controles pendientes al ' + fdate(doc.fecha) + '. ¿Pasar el avance igual?', () => res(true), () => res(false))))) return;
        const prevC = cortes.filter((x) => x.fecha < doc.fecha).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
        const prev = {};
        if (prevC) { const pd = await call('frappe.client.get', { doctype: 'Corte de Control OT', name: prevC.name }); (pd.avances || []).forEach((r) => { prev[r.fase] = N(r.avance); }); }
        const escribir = c.res.fases.filter((f) => f.I !== ''), set = new Set(escribir.map((f) => f.fase));
        doc.avances = (doc.avances || []).filter((r) => !set.has(r.fase));
        escribir.forEach((f) => { const a = Math.round(f.I * 1000) / 10; doc.avances.push({ fase: f.fase, avance: a, nota: (prev[f.fase] !== undefined && a < prev[f.fase] - 1e-9 ? 'Baja respecto al corte anterior (revisión o anulación de entregables). ' : '') + 'Lista de entregables ING al ' + fdate(doc.fecha) }); });
        await call('frappe.client.save', { doc });
        await call('frappe.client.set_value', { doctype: 'Lista de Entregables', name: ot, fieldname: { ultimo_corte: doc.fecha, avance_total: c.res.tot.I === '' ? 0 : Math.round(c.res.tot.I * 1000) / 10, resultado: c.res.ctl[c.res.ctl.length - 1][1] } });
        toast('Avance ING pasado al corte ' + (doc.numero || doc.name) + ': ' + pc(c.res.tot.I));
        await cargar(); await cargarLista(ot); render();
      } catch (e) { frappe.msgprint('No se pudo pasar el avance: ' + (e.message || e)); } finally { S.busy = false; }
    } });
  d.show();
}
function render() {
  const K = hoy();
  const rfv = D.rfis.filter((q) => { const l = D.listas[q.ot] || {}; return !q.respondida && ING.rfi(q, K, { fer: D.fer[l.lista_feriados || 'Peru 2026-2027'] || new Set(ING.FER), prfi: N(l.plazo_rfi) }).estado === 'Vencida'; }).length;
  const trv = D.trm.filter((t) => t.respuesta_exigible && !t.respondido && K > t.respuesta_exigible).length;
  const sce = D.sci.filter((s) => ['En evaluación', 'Esperando al cliente'].includes(ING.cambio(Object.assign({}, s, { entregables: [1] }), K).estado)).length;
  const ens = D.entr.filter((x) => !x.revisado).length;
  const b = (n) => n ? '<span class="badge">' + n + '</span>' : '';
  const nb = (v, t, n) => '<button data-v="' + v + '"' + (S.view === v ? ' aria-current="page"' : '') + '>' + t + b(n) + '</button>';
  const V = { aprob: vAprob, ots: vOts, lista: vLista, rfi: vRfi, ent: vEntr, sci: vSci, ver: vVer, trm: vTrm, tab: vTab, ind: vInd };
  host.innerHTML = '<div class="app"><nav class="nav"><div class="brand"><div class="logo">I</div><div><b>INGENIERÍA</b><small>METASIL · entregables y control documentario</small></div></div>' +
    '<div class="navh">Órdenes</div>' + nb('aprob', 'Aprobación de hijas', D.hijas.filter((h) => h.ap === 'Enviada').length) + nb('ots', 'Órdenes de ingeniería', 0) + (S.ot && D.listas[S.ot] ? nb('lista', 'Lista · ' + esc(otName(S.ot)), 0) : '') +
    '<div class="navh">Diseño</div>' + nb('ent', 'Entradas de diseño', ens) + nb('rfi', 'RFI · consultas técnicas', rfv) + nb('ver', 'Verificaciones', 0) + nb('sci', 'Cambios de ingeniería', sce) +
    '<div class="navh">Control documentario</div>' + nb('trm', 'Transmittals', trv) + nb('tab', 'Tablas de codificación', 0) +
    '<div class="navh">Jefatura</div>' + nb('ind', 'Indicadores', 0) +
    '<div class="navh"></div><button class="soft" data-act="refresh">↻ Actualizar</button></nav>' +
    '<main class="main">' + (S.err ? '<div class="msg r">' + esc(S.err) + '</div>' : '') + (S.loaded ? V[S.view]() : '<div class="load">Cargando…</div>') + '</main></div>';
}
async function contarTablas() { for (const [dt] of TABS) { try { D.tabs[dt] = await call('frappe.client.get_count', { doctype: dt, filters: { estado: 'Vigente' } }); } catch (e) { D.tabs[dt] = '—'; } } }
function setURL() { try { const u = new URL(location.href); u.searchParams.set('v', S.view); if (S.ot) u.searchParams.set('ot', S.ot); else u.searchParams.delete('ot'); history.replaceState(history.state, '', u.toString()); } catch (e) {} }
// ---------- eventos ----------
host.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button,[data-v],[data-lst]'); if (!t || S.busy) return;
  const ds = t.dataset;
  if (ds.v) { S.view = ds.v; S.fEst = ''; S.q = ''; S.fFase = ''; if (ds.v === 'tab') { render(); await contarTablas(); } if (ds.v === 'lista' && S.ot) await cargarLista(S.ot); setURL(); render(); return; }
  if (ds.act === 'refresh') { S.loaded = false; render(); await cargar(); if (S.ot) await cargarLista(S.ot); render(); return; }
  if (ds.open) { S.ot = ds.open; S.view = 'lista'; S.fEst = ''; S.q = ''; S.fFase = ''; S.corte = hoy(); await cargarLista(S.ot); setURL(); render(); return; }
  if (ds.fest != null) { S.fEst = ds.fest; render(); return; }
  if (ds.fap != null) { S.fAp = ds.fap; render(); return; }
  if (ds.dec) { S.busy = true; try { await decidir(ds.p, ds.cz, ds.dec); } finally { S.busy = false; } return; }
  if (ds.newlista) { const o = D.ots.find((x) => x.name === ds.newlista) || {}; frappe.new_doc('Lista de Entregables', { ot: ds.newlista, cliente: o.customer || '', inicio: o.expected_start_date || '', termino: o.expected_end_date || '' }); return; }
  if (ds.newent) { frappe.new_doc('Entregable de Ingenieria', { ot: ds.newent }); return; }
  if (ds.new) { frappe.new_doc(ds.new, S.ot ? { ot: S.ot } : {}); return; }
  if (ds.lst) { frappe.set_route('List', ds.lst); return; }
  if (ds.corte) { await pasarCorte(ds.corte); return; }
});
host.addEventListener('input', (ev) => {
  if (ev.target.id === 'igq') { S.q = ev.target.value; const pos = ev.target.selectionStart; render(); const i = host.querySelector('#igq'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
});
host.addEventListener('change', (ev) => {
  if (ev.target.id === 'igcorte' && ev.target.value) { S.corte = ev.target.value; render(); }
  if (ev.target.id === 'igfase') { S.fFase = ev.target.value; render(); }
  if (ev.target.id === 'igot') { S.ot = ev.target.value; setURL(); render(); }
});
(async () => {
  const p = new URLSearchParams(location.search); if (p.get('v')) S.view = p.get('v'); if (p.get('ot')) S.ot = p.get('ot');
  render(); await cargar(); if (S.ot) await cargarLista(S.ot); if (S.view === 'tab') await contarTablas(); render();
  setInterval(async () => { if (document.hidden || !host.isConnected || S.busy) return; await cargar(); render(); }, 120000);
})();

})();
