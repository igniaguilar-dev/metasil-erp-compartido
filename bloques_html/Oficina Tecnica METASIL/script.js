// ===== METASIL ERP · Oficina Técnica (bloque del espacio "Oficina Tecnica") =====
(function () {
/* A-01 Rev. 01 · fases fijas por línea (gestión, procura, fase de la madre para cada hija) */
const MS_GEST = { EPC: 'PROY-08', OPE: 'OPE-08', FAB: 'FAB-11', ING: 'ING-01', INV: 'INV-01' };
const MS_GSET = new Set(['GG', 'PROY-08', 'OPE-08', 'FAB-11', 'ING-01', 'INV-01']);
const MS_ESG = (f) => MS_GSET.has(f);
const MS_GDE = (d) => (d && MS_GEST[d.tipo_proyecto]) || 'GG';
const MS_PROC = { EPC: { '2': 'PROY-02.2', '3': 'PROY-02.1' }, FAB: { '2': 'FAB-02', '3': 'FAB-02' }, OPE: { '2': 'OPE-05' } };
const MS_HIJA = { EPC: { ING: 'PROY-01', FAB: 'PROY-02.3', INV: 'PROY-01' }, OPE: { FAB: 'OPE-04', ING: 'OPE-08', INV: 'OPE-06' }, INV: { ING: 'INV-05', FAB: 'INV-05' }, ING: { INV: 'ING-02', FAB: 'ING-11' }, FAB: { ING: 'FAB-01' } };
const R = root_element;
const host = R.querySelector('#ot-app');
if (!host) return;
/* ==== motor (copiado del Client Script "Propuesta - motor META VENTA") ==== */
// Motor de cálculo de la Propuesta META/VENTA (réplica del MS-OTEC-PR-01-F-02)
// doc: objeto con los campos de la Propuesta (porcentajes en 0-100)
// cat: { codigo: {item_name, stock_uom, estado, tcc, trg, teq, familia, pref, mon, fuente, fecha, eprecio} }
// P: parámetros { abs_ext, abs_int, igv, horas_mes, desvio, redondeo, lineas:{CLAVE:{umin,umax,cmin,partida,sigla}} } (fracciones)
function metasilCalc(doc, cat, P) {
  const N = (x) => (x === null || x === undefined || x === '' || isNaN(+x)) ? 0 : +x;
  const pct = (x) => (N(x) === 0) ? null : N(x) / 100; // 0 o vacío = no declarado
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const ptd = (code) => code ? code[0] + '.' + code.slice(2, 4) : '';
  const fmtPart = (p) => p ? (p.indexOf('.') >= 0 ? p : p[0] + '.' + p.slice(2, 4)) : '';
  const tc = N(doc.tipo_cambio) || 1, mon = doc.moneda || 'US$';
  const conv = mon === 'US$' ? 1 / tc : 1;
  const igvTasa = doc.igv === null || doc.igv === undefined || doc.igv === '' ? P.igv : N(doc.igv) / 100;

  // --- cotizaciones (THIJ)
  let cots = doc.cotizaciones || (doc.cotizaciones = []);
  let madre = cots.find(c => c.cotizacion === 'MADRE');
  if (!madre) { madre = { cotizacion: 'MADRE' }; cots.unshift(madre); }
  madre.linea = doc.linea; madre.regimen = doc.regimen_mo; madre.alcance = (madre.alcance || doc.alcance || 'Cotización madre').slice(0, 140);
  const TH = {}; cots.forEach(c => TH[c.cotizacion] = c);
  const fasesDecl = new Set((doc.fases || []).map(f => f.codigo));
  const L = (cl) => P.lineas[cl] || null;

  const regimenDe = (cotz, code) => {
    if (!code) return '';
    if (code.slice(0, 2) !== '10') return '—';
    if (code.slice(0, 4) === '1001') return 'RG';
    const c = TH[cotz]; const rg = c ? (c.regimen || '') : '';
    const it = cat[code];
    if (rg === 'CC' && !(it && N(it.tcc) > 0)) return 'RG';
    return rg;
  };

  // --- partidas
  const parts = doc.partidas || (doc.partidas = []);
  const PM = {}; const claveCount = {};
  parts.forEach(p => { claveCount[p.clave] = (claveCount[p.clave] || 0) + 1; if (!PM[p.clave]) PM[p.clave] = p; });

  // --- APU: primera pasada (cotización, fase, régimen, catálogo)
  const apu = doc.apu || (doc.apu = []);
  apu.forEach(a => {
    const p = PM[a.clave];
    a.cotizacion = p ? p.cotizacion : '';
    { const fp = p ? p.fase : ''; const tl = a.cotizacion === 'MADRE' ? doc.tipo_proyecto : ((TH[a.cotizacion] || {}).linea || ''); const pr = MS_PROC[tl]; const g0 = String(a.recurso || '').charAt(0); a.fase = (pr && pr[g0]) ? pr[g0] : ((g0 === '1' && a.fase && a.fase !== fp && fasesDecl.has(a.fase)) ? a.fase : fp); } // A-01: materiales y equipos de procura van solos a la fase de procura; la MO puede llevar su fase
    a.regimen = regimenDe(a.cotizacion, a.recurso);
    const it = cat[a.recurso];
    a.denominacion = it ? it.item_name : 'NO EXISTE EN EL CATÁLOGO';
    a.und = it ? it.stock_uom : '';
    a._key = a.recurso + '|' + a.regimen;
  });
  const sin = doc.sin_apu || (doc.sin_apu = []);
  sin.forEach(s => {
    s.regimen = regimenDe(s.cotizacion, s.recurso);
    const it = cat[s.recurso];
    s.denominacion = it ? it.item_name : 'NO EXISTE EN EL CATÁLOGO';
    s.und = it ? it.stock_uom : '';
    s._key = s.recurso + '|' + s.regimen;
  });

  // --- Recursos: un renglón por código y régimen
  const recs = doc.recursos || (doc.recursos = []);
  const RK = {}; recs.forEach(r => { r._key = r.recurso + '|' + (r.regimen || ''); RK[r._key] = r; });
  const need = [];
  apu.forEach(a => { if (a.recurso && (a.und || '').toUpperCase() !== '%MO' && !RK[a._key]) { RK[a._key] = { recurso: a.recurso, regimen: a.regimen, _key: a._key }; need.push(RK[a._key]); } });
  sin.forEach(s => { if (s.recurso && !RK[s._key]) { RK[s._key] = { recurso: s.recurso, regimen: s.regimen, _key: s._key }; need.push(RK[s._key]); } });
  need.forEach(r => recs.push(r));
  const usedKeys = new Set(); apu.forEach(a => usedKeys.add(a._key)); sin.forEach(s => usedKeys.add(s._key));
  for (let i = recs.length - 1; i >= 0; i--) { const r = recs[i]; if (!usedKeys.has(r._key) && N(r.precio_declarado) === 0) recs.splice(i, 1); }
  doc.__tope_rech = []; recs.forEach(r => { const it = cat[r.recurso]; const code = r.recurso; const B = r.regimen || '';
    r.denominacion = it ? it.item_name : 'NO EXISTE EN EL CATÁLOGO';
    r.und = it ? it.stock_uom : '';
    r.partida = it ? fmtPart(it.partida || code.slice(0, 4)) : '';
    r.estado_catalogo = it ? (it.estado || 'Vigente') : '';
    let H = '';
    if (it) {
      if (B === 'CC') H = N(it.tcc) * conv;
      else if (B === 'RG') H = N(it.trg) * conv;
      else if (N(it.teq) > 0) H = N(it.teq) * conv;
      else if (N(it.pref) > 0) H = N(it.pref) * ((it.mon || 'S/') === mon ? 1 : (mon === 'US$' ? 1 / tc : tc));
    }
    r.precio_ref = H === '' ? null : H;
    r.fuente = H === '' ? '' : (B === 'CC' ? 'Escalafón · construcción civil' : B === 'RG' ? 'Escalafón · régimen general' : N(it.teq) > 0 ? 'Tarifario · ' + (it.familia || '') : (it.fuente || ''));
    r.fecha_ref = (H === '' || B === 'CC' || B === 'RG') ? '' : (it.fecha || '');
    r.estado_precio = !it ? '' : H === '' ? 'Sin referencia' : (B === 'CC' || B === 'RG' || N(it.teq) > 0) ? 'Vigente' : (it.eprecio || 'Declarado');
    r._tope = (code && String(code).slice(0, 2) === '10' && (B === 'CC' || B === 'RG') && N(H) > 0) ? N(H) : null; if (r._tope && N(r.precio_declarado) > r._tope + 0.00005) { doc.__tope_rech.push({ recurso: code, regimen: B, intento: N(r.precio_declarado), tope: r._tope }); r.precio_declarado = 0; r.sustento = ''; } const decl = N(r.precio_declarado) !== 0; r.precio_usado = decl ? N(r.precio_declarado) : N(H);
    r.desviacion = (decl && N(H) !== 0) ? (N(r.precio_declarado) / N(H) - 1) * 100 : null;
    r._decl = decl;
  });
  const REC = {}; recs.forEach(r => REC[r._key] = r);
  const precioRec = (k) => REC[k] ? REC[k].precio_usado : 0;

  // --- APU: MO y parciales
  // redondeo como el S10: cada parcial a 2 decimales y el subtotal de MO (base del %MO) es la suma de esos parciales
  const rS10 = (x) => Math.round(Number(N(x).toFixed(10)) * 100) / 100;
  apu.forEach(a => { a.parcial_mo = (!a.recurso || a.regimen === '—') ? 0 : (N(a.cantidad) * precioRec(a._key)); /* F-02: sin redondeo por línea */ });
  const moUnit = {}; apu.forEach(a => { moUnit[a.clave] = (moUnit[a.clave] || 0) + a.parcial_mo; });
  Object.keys(moUnit).forEach(k => { /* MS-OTEC-PR-01-F-02: la MO unitaria no se redondea */ });
  apu.forEach(a => {
    const pc = (a.und || '').toUpperCase() === '%MO';
    a.precio = pc ? N(moUnit[a.clave]) : precioRec(a._key);
    a.parcial_unitario = (pc ? N(a.cantidad) / 100 * a.precio : N(a.cantidad) * a.precio); // F-02: la línea del APU no se redondea; solo el PU de la partida (2 decimales)
  });
  const puCalc = {}; apu.forEach(a => { puCalc[a.clave] = (puCalc[a.clave] || 0) + a.parcial_unitario; });
  parts.forEach(p => {
    p.mo_unitaria = N(moUnit[p.clave]);
    p.pu_calculado = N(puCalc[p.clave]);
    p.precio_unitario = r2(p.pu_calculado);
    p.parcial = N(p.metrado) * p.precio_unitario;
    p.factor_ajuste = p.pu_calculado ? p.precio_unitario / p.pu_calculado : null;
  });

  // --- SinAPU: importes a costo
  const HM = P.horas_mes;
  // 2026-11-11: con «Dep. plazo» (solo en borrador) meses = plazo de la propuesta y horas del mes = jornada del presupuesto × días de trabajo por mes
  const ggAuto = !N(doc.docstatus);
  const jorDe = (cz) => { const c = (cz && cz !== 'MADRE') ? (doc.cotizaciones || []).find(x => x.cotizacion === cz) : null; return (c && N(c.jornada)) || N(doc.jornada) || 10; };
  const hmDe = (s) => (ggAuto && s.depende_plazo && N(P.dias_mes) > 0) ? jorDe(s.cotizacion) * N(P.dias_mes) : HM;
  sin.forEach(s => { const _tp = REC[s._key] ? REC[s._key]._tope : null; if (_tp && N(s.precio_declarado) > _tp + 0.00005) { doc.__tope_rech.push({ recurso: s.recurso, regimen: s.regimen, intento: N(s.precio_declarado), tope: _tp }); s.precio_declarado = 0; } const decl = N(s.precio_declarado) !== 0;
    s.precio = decl ? N(s.precio_declarado) : precioRec(s._key);
    if (ggAuto && s.depende_plazo && N(doc.plazo_meses) > 0) s.meses = N(doc.plazo_meses);
    const G = N(s.meses) === 0 ? null : N(s.meses);
    const u = (s.und || '').toUpperCase();
    s.importe = N(s.cantidad) * (G === null ? 1 : G) * ((G !== null && (u === 'HH' || u === 'HM')) ? hmDe(s) : 1) * s.precio;
    s.partida = ptd(s.recurso);
    s._decl = decl;
  });

  // --- hijas
  let margenHijas = 0;
  cots.forEach(c => {
    const Hc = parts.filter(p => p.cotizacion === c.cotizacion).reduce((t, p) => t + p.parcial, 0);
    const Ic = sin.filter(s => s.cotizacion === c.cotizacion).reduce((t, s) => t + s.importe, 0);
    c.costo_apu = Hc; c.costo_sin_apu = Ic; c.costo = Hc + Ic;
    if (c.cotizacion === 'MADRE') {
      c.utilidad_aplicada = null; c.partida_madre = '—'; c.precio_interno = c.costo; c.margen = 0;
      c.factor_apu = 1; c.factor_sin_apu = 1; c.estado = 'No aplica'; c.en_rango = '';
      return;
    }
    const ln = L(c.linea);
    const F = !c.linea ? null : (N(c.utilidad_adoptada) === 0 ? (ln ? ln.umax : 0) : N(c.utilidad_adoptada) / 100);
    c.utilidad_aplicada = F === null ? null : F * 100;
    c.partida_madre = ln ? ln.partida : '';
    const TL = ln ? (ln.tasa || 0) : 0; // A-01 num. 11: la hija lleva la tasa de su línea
    c.precio_interno = c.costo === 0 ? 0 : (!c.linea ? c.costo : c.costo / (1 - TL - F));
    c.tasa_linea = TL * 100; c.absorcion_linea = c.precio_interno * TL;
    c.margen = c.precio_interno - c.costo - c.absorcion_linea;
    margenHijas += c.margen;
    c.factor_apu = c.costo === 0 ? 1 : (Hc > 0 ? c.precio_interno / Hc : 1);
    c.factor_sin_apu = c.costo === 0 ? 1 : (Hc > 0 ? 0 : c.precio_interno / Ic);
    c.estado = c.costo === 0 ? '' : (!c.linea ? 'SIN LÍNEA' : ((!c.fase_madre || !(doc.fases || []).some(f => f.codigo === c.fase_madre && (!f.ambito || f.ambito === 'MADRE'))) ? 'SIN FASE EN LA MADRE' : ((!c.f05_firma || !c.f05_fecha || (c.aprob_linea && (c.aprob_linea !== 'Aprobada' || Math.abs(N(c.aprob_linea_costo) - c.costo) > 0.01))) ? 'PENDIENTE' : 'CONFORME')));
    c.en_rango = (!c.linea || c.costo === 0 || !ln) ? '' : ((Math.round(F * 1e6) >= Math.round(ln.umin * 1e6) && Math.round(F * 1e6) <= Math.round(ln.umax * 1e6)) ? 'OK' : 'FUERA');
  });
  const fApu = (cz) => cz === 'MADRE' ? 1 : (TH[cz] ? TH[cz].factor_apu : 1);
  const fSin = (cz) => cz === 'MADRE' ? 1 : (TH[cz] ? TH[cz].factor_sin_apu : 1);
  const pMadre = (cz, pt) => (cz === 'MADRE') ? pt : ((TH[cz] && TH[cz].partida_madre) ? TH[cz].partida_madre : pt);
  // hija colgada de una fase/ítem de la madre (flujo 2026-10): en el META de la madre aparece en esa fase y ese ítem
  const fMadre = (cz, f) => (cz && cz !== 'MADRE' && TH[cz] && TH[cz].fase_madre) ? TH[cz].fase_madre : f;
  const iMadre = (cz, it) => (cz && cz !== 'MADRE' && TH[cz] && TH[cz].item_madre) ? TH[cz].item_madre : it;

  parts.forEach(p => { p.factor_interno = TH[p.cotizacion] ? fApu(p.cotizacion) : 1; p.costo_madre = p.parcial * p.factor_interno; });
  apu.forEach(a => {
    const p = PM[a.clave];
    const metA = p ? N(p.metrado) * N(p.factor_ajuste) : 0;
    a.importe = a.parcial_unitario * metA;
    a.partida = ptd(a.recurso);
    a.partida_madre = pMadre(a.cotizacion, a.partida);
    a.importe_madre = a.importe * fApu(a.cotizacion);
    const unidadDistinta = a.und_origen && (a.und_origen || '').toUpperCase() !== (a.und || '').toUpperCase();
    a.control = !a.cotizacion ? 'Clave sin partida' : (!cat[a.recurso] ? 'Código inexistente' : (unidadDistinta ? 'Unidad distinta' : ((!REC[a._key] && (a.und || '').toUpperCase() !== '%MO') ? 'Falta en Recursos' : '')));
  });
  sin.forEach(s => {
    s.partida_madre = pMadre(s.cotizacion, s.partida);
    s.importe_madre = s.importe * fSin(s.cotizacion);
  });

  // --- recursos: importes, usos, alertas
  recs.forEach(r => {
    r.importe = apu.filter(a => a._key === r._key).reduce((t, a) => t + a.importe, 0) + sin.filter(s => s._key === r._key).reduce((t, s) => t + s.importe, 0);
    r.usos = apu.filter(a => a._key === r._key).length + sin.filter(s => s._key === r._key && !s._decl).length;
    r.alerta = r.denominacion === 'NO EXISTE EN EL CATÁLOGO' ? 'Código inexistente'
      : (r.estado_catalogo === 'Cerrado' || r.estado_catalogo === 'En revisión') ? 'Código no vigente'
      : (r.precio_usado === 0 && r.usos > 0) ? 'Sin precio'
      : (r._decl && !r.sustento) ? 'Precio declarado sin sustento'
      : (!r._decl && r.usos > 0 && (r.estado_precio === 'Caducado' || r.estado_precio === 'Sin referencia')) ? 'Referencia no válida'
      : (r.desviacion !== null && Math.abs(r.desviacion / 100) > P.desvio) ? 'Desvío mayor a 15 %'
      : r.estado_catalogo === 'Alta solicitada' ? 'Alta solicitada' : '';
  });

  // --- costos proporcionales
  const props = doc.proporcionales || [];
  props.forEach(x => { x.pct_precio = N(x.pct_garantizado) / 100 * N(x.tasa_anual) / 100 * N(x.meses) / 12 * (1 + igvTasa) * 100; });
  const KPROP = props.reduce((t, x) => t + x.pct_precio / 100, 0);

  // --- precio
  const linea = L(doc.linea) || { umin: 0, umax: 0, cmin: 0 };
  const absT = (doc.venta === 'INTERNA' ? P.abs_int : P.abs_ext) + (linea.tasa || 0); // A-01: corporativa + línea; INTERNA solo la línea
  const uObj = pct(doc.utilidad_adoptada) === null ? linea.umax : pct(doc.utilidad_adoptada); // A-01: por defecto el máximo
  const cApl = doc.venta === 'INTERNA' ? 0 : (pct(doc.contingencia_adoptada) === null ? linea.cmin : pct(doc.contingencia_adoptada)); // A-01: en una cotización interna la contingencia es cero
  const O81 = apu.reduce((t, a) => t + a.importe_madre, 0) + sin.reduce((t, s) => t + s.importe_madre, 0);
  const PD = parts.filter(p => p.pase_directo).reduce((t, p) => t + p.costo_madre, 0) + sin.filter(s => s.pase_directo).reduce((t, s) => t + s.importe_madre, 0);
  const div = 1 - absT - uObj - cApl - KPROP;
  const pcal = div <= 0 ? 0 : (O81 - PD + PD * (1 - absT - uObj - cApl)) / div;
  const pfin = N(doc.precio_adoptado) > 0 ? N(doc.precio_adoptado) : pcal;

  // --- matriz META (partida madre × fase)
  const M = {};
  const add = (pt, f, v) => { if (!v) return; M[pt] = M[pt] || {}; M[pt][f] = (M[pt][f] || 0) + v; };
  apu.forEach(a => add(a.partida_madre, fMadre(a.cotizacion, a.fase), a.importe_madre));
  sin.forEach(s => add(s.partida_madre, fMadre(s.cotizacion, s.fase), s.importe_madre));
  props.forEach(x => add(x.partida, MS_GDE(doc), x.pct_precio / 100 * pfin));
  const validP = new Set(P.partidas || []);
  let tot = 0, gg = 0, enMatriz = 0;
  Object.keys(M).forEach(pt => Object.keys(M[pt]).forEach(f => {
    const v = M[pt][f]; tot += v; if (MS_ESG(f)) gg += v;
    if (fasesDecl.has(f) && (validP.size === 0 || validP.has(pt))) enMatriz += v;
  }));
  const CD = tot - gg, CPT = tot;
  const ABS = absT * (pfin - PD), CON = cApl * (pfin - PD), PRO = KPROP * pfin;
  const UT = pfin - O81 - PRO - ABS - CON;
  Object.assign(doc, {
    costo_directo: CD, gg_obra: gg, costo_proyecto: CPT, pase_directo_total: PD, costo_base: O81,
    tasa_absorcion: absT * 100, utilidad_min: linea.umin * 100, utilidad_max: linea.umax * 100, utilidad_objetivo: uObj * 100,
    contingencia_min: linea.cmin * 100, contingencia_aplicada: cApl * 100, pct_proporcionales: KPROP * 100, divisor: div,
    precio_calculado: pcal, precio_final: pfin, absorcion: ABS, contingencia: CON, proporcionales_monto: PRO,
    utilidad_madre: UT, margen_hijas: margenHijas, utilidad_consolidada: UT + margenHijas
  });
  const va = pfin - PD;
  doc.utilidad_va = va > 0 ? UT / va * 100 : null;
  doc.costo_va = va > 0 ? (CPT - PD) / va * 100 : null;
  doc.costo_max = (1 - absT - linea.umin - linea.cmin) * 100;
  doc.distancia = pcal ? (pfin / pcal - 1) * 100 : null;
  doc.piso = CPT + ABS;
  // A-01: desglose de la absorción (corporativa, línea de la madre, líneas de las hijas) y tarifa mensual de OPE
  doc.absorcion_corporativa = (doc.venta === 'INTERNA' ? P.abs_int : P.abs_ext) * (pfin - PD);
  doc.absorcion_linea_madre = (linea.tasa || 0) * (pfin - PD);
  doc.absorcion_hijas = cots.filter(c => c.cotizacion !== 'MADRE').reduce((t, c) => t + (c.absorcion_linea || 0), 0);
  doc.absorcion_recuperada = ABS + doc.absorcion_hijas;
  doc.tarifa_mensual = (doc.tipo_proyecto === 'OPE' && N(doc.plazo_meses) > 0) ? pfin / N(doc.plazo_meses) : null;
  const rr = (x) => Math.round(x * 1e6);
  doc.resultado = !pfin ? '—' : (pfin < CPT + ABS - 0.005 ? 'NO CUMPLE · PRECIO BAJO EL PISO' : (UT < 0 ? 'NO CUMPLE · UTILIDAD NEGATIVA' :
    ((rr(UT / va) >= rr(linea.umin) && rr(UT / va) <= rr(linea.umax) && rr((CPT - PD) / va) <= rr(1 - absT - linea.umin - linea.cmin)) ? 'CUMPLE' : 'NO CUMPLE · FUERA DEL RANGO DE LA LÍNEA')));
  doc._matriz = M;

  // --- VENTA
  const dil = ABS + CON, b = N(doc.venta_b), c = N(doc.venta_c), a = dil - b - c;
  const C16 = CD - (parts.filter(p => p.pase_directo).reduce((t, p) => t + p.costo_madre, 0) + sin.filter(s => s.pase_directo && !MS_ESG(fMadre(s.cotizacion, s.fase))).reduce((t, s) => t + s.importe_madre, 0));
  const FV = C16 === 0 ? 1 : 1 + a / C16;
  Object.assign(doc, { total_diluir: dil, venta_a: a, cd_sin_pase: C16, factor_venta: FV });
  parts.forEach(p => { p.pu_venta = p.precio_unitario * p.factor_interno * (p.pase_directo ? 1 : FV); });
  const cuadro = []; const seen = new Set();
  parts.forEach(p => {
    if (!p.clave || !p.codigo_cliente || seen.has(p.codigo_cliente)) return;
    seen.add(p.codigo_cliente);
    const same = parts.filter(q => q.codigo_cliente === p.codigo_cliente);
    const sNo = sin.filter(s => s.codigo_cliente === p.codigo_cliente && !MS_ESG(fMadre(s.cotizacion, s.fase)) && !s.pase_directo).reduce((t, s) => t + s.importe_madre, 0);
    const sSi = sin.filter(s => s.codigo_cliente === p.codigo_cliente && !MS_ESG(fMadre(s.cotizacion, s.fase)) && s.pase_directo).reduce((t, s) => t + s.importe_madre, 0);
    const met = N(p.metrado);
    const pu = r2(same.reduce((t, q) => t + q.pu_venta, 0) + (met ? (sNo * FV + sSi) / met : 0));
    cuadro.push({ n: cuadro.length + 1, codigo: p.codigo_cliente, descripcion: p.descripcion_cliente || p.descripcion, und: p.und, metrado: met, precio_unitario: pu, parcial: r2(met * pu) });
  });
  // costos sin APU con código del cliente que no está en Partidas: van como GLB
  const partCodes = new Set(parts.map(p => p.codigo_cliente).filter(Boolean));
  sin.forEach(s => {
    if (!s.codigo_cliente || MS_ESG(fMadre(s.cotizacion, s.fase)) || !s.importe_madre || partCodes.has(s.codigo_cliente) || seen.has(s.codigo_cliente)) return;
    seen.add(s.codigo_cliente);
    const sNo = sin.filter(x => x.codigo_cliente === s.codigo_cliente && !MS_ESG(fMadre(x.cotizacion, x.fase)) && !x.pase_directo).reduce((t, x) => t + x.importe_madre, 0);
    const sSi = sin.filter(x => x.codigo_cliente === s.codigo_cliente && !MS_ESG(fMadre(x.cotizacion, x.fase)) && x.pase_directo).reduce((t, x) => t + x.importe_madre, 0);
    const pu = r2(sNo * FV + sSi);
    cuadro.push({ n: cuadro.length + 1, codigo: s.codigo_cliente, descripcion: s.descripcion_cliente || s.denominacion, und: 'GLB', metrado: 1, precio_unitario: pu, parcial: pu });
  });
  doc.cuadro = cuadro;
  const cdc = cuadro.reduce((t, x) => t + x.parcial, 0);
  doc.cd_cliente = cdc; doc.utilidad_venta = UT; doc.precio_sin_igv = pfin;
  doc.gg_cliente = pfin - cdc - UT; doc.igv_monto = pfin * igvTasa; doc.precio_con_igv = pfin * (1 + igvTasa);
  doc.gg_meta = gg; doc.diferencia_redondeo = doc.gg_cliente - gg - (b + c);
  doc.control_meta_venta = r2(cdc + doc.gg_cliente + UT - pfin);
  doc.redondeo_pct = pfin ? Math.abs(doc.diferencia_redondeo) / pfin * 100 : null;

  // --- partidas: control
  parts.forEach(p => {
    const otroMet = parts.some(q => q.codigo_cliente && q.codigo_cliente === p.codigo_cliente && N(q.metrado) !== N(p.metrado));
    const cotNo = !TH[p.cotizacion] || (p.cotizacion !== 'MADRE' && !TH[p.cotizacion].linea);
    p.control = claveCount[p.clave] > 1 ? 'Clave repetida' : (p.pu_calculado === 0 ? 'Sin APU' : (!p.codigo_cliente ? 'Falta código del cliente' : (otroMet ? 'Mismo código, otro metrado' : (cotNo ? 'Cotización no declarada' : (!fasesDecl.has(p.fase) ? 'Fase no declarada' : '')))));
  });
  sin.forEach(s => {
    const cotNo = !TH[s.cotizacion] || (s.cotizacion !== 'MADRE' && !TH[s.cotizacion].linea);
    s.control = !cat[s.recurso] ? 'Código inexistente' : ((s.depende_plazo && N(s.meses) !== N(doc.plazo_meses)) ? 'Duración distinta del plazo' : ((s._decl && !s.sustento) ? 'Precio sin sustento' : (s.precio === 0 ? 'Sin precio' : ((!MS_ESG(fMadre(s.cotizacion, s.fase)) && !s.codigo_cliente && s.importe_madre !== 0) ? 'Falta código del cliente' : (!fasesDecl.has(s.fase) ? 'Fase no declarada' : (cotNo ? 'Cotización no declarada' : ''))))));
  });

  // --- línea base (cotización · ítem · fase · partida)
  const LB = {};
  const lbAdd = (cz, it, f, pt, v) => { if (!v) return; const k = [cz, it || '00', f, pt].join('|'); LB[k] = (LB[k] || 0) + v; };
  apu.forEach(a => { const p = PM[a.clave]; const it = p ? p.item : '00'; lbAdd('MADRE', iMadre(a.cotizacion, it), fMadre(a.cotizacion, a.fase), a.partida_madre, a.importe_madre); if (a.cotizacion && a.cotizacion !== 'MADRE') lbAdd(a.cotizacion, it, a.fase, a.partida, a.importe); });
  sin.forEach(s => { lbAdd('MADRE', iMadre(s.cotizacion, s.item), fMadre(s.cotizacion, s.fase), s.partida_madre, s.importe_madre); if (s.cotizacion !== 'MADRE') lbAdd(s.cotizacion, s.item, s.fase, s.partida, s.importe); });
  props.forEach(x => lbAdd('MADRE', '00', MS_GDE(doc), x.partida, x.pct_precio / 100 * pfin));
  const nombres = P.nombres_partida || {};
  doc.linea_base = Object.keys(LB).sort().map(k => { const [cz, it, f, pt] = k.split('|'); return { cotizacion: cz, item: it, fase: f, partida: pt, nombre_partida: nombres[pt] || '', monto: LB[k] }; });
  doc.total_lb_madre = doc.linea_base.filter(x => x.cotizacion === 'MADRE').reduce((t, x) => t + x.monto, 0);
  doc.total_lb_hijas = doc.linea_base.filter(x => x.cotizacion !== 'MADRE').reduce((t, x) => t + x.monto, 0);

  // --- controles
  const cnt = (arr, f) => arr.filter(f).length;
  const hijas = cots.filter(x => x.cotizacion !== 'MADRE');
  const ctl = [];
  const C = (txt, val, debe, tipo, hacer) => { const ok = Math.round(N(val) * 100) / 100 === debe; ctl.push({ n: ctl.length + 1, control: txt, valor: String(Math.round(N(val) * 100) / 100), debe_ser: String(debe), estado: ok ? 'OK' : tipo, que_hacer: hacer }); };
  C('Claves de APU que no existen en Partidas', cnt(apu, a => a.control === 'Clave sin partida'), 0, 'ERROR', 'Corregir la clave del APU');
  C('Partidas sin APU', cnt(parts, p => p.control === 'Sin APU'), 0, 'ERROR', 'Cargar su análisis o eliminar la partida');
  C('Claves de partida repetidas', cnt(parts, p => p.control === 'Clave repetida'), 0, 'ERROR', 'La clave debe ser única');
  C('Mismo código del cliente con distinto metrado', cnt(parts, p => p.control === 'Mismo código, otro metrado'), 0, 'ERROR', 'Fabricación y montaje de una partida llevan el mismo metrado');
  C('Partidas o costos sin APU con cotización o fase no declarada', cnt(parts, p => /no declarada$/.test(p.control)) + cnt(sin, s => /no declarada$/.test(s.control)), 0, 'ERROR', 'Declarar la hija con su línea, o la fase');
  C('Códigos de recurso que no existen en el catálogo', cnt(apu, a => a.control === 'Código inexistente') + cnt(sin, s => s.control === 'Código inexistente') + cnt(recs, r => r.alerta === 'Código inexistente'), 0, 'ERROR', 'Elegir el código del catálogo o pedir su alta (MS-OTEC-PR-02-F-01)');
  C('Recursos del APU que faltan en Recursos', cnt(apu, a => a.control === 'Falta en Recursos'), 0, 'ERROR', 'Agregar el código con su régimen');
  C('Unidad del origen distinta a la del catálogo', cnt(apu, a => a.control === 'Unidad distinta'), 0, 'ERROR', 'Convertir la cantidad a la unidad del catálogo (MS-OTEC-PR-02-A-01)');
  C('Códigos cerrados o en revisión', cnt(recs, r => r.alerta === 'Código no vigente'), 0, 'ERROR', 'Usar el código que lo reemplaza');
  C('Recursos con importe y sin precio', cnt(recs, r => r.alerta === 'Sin precio') + cnt(sin, s => s.control === 'Sin precio'), 0, 'ERROR', 'Pedir precio a Logística o declararlo con sustento');
  C('Precios declarados sin sustento', cnt(recs, r => r.alerta === 'Precio declarado sin sustento') + cnt(sin, s => s.control === 'Precio sin sustento'), 0, 'ERROR', 'Escribir la fuente: cotización, contrato, estimación');
  C('Recursos con referencia caducada o sin referencia, usados sin declarar precio', cnt(recs, r => r.alerta === 'Referencia no válida'), 0, 'ERROR', 'Pedir actualización a Logística (3 días útiles)');
  C('Recursos con alta solicitada', cnt(recs, r => r.alerta === 'Alta solicitada'), 0, 'REVISAR', 'Seguir el F-01 con la administradora del catálogo antes de adjudicar');
  C('Precios declarados con desvío mayor a 15 % de la referencia', cnt(recs, r => r.alerta === 'Desvío mayor a 15 %'), 0, 'REVISAR', 'Confirmar el precio; si la referencia está mal, avisar a Logística');
  C('Costos que dependen del plazo con otra duración', cnt(sin, s => s.control === 'Duración distinta del plazo'), 0, 'REVISAR', 'Ajustar la duración al plazo o sustentar');
  C('Costos sin APU de costo directo sin código del cliente', cnt(sin, s => s.control === 'Falta código del cliente'), 0, 'ERROR', 'Sin código no llegan al cuadro de precios');
  C('Línea de la madre elegida y con sus fases', (doc.linea && [...fasesDecl].some(MS_ESG)) ? 1 : 0, 1, 'ERROR', 'Elegir la línea de la madre: carga sus fases fijas con la de gestión');
  C('Hijas sin conformidad de su línea (F-05)', cnt(hijas, x => x.estado === 'PENDIENTE'), 0, 'ERROR', 'Registrar quién firmó el F-05, su número y su fecha');
  C('Utilidad de cada hija dentro del rango de su línea', cnt(hijas, x => x.en_rango === 'FUERA'), 0, 'ERROR', 'Ajustar la utilidad adoptada de la hija');
  C('Contingencia aplicada por debajo del mínimo de la línea', cApl < linea.cmin - 0.000001 ? 1 : 0, 0, 'ERROR', 'La contingencia no baja del mínimo del A-01');
  C('Precio por debajo del piso (costo del proyecto + absorción)', pfin < CPT + ABS - 0.005 ? 1 : 0, 0, 'ERROR', 'Por debajo del piso no hay autorización posible (MS-GG-PO-12)');
  C('Resultado del META: utilidad y costo dentro del rango de la línea', doc.resultado === 'CUMPLE' ? 1 : 0, 1, 'REVISAR', 'Fuera de rango o con utilidad negativa: lo decide la Gerencia General');
  C('VENTA: lo diluido en gastos generales no excede lo que hay por diluir', a < -0.005 ? 1 : 0, 0, 'ERROR', 'Bajar b o c: el factor de venta no puede ser menor que 1');
  C('Partidas sin código del cliente', cnt(parts, p => p.control === 'Falta código del cliente'), 0, 'ERROR', 'Sin código no llegan al cuadro de precios');
  C('Redondeo del cuadro de precios sobre el precio', (doc.redondeo_pct || 0) / 100 <= P.redondeo ? 0 : 1, 0, 'REVISAR', 'Revisar partidas con metrado pequeño y precio alto');
  C('Línea base de la madre = costo del proyecto', r2(doc.total_lb_madre - CPT), 0, 'ERROR', 'Revisar la línea base');
  C('Línea base de las hijas = costo de las hijas', r2(doc.total_lb_hijas - hijas.reduce((t, x) => t + N(x.costo), 0)), 0, 'ERROR', 'Revisar la línea base');
  C('Precio de las hijas = lo que la madre paga en el grupo 5', r2(hijas.reduce((t, x) => t + N(x.precio_interno), 0) - (apu.filter(a => a.cotizacion && a.cotizacion !== 'MADRE').reduce((t, a) => t + a.importe_madre, 0) + sin.filter(s => s.cotizacion !== 'MADRE').reduce((t, s) => t + s.importe_madre, 0))), 0, 'ERROR', 'Revisar los factores internos');
  C('Hijas con costo y sin línea declarada', cnt(hijas, x => x.estado === 'SIN LÍNEA'), 0, 'ERROR', 'Declarar la línea de la hija');
  C('Todo el costo llega a la matriz del META', r2(enMatriz - (O81 + PRO)), 0, 'ERROR', 'Hay costo con fase no declarada o partida fuera del catálogo');
  C('Filas pegadas fuera de la capacidad del libro', 0, 0, 'ERROR', 'No aplica en el ERP: no hay límite de filas');
  C('Hijas con costo y sin fase válida en la madre', cnt(hijas, x => x.estado === 'SIN FASE EN LA MADRE'), 0, 'ERROR', 'Elegir la fase de la madre donde entra la hija (A-01, numeral 9)');
  doc.controles = ctl;
  doc.errores = cnt(ctl, x => x.estado === 'ERROR');
  doc.por_revisar = cnt(ctl, x => x.estado === 'REVISAR');
  doc.estado_propuesta = !pfin ? 'SIN DATOS' : (doc.errores > 0 ? 'NO SE CIERRA' : (doc.por_revisar > 0 ? 'SE CIERRA CON SUSTENTO' : 'LISTA PARA CERRAR'));
  return doc;
}
// ===== Propuesta META y VENTA · METASIL (MS-OTEC-PR-01-F-02) =====
const MS_TABLAS_NUEVAS = ['cotizaciones', 'recursos', 'cuadro', 'linea_base', 'controles'];
const MS_PRIV = ['_key', '_decl'];

async function ms_parametros() {
  const p = await frappe.db.get_doc('Parametros Oficina Tecnica');
  const partidas = (await frappe.db.get_list('Partida de Control', { fields: ['name', 'codigo_cargo', 'nombre'], limit: 500 }));
  const nombres = {}; partidas.forEach(x => nombres[x.codigo_cargo] = x.nombre);
  const lineas = {};
  (p.lineas || []).forEach(l => {
    const pc = partidas.find(x => x.name === l.partida_encargo);
    lineas[l.clave] = { umin: (l.utilidad_min || 0) / 100, umax: (l.utilidad_max || 0) / 100, cmin: (l.contingencia_min || 0) / 100, partida: pc ? pc.codigo_cargo : '', sigla: l.sigla, tasa: (l.tasa_linea || 0) / 100 };
  });
  return { abs_ext: (p.absorcion_externa || 0) / 100, abs_int: (p.absorcion_interna || 0) / 100, igv: (p.igv || 0) / 100, horas_mes: p.horas_mes || 0, dias_mes: (+(p.dias_mes) || 0) || ((+(p.horas_mes) || 0) / 8),
    desvio: (p.desvio || 0) / 100, redondeo: (p.redondeo || 0) / 100, lineas, nombres_partida: nombres, partidas: partidas.map(x => x.codigo_cargo) };
}

async function ms_catalogo(codes) {
  const cat = {};
  const F = ['name', 'item_name', 'stock_uom', 'metasil_partida_control', 'metasil_estado_catalogo', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_tarifa_equipo',
    'metasil_familia_tarifario', 'metasil_precio_ref', 'metasil_moneda_ref', 'metasil_fuente_ref', 'metasil_fecha_ref', 'metasil_estado_precio'];
  for (let i = 0; i < codes.length; i += 400) {
    const r = await frappe.call({ method: 'frappe.client.get_list', args: { doctype: 'Item', filters: [['name', 'in', codes.slice(i, i + 400)]], fields: F, limit_page_length: 500 } });
    (r.message || []).forEach(x => cat[x.name] = { item_name: x.item_name, stock_uom: x.stock_uom, partida: x.metasil_partida_control, estado: x.metasil_estado_catalogo,
      tcc: x.metasil_tarifa_cc, trg: x.metasil_tarifa_rg, teq: x.metasil_tarifa_equipo, familia: x.metasil_familia_tarifario, pref: x.metasil_precio_ref,
      mon: x.metasil_moneda_ref, fuente: x.metasil_fuente_ref, fecha: x.metasil_fecha_ref, eprecio: x.metasil_estado_precio });
  }
  return cat;
}

async function ms_calcular(frm) {
  const d = frm.doc;
  const codes = [...new Set([].concat((d.apu || []).map(x => x.recurso), (d.sin_apu || []).map(x => x.recurso), (d.recursos || []).map(x => x.recurso)).filter(Boolean))];
  const [P, cat] = await Promise.all([ms_parametros(), ms_catalogo(codes)]);
  const nuevas = {};
  MS_TABLAS_NUEVAS.forEach(t => { nuevas[t] = d[t]; });
  metasilCalc(d, cat, P);
  // reconstruir tablas con filas nuevas
  MS_TABLAS_NUEVAS.forEach(t => {
    const meta = frappe.get_meta(frappe.meta.get_docfield('Propuesta', t).options);
    const campos = meta.fields.map(f => f.fieldname);
    const data = (d[t] || []).map(r => { const o = {}; campos.forEach(c => { if (r[c] !== undefined) o[c] = r[c]; }); return o; });
    d[t] = [];
    data.forEach(o => frm.add_child(t, o));
  });
  ['partidas', 'apu', 'sin_apu', 'proporcionales'].forEach(t => (d[t] || []).forEach(r => MS_PRIV.forEach(k => delete r[k])));
  frm._ms_matriz = d._matriz; delete d._matriz;
  frm._ms_P = P;
}

function ms_fmt(v) { return (v || v === 0) ? format_number(v, null, 2) : ''; }

function ms_render_meta(frm) {
  const d = frm.doc; const P = frm._ms_P;
  let M = frm._ms_matriz;
  if (!M) { M = {}; (d.linea_base || []).filter(x => x.cotizacion === 'MADRE').forEach(x => { M[x.partida] = M[x.partida] || {}; M[x.partida][x.fase] = (M[x.partida][x.fase] || 0) + x.monto; }); }
  const fases = (d.fases || []).map(f => f.codigo);
  const nombreFase = {}; (d.fases || []).forEach(f => nombreFase[f.codigo] = f.nombre);
  const nombres = (P && P.nombres_partida) || {}; (d.linea_base || []).forEach(x => { if (x.nombre_partida) nombres[x.partida] = x.nombre_partida; });
  const pf = d.precio_final || 0;
  const filas = Object.keys(M).sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b));
  const grupos = {}; filas.forEach(p => { const g = p.split('.')[0]; (grupos[g] = grupos[g] || []).push(p); });
  const GN = { '1': 'PERSONAL PROPIO', '2': 'MATERIALES E INSUMOS', '3': 'EQUIPOS Y BIENES DE PROCURA', '4': 'SERVICIOS DE TERCEROS', '5': 'SERVICIOS INTERNOS ENTRE LÍNEAS', '6': 'EQUIPOS PROPIOS Y HERRAMIENTAS', '7': 'CAMPO Y MOVILIZACIÓN', '8': 'SEGUROS, GARANTÍAS Y FINANCIERO' };
  const tf = {}; let tt = 0;
  let h = '<div style="overflow-x:auto"><table class="table table-bordered table-sm" style="font-size:11px;white-space:nowrap"><thead><tr><th>Código</th><th>Partida</th>';
  fases.forEach(f => h += '<th class="text-right" title="' + frappe.utils.escape_html(nombreFase[f] || '') + '">' + f + '<br><span class="text-muted" style="font-weight:normal">' + frappe.utils.escape_html((nombreFase[f] || '').slice(0, 18)) + '</span></th>');
  h += '<th class="text-right">Total</th><th class="text-right">% venta</th></tr></thead><tbody>';
  Object.keys(grupos).sort().forEach(g => {
    h += '<tr style="background:var(--subtle-fg)"><td colspan="' + (fases.length + 4) + '"><b>GRUPO ' + g + ' · ' + (GN[g] || '') + '</b></td></tr>';
    const sg = {}; let st = 0;
    grupos[g].forEach(p => {
      let t = 0; h += '<tr><td>' + p + '</td><td>' + frappe.utils.escape_html(nombres[p] || '') + '</td>';
      fases.forEach(f => { const v = (M[p] || {})[f] || 0; t += v; sg[f] = (sg[f] || 0) + v; tf[f] = (tf[f] || 0) + v; h += '<td class="text-right">' + (v ? ms_fmt(v) : '') + '</td>'; });
      st += t; tt += t;
      h += '<td class="text-right"><b>' + ms_fmt(t) + '</b></td><td class="text-right">' + (pf ? (t / pf * 100).toFixed(2) + ' %' : '') + '</td></tr>';
    });
    h += '<tr><td></td><td><i>Subtotal grupo ' + g + '</i></td>'; fases.forEach(f => h += '<td class="text-right"><i>' + ms_fmt(sg[f] || 0) + '</i></td>');
    h += '<td class="text-right"><b>' + ms_fmt(st) + '</b></td><td class="text-right">' + (pf ? (st / pf * 100).toFixed(2) + ' %' : '') + '</td></tr>';
  });
  h += '<tr><td></td><td><b>COSTO DEL PROYECTO POR FASE</b></td>'; fases.forEach(f => h += '<td class="text-right"><b>' + ms_fmt(tf[f] || 0) + '</b></td>');
  h += '<td class="text-right"><b>' + ms_fmt(tt) + '</b></td><td class="text-right">' + (pf ? (tt / pf * 100).toFixed(2) + ' %' : '') + '</td></tr></tbody></table></div>';
  frm.get_field('html_meta').$wrapper.html(h);
}

function ms_headline(frm) {
  const d = frm.doc; frm.dashboard.clear_headline(); if (!d.precio_final) return;
  const col = d.estado_propuesta === 'LISTA PARA CERRAR' ? 'green' : d.estado_propuesta === 'SE CIERRA CON SUSTENTO' ? 'orange' : 'red';
  frm.dashboard.set_headline(__('Precio sin IGV: <b>{0} {1}</b> · Utilidad madre {2} % · {3} · <b>{4}</b> ({5} errores, {6} por revisar)',
    [d.moneda, format_number(d.precio_final, null, 2), (d.utilidad_va || 0).toFixed(1), d.resultado || '', d.estado_propuesta || '', d.errores || 0, d.por_revisar || 0]), col);
}

async function ms_adjudicar(frm) {
  const d = frm.doc;
  const hijas = (d.cotizaciones || []).filter(c => c.cotizacion !== 'MADRE' && c.costo > 0);
  const fields = [{ fieldname: 'ot_madre', label: 'OT madre (OT-cliente-correlativo-año)', fieldtype: 'Data', reqd: 1, default: frm.ot_sugerida || '' }];
  hijas.forEach(c => fields.push({ fieldname: 'ot_' + c.cotizacion, label: 'OT hija para ' + (c.codigo_hija || c.cotizacion) + ' · ' + (c.linea || '') + ' · ' + (c.alcance || ''), fieldtype: 'Data', reqd: 1, default: frm.ot_sugerida ? frm.ot_sugerida + '-' + c.cotizacion : '' }));
  fields.push({ fieldname: 'fecha_inicio', label: 'Fecha de inicio', fieldtype: 'Date', default: frappe.datetime.get_today() });
  const v = await new Promise(res => { const dlg = new frappe.ui.Dialog({ title: __('Adjudicar: crear OT y Presupuesto META'), fields, primary_action_label: __('Crear OT y META'), primary_action: (vals) => { dlg.hide(); res(vals); } }); dlg.show(); });
  frappe.dom.freeze(__('Creando OT, ítems y Presupuesto META…'));
  try {
    const partidas = await frappe.db.get_list('Partida de Control', { fields: ['name', 'codigo_cargo', 'nombre'], limit: 500 });
    const pmap = {}; partidas.forEach(x => pmap[x.codigo_cargo] = x.name);
    const P = await ms_parametros();
    const cur = d.moneda === 'S/' ? 'PEN' : 'USD';
    const nomFase = {}; (d.fases || []).forEach(f => nomFase[f.codigo] = f.nombre);
    const itemInfo = {}; (d.items || []).forEach(i => itemInfo[i.codigo] = i);
    const creadas = [];
    const crear = async (cz, otName, linea, regimen, madreName) => {
      const lb = (d.linea_base || []).filter(x => x.cotizacion === cz && x.monto);
      const fasesUsadas = [...new Set(lb.map(x => x.fase))];
      const prj = (await frappe.call('frappe.client.insert', { doc: { doctype: 'Project', project_name: otName, customer: d.cliente || null, expected_start_date: v.fecha_inicio,
        metasil_linea: linea, metasil_tipo_ot: madreName ? 'Hija' : 'Madre', metasil_ot_madre: madreName || null, metasil_cotizacion: cz, metasil_regimen: regimen,
        metasil_propuesta: d.name, metasil_estado_pmo: 'Transferida a PMO', metasil_transferida: frappe.datetime.now_datetime(), metasil_fases: (d.fases || []).filter(f => fasesUsadas.includes(f.codigo)).map(f => ({ codigo: f.codigo, nombre: f.nombre })) } })).message;
      const items = [...new Set(lb.map(x => x.item || '00'))];
      for (const it of items) {
        const inf = itemInfo[it] || {};
        await frappe.call('frappe.client.insert', { doc: { doctype: 'Item OT', ot: prj.name, codigo: it, entregable: inf.entregable || (it === '00' ? 'Toda la orden de trabajo, sin atribución a un entregable' : ''), tag: inf.tag || null, ejecuta: (P.lineas[linea] || {}).sigla || null, estado_encargo: null } });
      }
      const lineas = lb.map(x => ({ item_ot: prj.name + '-' + (x.item || '00'), fase: x.fase, partida: pmap[x.partida], descripcion: x.nombre_partida, moneda: cur, monto_meta: Math.round(x.monto * 100) / 100, saldo: Math.round(x.monto * 100) / 100 }));
      const totMeta = lineas.reduce((t, l) => t + l.monto_meta, 0);
      const meta = (await frappe.call('frappe.client.insert', { doc: { doctype: 'Presupuesto META', ot: prj.name, moneda: cur, version: 1, fecha: frappe.datetime.get_today(), propuesta: d.name, cotizacion: cz, total_meta: totMeta, total_saldo: totMeta, lineas } })).message;
      await frappe.call('frappe.client.submit', { doc: meta });
      creadas.push(otName + ' → ' + prj.name + ' · ' + meta.name);
      return prj.name;
    };
    const madre = await crear('MADRE', v.ot_madre, d.linea, d.regimen_mo, null);
    const otHijas = {};
    for (const c of hijas) otHijas[c.cotizacion] = await crear(c.cotizacion, v['ot_' + c.cotizacion], c.linea, c.regimen, madre);
    frm._ot_creadas = { madre: madre, hijas: otHijas };
    await frappe.call('frappe.client.set_value', { doctype: 'Propuesta', name: d.name, fieldname: 'ot_asignada', value: madre });
    frappe.dom.unfreeze();
    frappe.msgprint({ title: __('Adjudicación registrada'), indicator: 'green', message: creadas.join('<br>') });
    frm.reload_doc();
  } catch (e) { frappe.dom.unfreeze(); frappe.msgprint({ title: __('No se pudo adjudicar'), indicator: 'red', message: String(e.message || e) }); }
}


/* ==== fin del motor ==== */
if (!document.getElementById('cm-fonts')) {
  const l = document.createElement('link'); l.id = 'cm-fonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
}
if (!document.getElementById('ot-global')) {
  const st = document.createElement('style'); st.id = 'ot-global';
  st.textContent = 'body.ot-wide .layout-main{max-width:100%!important}';
  document.head.appendChild(st);
  const sync = () => document.body.classList.toggle('ot-wide', (frappe.get_route_str() || '') === 'Workspaces/Oficina Tecnica');
  if (frappe.router && frappe.router.on) frappe.router.on('change', sync);
  sync();
} else document.body.classList.add('ot-wide');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const fmt = (n, d) => N(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const pct = (n) => (n == null || !isFinite(n)) ? '—' : fmt(n, 1) + ' %';
const fdate = (s) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; };
const call = (m, a) => frappe.xcall(m, a || {});
const list = (doctype, o) => call('frappe.client.get_list', Object.assign({ doctype: doctype, limit_page_length: 0 }, o));
const toast = (m, ind) => frappe.show_alert({ message: m, indicator: ind || 'green' }, 5);
const num = (v) => { let s = String(v == null ? '' : v).trim().replace(/\s/g, ''); if (!s) return 0; if (s.indexOf(',') >= 0 && s.indexOf('.') < 0) s = s.replace(',', '.'); else s = s.replace(/,/g, ''); const n = parseFloat(s); return isNaN(n) ? 0 : n; };
const LINEAS = ['PROY-SA', 'PROY-PU', 'OPE', 'ING', 'FAB', 'INV'];
// Línea de negocio y modalidad (MS-GG-PO-13): la clave interna de parámetros (PROY-SA, ING…) se deriva de las dos
const LNEGS = ['Proyectos y operación de plantas', 'Ingeniería', 'Fabricación metalmecánica', 'Investigaciones metalúrgicas'];
const MODS = ['Suma alzada', 'Precios unitarios', 'Por período'];
const LNEG_CODE = { 'Proyectos y operación de plantas': 'PROY', 'Ingeniería': 'ING', 'Fabricación metalmecánica': 'FAB', 'Investigaciones metalúrgicas': 'INV' };
const LNEG_DE = { 'PROY-SA': LNEGS[0], 'PROY-PU': LNEGS[0], 'OPE': LNEGS[0], 'ING': LNEGS[1], 'FAB': LNEGS[2], 'INV': LNEGS[3] };
const MOD_DE = { 'PROY-SA': 'Suma alzada', 'PROY-PU': 'Precios unitarios', 'OPE': 'Por período' };
function syncLinea(desdePantalla) {
  if (!D) return;
  if (!D.linea_negocio) { D.linea_negocio = LNEG_DE[D.linea] || ''; if (!D.modalidad) D.modalidad = MOD_DE[D.linea] || 'Suma alzada'; return; }
  if (!desdePantalla) return;
  const c = LNEG_CODE[D.linea_negocio];
  if (c === 'PROY') { D.linea = D.modalidad === 'Precios unitarios' ? 'PROY-PU' : (D.modalidad === 'Por período' ? 'OPE' : 'PROY-SA'); D.tipo_proyecto = D.modalidad === 'Por período' ? 'OPE' : 'EPC'; }
  else if (c) { D.linea = c; D.tipo_proyecto = c; }
}
// Operación de plantas: una fase por mes del plazo (M01, M02…), además de GG
function syncMeses() {
  return; // A-01: Operación de plantas ya no se presupuesta por meses (fases OPE-01…09)
  D.fases = D.fases || [];
  const n = Math.min(60, Math.max(1, Math.round(N(D.plazo_meses) || 1)));
  const usadas = new Set([].concat((D.partidas || []).map((p) => p.fase), (D.sin_apu || []).map((s) => s.fase)));
  D.fases = D.fases.filter((f) => { const m = /^M(\d\d)$/.exec(f.codigo || ''); return !m || +m[1] <= n || usadas.has(f.codigo); });
  for (let k = 1; k <= n; k++) {
    const cod = 'M' + String(k).padStart(2, '0');
    if (!D.fases.some((f) => f.codigo === cod)) { const row = { codigo: cod, nombre: 'Mes ' + String(k).padStart(2, '0'), ambito: 'MADRE' }; const g = D.fases.findIndex((x) => MS_ESG(x.codigo)); if (g >= 0) D.fases.splice(g, 0, row); else D.fases.push(row); }
  }
  if (!D.fases.some((f) => MS_ESG(f.codigo))) D.fases.push({ codigo: 'GG', nombre: 'Gastos generales de obra', ambito: 'MADRE' });
  const mes = (f) => /^M\d\d$/.test(f.codigo || '');
  const madre = (f) => !f.ambito || f.ambito === 'MADRE';
  D.fases = [].concat(D.fases.filter((f) => madre(f) && !mes(f) && !MS_ESG(f.codigo)), D.fases.filter(mes).sort((x, y) => x.codigo.localeCompare(y.codigo)), D.fases.filter((f) => !madre(f)), D.fases.filter((f) => MS_ESG(f.codigo)));
  D.fases.forEach((f, i) => { f.idx = i + 1; });
}

const LN = { 'PROY-SA': 'Proyecto · suma alzada', 'PROY-PU': 'Proyecto · precios unitarios', 'OPE': 'Operación de plantas · tarifa mensual', 'FAB': 'Fabricación', 'ING': 'Ingeniería', 'INV': 'Investigación' };
const COTS = ['MADRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'];
const isAdmin = () => frappe.user.has_role('System Manager');

const S = { view: 'bandeja', filtro: 'elab', sel: null, tab: 'resumen', partida: null, pq: '', rq: '', rf: 'todos', aq: '', W: null, wstep: 1 };
let PROPS = [], D = null, BASE = null, PP = null, CAT = {}, dirty = false, FASES = [], CLIS = [], META_OK = false, calcTimer = null, busy = false;
try { const o = sessionStorage.getItem('ot_open'); if (o) { sessionStorage.removeItem('ot_open'); const j = JSON.parse(o); if (j.name) { S.view = 'editor'; S.sel = j.name; S.tab = j.tab || 'resumen'; S.partida = j.partida || null; } else if (j.nueva) { S.view = 'bandeja'; S.W = null; S.estadoNueva = j.estado || 'En presupuesto'; } } } catch (e) { /* sin estado guardado */ }

async function ensureMeta() { if (!META_OK) { await frappe.model.with_doctype('Propuesta'); META_OK = true; } }
async function loadProps() {
  PROPS = await list('Propuesta', { fields: ['name', 'expediente', 'revision', 'asunto', 'alcance', 'cliente', 'linea', 'precio_final', 'costo_proyecto', 'errores', 'por_revisar', 'estado_propuesta', 'estado_comercial', 'docstatus', 'modified', 'ot_asignada', 'utilidad_va', 'tipo_proyecto', 'responsable_ot', 'fecha_limite_ot', 'solicitado_por', 'codigo_comercial', 'revision_anterior', 'revision_siguiente', 'motivo_cliente'], order_by: 'modified desc' });
  try { (await list('Project', { fields: ['name', 'project_name'], filters: [['metasil_tipo_ot', 'in', ['Madre', 'Hija']]] })).forEach((x) => { OTN[x.name] = x.project_name; }); } catch (e) { /* sin acceso a proyectos */ }
  await loadLineas();
}
const OTN = {};
const otDe = (p) => p.ot_asignada ? (OTN[p.ot_asignada] || p.ot_asignada) : '';
async function params() { if (!PP) PP = await ms_parametros(); return PP; }
async function catalogo(codes) {
  const miss = codes.filter((c) => c && !(c in CAT));
  if (miss.length) { const c2 = await ms_catalogo(miss); miss.forEach((c) => { CAT[c] = c2[c] || null; }); }
  const cat = {}; codes.forEach((c) => { if (CAT[c]) cat[c] = CAT[c]; }); return cat;
}
async function calc() {
  if (!D || D.docstatus !== 0) return;
  syncLinea(false); syncMeses();
  await ensureMeta();
  const P = await params();
  const codes = [...new Set([].concat((D.apu || []).map((x) => x.recurso), (D.sin_apu || []).map((x) => x.recurso), (D.recursos || []).map((x) => x.recurso)).filter(Boolean))];
  const cat = await catalogo(codes);
  autoCantidades(cat);
  metasilCalc(D, cat, P); if (((D).__tope_rech || []).length) frappe.msgprint({ title: 'HH sobre el tope del escalafón', indicator: 'red', message: 'No se puede asignar una HH mayor a la tarifa del escalafón para ese puesto. Se dejó la tarifa vigente en:<br>' + (D).__tope_rech.map(z => '· ' + z.recurso + ' (' + (z.regimen || '') + '): ' + z.intento.toFixed(2) + ' → tope ' + z.tope.toFixed(2)).join('<br>') + '<br><br>Si el puesto requiere más, RRHH debe revisar su nivel en el escalafón.' });
  MS_TABLAS_NUEVAS.forEach((t) => {
    const meta = frappe.get_meta(frappe.meta.get_docfield('Propuesta', t).options);
    const campos = meta.fields.map((f) => f.fieldname);
    D[t] = (D[t] || []).map((r) => { const o = {}; campos.forEach((c) => { if (r[c] !== undefined) o[c] = r[c]; }); return o; });
  });
  ['partidas', 'apu', 'sin_apu', 'proporcionales'].forEach((t) => (D[t] || []).forEach((r) => MS_PRIV.forEach((k) => delete r[k])));
  delete D._matriz;
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }
async function openDoc(name) {
  D = clone(await call('frappe.client.get', { doctype: 'Propuesta', name: name })); BASE = clone(D);
  (D.items || []).forEach((i) => { if (i.modo === 'OT hija') i.modo = 'Presupuesto hijo'; });
  dirty = false; S.sel = name;
}
// ---------- 2026-11-11 · trabajo en equipo: guardar solo lo que cambió cada usuario y combinarlo con lo que guardaron los demás ----------
const FU_SYS = new Set(['name', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx', 'parent', 'parentfield', 'parenttype', 'doctype', '__last_sync_on', '__unsaved', '__islocal', '__onload']);
const FU_TABLA_CALC = new Set(['cuadro', 'linea_base', 'controles']);
const FU_CALC = {
  __head: ['absorcion', 'absorcion_corporativa', 'absorcion_hijas', 'absorcion_linea_madre', 'absorcion_recuperada', 'cd_cliente', 'cd_sin_pase', 'contingencia', 'contingencia_aplicada', 'contingencia_min', 'control_meta_venta', 'costo_base', 'costo_directo', 'costo_max', 'costo_proyecto', 'costo_va', 'diferencia_redondeo', 'distancia', 'divisor', 'errores', 'estado_propuesta', 'factor_venta', 'gg_cliente', 'gg_meta', 'gg_obra', 'igv_monto', 'margen_hijas', 'pase_directo_total', 'pct_proporcionales', 'piso', 'por_revisar', 'precio_calculado', 'precio_con_igv', 'precio_final', 'precio_sin_igv', 'proporcionales_monto', 'redondeo_pct', 'resultado', 'tarifa_mensual', 'tasa_absorcion', 'total_diluir', 'total_lb_hijas', 'total_lb_madre', 'utilidad_consolidada', 'utilidad_madre', 'utilidad_max', 'utilidad_min', 'utilidad_objetivo', 'utilidad_va', 'utilidad_venta', 'venta_a'],
  apu: ['control', 'cotizacion', 'denominacion', 'fase', 'importe', 'importe_madre', 'parcial_mo', 'parcial_unitario', 'partida', 'partida_madre', 'precio', 'regimen', 'und'],
  partidas: ['control', 'costo_madre', 'factor_ajuste', 'factor_interno', 'mo_unitaria', 'parcial', 'precio_unitario', 'pu_calculado', 'pu_venta'],
  sin_apu: ['control', 'denominacion', 'importe', 'importe_madre', 'partida', 'partida_madre', 'precio', 'regimen', 'und'],
  cotizaciones: ['absorcion_linea', 'costo', 'costo_apu', 'costo_sin_apu', 'en_rango', 'estado', 'factor_apu', 'factor_sin_apu', 'margen', 'partida_madre', 'precio_interno', 'tasa_linea', 'utilidad_aplicada'],
  proporcionales: ['pct_precio'],
  recursos: ['alerta', 'denominacion', 'desviacion', 'estado_catalogo', 'estado_precio', 'fecha_ref', 'fuente', 'importe', 'partida', 'precio_ref', 'precio_usado', 'und', 'usos']
};
const FU_CSET = {}; Object.keys(FU_CALC).forEach((k) => { FU_CSET[k] = new Set(FU_CALC[k]); });
const fuEsCalc = (t, f) => f.charAt(0) === '_' || FU_SYS.has(f) || !!(FU_CSET[t] && FU_CSET[t].has(f));
const fuNorm = (v) => { if (v === null || v === undefined || v === '') return ''; if (typeof v === 'number') return String(+v.toFixed(9)); if (typeof v === 'string' && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v.trim())) return String(+(+v).toFixed(9)); if (typeof v === 'object') return JSON.stringify(v); return String(v); };
const fuIgual = (a, b) => fuNorm(a) === fuNorm(b);
const fuClave = (t, r) => t === 'recursos' ? 'K:' + (r.recurso || '') + '|' + (r.regimen || '') : (r.name ? 'N:' + r.name : '');
const fuEtiq = (t, r) => r ? (r.clave || r.recurso || r.codigo || r.cotizacion || r.concepto || r.descripcion || r.name || '') : '';
const FU_NOMT = { partidas: 'Partidas', apu: 'APU', sin_apu: 'Costos sin APU', recursos: 'Recursos', cotizaciones: 'Presupuestos hijos', fases: 'Fases', items: 'Ítems', proporcionales: 'Costos proporcionales', documentos_cliente: 'Documentos del cliente', __head: 'Cabecera' };

function fusionar(base, mine, srv) {
  const out = clone(srv); const choques = []; let nMios = 0;
  Object.keys(mine).forEach((k) => {
    const v = mine[k]; if (Array.isArray(v) || fuEsCalc('__head', k)) return;
    if (fuIgual(v, base[k])) return;
    nMios++;
    if (!fuIgual(srv[k], base[k]) && !fuIgual(srv[k], v)) choques.push({ t: '__head', fila: '', campo: k });
    out[k] = v;
  });
  const tablas = new Set(Object.keys(mine).filter((k) => Array.isArray(mine[k])).concat(Object.keys(srv).filter((k) => Array.isArray(srv[k]))));
  tablas.forEach((t) => {
    if (FU_TABLA_CALC.has(t) || t.charAt(0) === '_') return;
    const B = base[t] || [], M = mine[t] || [], S = out[t] || (out[t] = []);
    const bMap = {}; B.forEach((r) => { const k = fuClave(t, r); if (k) bMap[k] = r; });
    const mKeys = new Set(M.map((r) => fuClave(t, r)).filter(Boolean));
    const sIdx = () => { const m = {}; S.forEach((r, i) => { const k = fuClave(t, r); if (k) m[k] = i; }); return m; };
    Object.keys(bMap).forEach((k) => {
      if (mKeys.has(k)) return;
      const ix = sIdx()[k]; if (ix === undefined) return;
      const cambiada = Object.keys(S[ix]).some((f) => !fuEsCalc(t, f) && !fuIgual(S[ix][f], bMap[k][f]));
      if (cambiada) choques.push({ t: t, fila: fuEtiq(t, S[ix]), campo: '(fila borrada por ti y cambiada por otro)' });
      S.splice(ix, 1); nMios++;
    });
    M.forEach((r) => {
      const k = fuClave(t, r); const b = k ? bMap[k] : null;
      if (b) {
        const campos = Object.keys(r).filter((f) => !fuEsCalc(t, f) && !fuIgual(r[f], b[f]));
        if (!campos.length) return;
        const ix = sIdx()[k];
        if (ix === undefined) { choques.push({ t: t, fila: fuEtiq(t, r), campo: '(otro usuario borró esta fila; tu cambio no se aplicó)' }); return; }
        campos.forEach((f) => { if (!fuIgual(S[ix][f], b[f]) && !fuIgual(S[ix][f], r[f])) choques.push({ t: t, fila: fuEtiq(t, r), campo: f }); S[ix][f] = r[f]; });
        nMios++;
      } else {
        if (t === 'recursos') { const ix = sIdx()[k]; if (ix !== undefined) { ['precio_declarado', 'sustento'].forEach((f) => { if (!fuIgual(r[f], '')) S[ix][f] = r[f]; }); return; } }
        const o = {}; Object.keys(r).forEach((f) => { if (!FU_SYS.has(f) && f.charAt(0) !== '_') o[f] = r[f]; });
        S.push(o); nMios++;
      }
    });
    S.forEach((r, i) => { r.idx = i + 1; });
  });
  return { doc: out, choques: choques, nMios: nMios };
}

const fuEsChoque = (e) => /TimestampMismatch|modificado despu|modified after|ha sido modificado/i.test(String((e && (e.exc_type || e.message)) || '') + ' ' + JSON.stringify((e && (e._server_messages || e.exc)) || ''));
async function guardarFusion() {
  for (let intento = 0; intento < 4; intento++) {
    const srv = await call('frappe.client.get', { doctype: 'Propuesta', name: D.name });
    if (!BASE || srv.modified === BASE.modified) {
      try { return await call('frappe.client.save', { doc: D }); } catch (e) { if (!fuEsChoque(e)) throw e; continue; }
    }
    if (srv.docstatus !== 0) throw new Error('Otro usuario validó o anuló esta propuesta mientras editabas. Tus cambios no se guardaron: recarga la propuesta.');
    const res = fusionar(BASE, D, srv);
    D = res.doc; BASE = clone(srv);
    await calc();
    try {
      const r = await call('frappe.client.save', { doc: D });
      const quien = srv.modified_by && srv.modified_by !== frappe.session.user ? (frappe.user.full_name(srv.modified_by) || srv.modified_by) : 'otra sesión tuya';
      if (res.choques.length) {
        frappe.msgprint({ title: 'Se combinaron tus cambios con los de ' + esc(quien), indicator: 'orange', message: 'Mientras editabas, ' + esc(quien) + ' guardó cambios en esta propuesta. Se juntaron con los tuyos y se recalculó el META.<br><br>En estos puntos ambos cambiaron lo mismo; quedó <b>tu</b> valor:<br>' + res.choques.slice(0, 25).map((c) => '· ' + esc(FU_NOMT[c.t] || c.t) + (c.fila ? ' ' + esc(c.fila) : '') + ' — ' + esc(c.campo)).join('<br>') + (res.choques.length > 25 ? '<br>… y ' + (res.choques.length - 25) + ' más' : '') });
      } else {
        toast('Se combinaron tus cambios con los de ' + quien);
      }
      return r;
    } catch (e) { if (!fuEsChoque(e)) throw e; }
  }
  throw new Error('Varios usuarios están guardando a la vez. Espera unos segundos y vuelve a guardar.');
}

// ---------- 2026-11-11 · presencia: quién más está en la propuesta y si alguien guardó ----------
let PRES_ID = null, PRES_INFO = null;
function presenciaPintar(info) {
  PRES_INFO = info;
  let el = R.getElementById('ot-pres');
  if (!info || (!info.otros.length && !info.cambio)) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'ot-pres';
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;top:64px;right:20px;z-index:60;max-width:420px;background:#FDF0DD;color:#5A3407;border:1px solid #F1C88D;border-radius:10px;padding:10px 12px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.12)';
    el.addEventListener('click', async (e) => { const b = e.target.closest('[data-pres]'); if (!b) return; if (b.dataset.pres === 'act') await presenciaActualizar(); else el.remove(); });
    R.appendChild(el);
  }
  const hh = (t) => t ? String(t).slice(11, 16) : '';
  let h = '';
  if (info.otros.length) h += '<div><b>También en esta propuesta:</b> ' + info.otros.map((o) => esc(o.nombre || o.usuario) + ' <span style="opacity:.75">(desde ' + hh(o.desde) + ')</span>').join(', ') + '. Cada uno guarda solo lo suyo; el ERP junta los cambios.</div>';
  if (info.cambio) h += '<div style="margin-top:' + (info.otros.length ? '6px' : '0') + '"><b>' + esc(info.quien) + '</b> guardó cambios a las ' + hh(info.cuando) + '. ' + '<button data-pres="act" style="margin-left:4px;border:1px solid #C98A2E;background:#fff;border-radius:6px;padding:2px 8px;cursor:pointer;font:inherit">' + (dirty ? 'Guardar lo mío y ver sus cambios' : 'Ver sus cambios') + '</button></div>';
  h += '<button data-pres="x" aria-label="Cerrar aviso" style="position:absolute;top:4px;right:6px;border:0;background:none;cursor:pointer;font-size:15px;color:#8A4B0B">×</button>';
  el.innerHTML = h;
}
async function presenciaActualizar() {
  if (!D) return;
  if (dirty) { if ((await guardar(false)) === false) return; } else { await openDoc(D.name); }
  presenciaPintar(PRES_INFO ? { otros: PRES_INFO.otros, cambio: false } : null);
  await render();
}
async function presenciaTick() {
  if (!host.isConnected) { clearInterval(window.__otPres); return; }
  if (!D || S.view !== 'editor' || D.docstatus !== 0) { presenciaPintar(null); return; }
  try {
    const me = frappe.session.user, id = D.name + '::' + me, ahora = frappe.datetime.now_datetime();
    if (PRES_ID !== id) {
      const ya = await call('frappe.client.get_list', { doctype: 'Edicion Activa', filters: { name: id }, fields: ['name'], limit_page_length: 1 });
      if (!ya.length) await call('frappe.client.insert', { doc: { doctype: 'Edicion Activa', __newname: id, propuesta: D.name, usuario: me, nombre: frappe.session.user_fullname || me, desde: ahora, ultimo_latido: ahora } });
      else await call('frappe.client.set_value', { doctype: 'Edicion Activa', name: id, fieldname: { desde: ahora, ultimo_latido: ahora } });
      PRES_ID = id;
    } else {
      await call('frappe.client.set_value', { doctype: 'Edicion Activa', name: id, fieldname: { ultimo_latido: ahora } });
    }
    const corte = moment(ahora).subtract(70, 'seconds').format('YYYY-MM-DD HH:mm:ss');
    const otros = await call('frappe.client.get_list', { doctype: 'Edicion Activa', filters: [['propuesta', '=', D.name], ['usuario', '!=', me], ['ultimo_latido', '>=', corte]], fields: ['usuario', 'nombre', 'desde'], limit_page_length: 20 });
    const v = await call('frappe.client.get_value', { doctype: 'Propuesta', filters: { name: D.name }, fieldname: ['modified', 'modified_by'] });
    const cambio = !!(BASE && v && v.modified && v.modified !== BASE.modified && !busy);
    const quien = v && v.modified_by ? (v.modified_by === me ? 'Otra sesión tuya' : (frappe.user.full_name(v.modified_by) || v.modified_by)) : 'Otro usuario';
    presenciaPintar({ otros: otros, cambio: cambio, quien: quien, cuando: v && v.modified });
  } catch (e) { console.warn('presencia', e); }
}
clearInterval(window.__otPres); window.__otPres = setInterval(presenciaTick, 20000); setTimeout(presenciaTick, 3000);

async function guardar(silencioso) {
  if (!D || D.docstatus !== 0) return;
  D.apu = (D.apu || []).filter((r) => r.recurso); D.sin_apu = (D.sin_apu || []).filter((r) => r.recurso); D.proporcionales = (D.proporcionales || []).filter((r) => r.concepto);
  const faltan = [];
  (D.partidas || []).forEach((r) => { const f = [!r.clave && 'clave', !r.fase && 'fase', !r.cotizacion && 'cotización'].filter(Boolean); if (f.length) faltan.push('Partida ' + (r.clave || '(sin clave)') + ': falta ' + f.join(', ')); });
  (D.sin_apu || []).forEach((r) => { const f = [!r.fase && 'fase', !r.cotizacion && 'cotización'].filter(Boolean); if (f.length) faltan.push('Costo sin APU ' + r.recurso + ': falta ' + f.join(', ')); });
  (D.fases || []).forEach((r) => { if (!r.codigo || !r.nombre) faltan.push('Fase ' + (r.codigo || '(sin código)') + ': falta ' + (!r.codigo ? 'código' : 'nombre')); });
  (D.cotizaciones || []).forEach((r) => { if (!r.cotizacion) faltan.push('Hay una cotización sin código (MADRE, H1…)'); });
  if (faltan.length) { frappe.msgprint({ title: 'No se guardó', indicator: 'orange', message: 'Corrige esto primero:<br>' + faltan.slice(0, 20).map(esc).join('<br>') }); return false; }
  busy = true;
  try {
    codHijas(D);
    await calc();
    const r = await guardarFusion(); D = clone(r); BASE = clone(D); (D.items || []).forEach((i) => { if (i.modo === 'OT hija') i.modo = 'Presupuesto hijo'; }); dirty = false;
    if (!silencioso) toast('Guardado · precio ' + D.moneda + ' ' + fmt(D.precio_final) + ' · ' + (D.errores || 0) + ' errores');
    await loadProps();
  } finally { busy = false; }
}
function confirmar(msg) { return new Promise((res) => frappe.confirm(msg, () => res(true), () => res(false))); }
async function salirSiSucio() {
  if (!dirty) return true;
  return confirmar('Hay cambios sin guardar en ' + esc(D.name) + '. ¿Salir sin guardar?');
}

// ---------- marco ----------
function nav() {
  const b = (v, ico, txt, extra) => '<button data-go="' + v + '"' + (S.view === v ? ' aria-current="page"' : '') + '>' + ico + esc(txt) + (extra || '') + '</button>';
  const I = (d) => '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' + d + '</svg>';
  return '<nav class="nav" aria-label="Menú de Oficina Técnica">' +
    '<div class="brand"><div class="logo">M</div><div><b>METASIL ERP</b><small>Oficina Técnica</small></div></div>' +
    '<span class="navh">Propuestas</span>' +
    b('bandeja', I('<path d="M4 6h16M4 12h16M4 18h10"/>'), 'Bandeja de propuestas') +
    (D ? b('editor', I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 3v18"/>'), D.name.length > 22 ? D.name.slice(0, 22) + '…' : D.name, dirty ? ' <span class="badge" style="background:#8A4B0B">sin guardar</span>' : '') : '') +
    '<span class="navh">Gerencias de línea</span>' +
    b('lineas', I('<path d="M5 12l4 4L19 6"/>'), 'Aprobaciones de línea', NLIN ? ' <span class="badge">' + NLIN + '</span>' : '') +
    '<span class="navh">Catálogo</span>' +
    b('altas', I('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8v6M8 11h6"/>'), 'Altas de recursos') +
    b('biblioteca', I('<path d="M4 5h4v14H4zM10 5h4v14h-4zM16 6l3.5-1 3 13.5-3.5 1z"/>'), 'Biblioteca de APU') +
    b('parametros', I('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'), 'Parámetros') +
    '<span class="navh">Otros módulos</span>' +
    '<a class="soft" data-ws="Comercial">Comercial</a>' +
    '<a class="soft" data-list="Presupuesto META">OT y Presupuesto META</a>' +
    '</nav>';
}
let focusKey = null;

// ---------- 2026-11-11 · explicación de cada columna (tooltip en el título + «¿Qué es cada columna?») ----------
const AYUDA = {
  partidas: { 'Clave': 'Código interno único de la partida (P001, P002…). Une la partida con sus APU.', 'Cot.': 'Quién la ejecuta: MADRE o un presupuesto hijo (H1, H2…).', 'Ítem': 'Entregable de la madre al que pertenece. 00 = toda la orden de trabajo.', 'Fase': 'Fase del META donde se controla el costo (por ejemplo PROY-04 Construcción).', 'Código cliente': 'Código de la partida en el presupuesto del cliente (ej. 01.01.01). Sin código no sale en el cuadro de precios.', 'Descripción': 'Descripción de la partida como sale en el presupuesto.', 'Und': 'Unidad de medida de la partida (m3, m2, kg, GLB…).', 'Metrado': 'Cantidad de la partida en su unidad. Parcial = metrado × precio unitario.', 'Pase directo': 'Marcar si el costo pasa al cliente sin absorción, contingencia ni utilidad (reembolsables). No sube con el factor de venta.', 'P.U. META': 'Costo unitario que sale del APU, sin margen.', 'Parcial META': 'Metrado × P.U. META: costo de la partida.', 'P.U. VENTA': 'Precio unitario para el cliente: el P.U. META con la absorción y la contingencia diluidas (factor de venta).', 'APU': 'Abre el análisis de precio unitario de la partida.', 'Control': 'Alerta de la fila (falta código, fase no declarada, etc.).' },
  apu: { 'Código del recurso': 'Código del catálogo (mano de obra, material, equipo, subcontrato). La lupa lo busca.', 'Cuadrilla': 'Para mano de obra y equipo: número de personas o equipos. Si la partida tiene rendimiento, la cantidad se calcula sola = cuadrilla × jornada ÷ rendimiento. En materiales va 0.', 'Cantidad': 'Cuánto recurso entra por cada unidad de la partida (HH por m3, kg por m3…). Si la «Und origen» es %MO, es el porcentaje sobre la mano de obra de este APU.', 'Und origen': 'Unidad en que viene el dato. %MO = porcentaje de la mano de obra del mismo APU (herramientas, consumibles): 3 con %MO es el 3 % de la MO. Vacío = la unidad del catálogo.', 'Recurso': 'Nombre del recurso en el catálogo.', 'Und': 'Unidad del recurso en el catálogo.', 'Precio maestro': 'Precio de referencia del catálogo o tarifa del escalafón.', 'Precio usado': 'Precio que entra al cálculo: el maestro, o el declarado en «Recursos y precios».', 'Parcial': 'Cantidad × precio usado, por unidad de la partida.', 'De MO': 'Parte del parcial que es mano de obra; es la base de los %MO.', 'Rég.': 'Régimen de la mano de obra: CC construcción civil, RG régimen general.', 'Control': 'Alerta de la fila (sin precio, código inexistente, etc.).' },
  sinapu: { 'Cot.': 'MADRE o el presupuesto hijo que asume el costo.', 'Ítem': 'Entregable de la madre. 00 = toda la orden de trabajo.', 'Fase': 'Fase del META. GG o la fase de gestión de la línea = gastos generales.', 'Rubro': 'Nombre libre para agrupar (Residente, Camioneta, Oficina…).', 'Código del recurso': 'Código del catálogo del personal, equipo o servicio.', 'Cantidad': 'Cuántas personas, equipos o unidades.', 'Meses': 'Duración en meses. Vacío = pago único. Con «Dep. plazo» se toma sola del plazo de la propuesta.', 'Dep. plazo': 'Marcar si dura toda la obra: los meses = plazo y, si la unidad es HH o HM, horas del mes = jornada × días de trabajo por mes.', 'Pase dir.': 'Pasa al cliente sin absorción, contingencia ni utilidad.', 'Precio declarado': 'Solo si no se usa el precio del catálogo. Necesita sustento. En mano de obra no puede superar el escalafón.', 'Código cliente': 'Para costos directos sin APU que van al cuadro de precios del cliente.', 'Descripción cliente': 'Cómo aparece ese costo en el presupuesto del cliente.', 'Sustento': 'Cotización, correo o vía de costeo que respalda el precio declarado.', 'Recurso': 'Nombre del recurso en el catálogo.', 'Und': 'Unidad del recurso (HH, HM, MES, GLB…).', 'Precio': 'Precio usado: catálogo, escalafón o declarado.', 'Importe': 'Cantidad × meses × (horas del mes si es HH o HM) × precio.', 'Control': 'Alerta de la fila (duración distinta del plazo, sin sustento, etc.).' },
  recursos: { 'Precio declarado': 'Precio distinto al de referencia, solo para esta propuesta.', 'Sustento': 'Por qué se declara ese precio (cotización, correo…).', 'Código': 'Código del catálogo.', 'Rég.': 'Régimen de mano de obra (CC o RG); un recurso puede aparecer una vez por régimen.', 'Denominación': 'Nombre del recurso en el catálogo.', 'Und': 'Unidad del catálogo.', 'Precio ref.': 'Precio de referencia: catálogo, tarifario o escalafón.', 'Fuente': 'De dónde sale la referencia.', 'Precio usado': 'El que entra a la propuesta: el declarado si hay, si no la referencia.', 'Desvío': 'Diferencia del precio usado frente a la referencia. Más de 15 % se marca para revisar.', 'Importe': 'Total de ese recurso en toda la propuesta.', 'Alerta': 'Qué revisar del recurso.' },
  estructura: { 'Código': 'Código de la fase o del ítem.', 'Nombre': 'Nombre que tendrá en esta propuesta y en su OT.', 'Entregable': 'Qué se entrega en ese ítem.', 'TAG': 'Identificación del equipo o entregable en el proyecto del cliente.', 'Cotización': 'MADRE o código del presupuesto hijo (H1, H2…).', 'Alcance': 'Qué hace ese presupuesto.', 'Línea': 'Línea que lo ejecuta (PROY, FAB, ING, INV).', 'Régimen': 'Régimen de la mano de obra: CC construcción civil, RG régimen general.', 'Jornada h/día': 'Horas de trabajo por día de ese presupuesto; vacío = la jornada de la madre.', 'Utilidad %': 'Utilidad interna del hijo; vacío = el máximo de su línea.', 'F-05 firma': 'Conformidad manual de la jefatura de la línea (formato F-05).', 'F-05 fecha': 'Fecha de esa conformidad.', 'Costo': 'Costo del presupuesto (APU + costos sin APU).', 'Precio interno': 'Lo que el hijo cobra a la madre: costo ÷ (1 − absorción de su línea − utilidad).', 'Estado': 'Situación del hijo (pendiente, conforme…).', 'En rango': 'Si la utilidad está dentro del rango de su línea.' },
  hijas: { 'Código': 'Código del ítem.', 'Entregable': 'Qué se entrega.', 'TAG': 'Identificación en el proyecto del cliente.', 'Fase de la madre': 'Fase de la madre donde entra el precio interno del hijo.', 'Clase': 'Tipo de entregable.', 'Cómo se ejecuta': 'Ejecución propia de la madre o presupuesto hijo de otra línea.', 'Presupuesto hijo': 'Código del hijo que lo ejecuta.', 'Hijo': 'Código del presupuesto hijo (H1, H2…).', 'Línea': 'Línea que lo ejecuta.', 'Alcance': 'Qué hace ese hijo.', 'Ítem · fase del madre': 'Dónde aparece el hijo dentro del META de la madre.', 'Estructura del hijo': 'Fases propias del hijo.', 'Jornada h/día': 'Horas por día del hijo.', 'Costo': 'Costo del hijo.', 'Utilidad %': 'Utilidad interna del hijo.', 'Rango de la línea': 'Utilidad mínima y máxima permitidas para su línea.', 'Margen': 'Utilidad del hijo en dinero.', 'Precio interno': 'Lo que el hijo cobra a la madre.', 'Aprobación': 'Estado de la aprobación de la gerencia de su línea.' },
  resumen: { 'Concepto': 'Carta fianza o póliza cuyo costo depende del precio.', 'Partida': 'Partida de gastos generales donde se carga.', '% garantizado': 'Porcentaje del precio con IGV que se garantiza.', 'Tasa anual %': 'Tasa que cobra el banco o la aseguradora por año.', 'Meses': 'Meses de vigencia.', '% del precio': 'Costo resultante como porcentaje del precio sin IGV.' }
};
function ayudaColumnas(m) {
  if (S.view !== 'editor' || !m) return;
  const A = AYUDA[S.tab]; if (!A) return;
  const usados = []; const cuenta = new Map();
  m.querySelectorAll('table thead th').forEach((th) => { const k = th.textContent.trim(); if (!A[k]) return; const tw = th.closest('.tw'); if (tw) cuenta.set(tw, (cuenta.get(tw) || 0) + 1); th.title = A[k]; th.style.textDecoration = 'underline dotted'; th.style.textUnderlineOffset = '3px'; th.style.cursor = 'help'; if (usados.indexOf(k) < 0) usados.push(k); });
  if (!usados.length) return;
  let first = null, mx = 0; cuenta.forEach((n, tw) => { if (n > mx) { mx = n; first = tw; } }); if (!first || !first.parentNode) return;
  const d = document.createElement('details'); d.className = 'ayuda-col';
  d.style.cssText = 'margin:4px 0 10px;font-size:13px;background:#F6F8FB;border:1px solid #DDE1E6;border-radius:8px;padding:8px 12px';
  d.innerHTML = '<summary style="cursor:pointer;color:#164A84;font-weight:600">¿Qué es cada columna?</summary><dl style="display:grid;grid-template-columns:minmax(110px,max-content) minmax(0,1fr);gap:4px 14px;margin:8px 0 2px">' + usados.map((k) => '<dt style="font-weight:600">' + esc(k) + '</dt><dd style="margin:0">' + esc(A[k]) + '</dd>').join('') + '</dl>';
  if (S.ayudaCol) d.open = true;
  d.addEventListener('toggle', () => { S.ayudaCol = d.open; });
  first.parentNode.insertBefore(d, first);
}

async function render() {
  const ae = R.activeElement;
  if (!focusKey && ae && ae.dataset && ae.dataset.t) focusKey = { t: ae.dataset.t, i: ae.dataset.i, f: ae.dataset.f, s: ae.selectionStart };
  const scroller = R.querySelector('.tw.main-grid'); const sTop = scroller ? scroller.scrollTop : 0;
  const pl = R.querySelector('.plist'); const pTop = pl ? pl.scrollTop : 0;
  host.innerHTML = '<div class="app">' + nav() + '<main class="main" id="ot-main"><div class="load">Cargando…</div></main></div>';
  const m = R.getElementById('ot-main');
  try {
    const f = { bandeja: vBandeja, nueva: vBandeja, editor: vEditor, altas: vAltas, biblioteca: vBiblioteca, parametros: vParametros, lineas: vLineas }[S.view];
    m.innerHTML = await f(); if (S.view === 'altas') afterAltas(); try { ayudaColumnas(m); } catch (e) { console.warn('ayuda', e); }
  } catch (e) {
    console.error(e);
    m.innerHTML = '<div class="msg r">No se pudo cargar esta pantalla: ' + esc(e.message || e) + '</div>';
  }
  const sc = R.querySelector('.tw.main-grid'); if (sc) sc.scrollTop = sTop;
  const pl2 = R.querySelector('.plist'); if (pl2) pl2.scrollTop = pTop;
  if (focusKey) {
    const el = R.querySelector('[data-t="' + focusKey.t + '"][data-i="' + focusKey.i + '"][data-f="' + focusKey.f + '"]');
    if (el) { el.focus(); try { if (focusKey.s != null && el.setSelectionRange) el.setSelectionRange(focusKey.s, focusKey.s); } catch (e) { /* no aplica */ } }
    focusKey = null;
  }
}
const go = async (v, extra) => { Object.assign(S, extra || {}); S.view = v; await render(); };

// ---------- 1 · Bandeja ----------
async function vBandeja() {
  await loadProps();
  const elab = PROPS.filter((p) => p.docstatus === 0), err = elab.filter((p) => N(p.errores) > 0), val = PROPS.filter((p) => p.docstatus === 1 && !p.ot_asignada && ['Reemplazada', 'Perdida'].indexOf(p.estado_comercial) < 0);
  let nAltas = 0; try { nAltas = await call('frappe.client.get_count', { doctype: 'Item', filters: { metasil_estado_catalogo: 'Alta solicitada' } }); } catch (e) { nAltas = 0; }
  const sol = PROPS.filter((p) => p.docstatus === 0 && p.estado_comercial === 'Oportunidad'), adj = PROPS.filter((p) => p.docstatus === 1 && p.estado_comercial === 'Ganada' && !p.ot_asignada);
  const F = { sol: sol, elab: elab, val: PROPS.filter((p) => p.docstatus === 1), adj: adj, todas: PROPS.filter((p) => p.docstatus !== 2) }[S.filtro];
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Bandeja</span><h1>Bandeja de propuestas</h1><span class="sub">Aquí se arma el META y el VENTA de cada propuesta: partidas, APU, costos sin APU y precios. Toca una fila para abrirla.</span></div>' +
    '</div>';
  h += '<div class="kpis"><div class="kpi"><span>Solicitudes de Comercial</span><b style="color:#1D5FA8">' + sol.filter((p) => !p.responsable_ot).length + '</b><small>sin aceptar · <a class="lk" data-filtro="sol">ver ' + sol.length + '</a></small></div><div class="kpi"><span>Ganadas sin OT</span><b style="color:#1F7A4D">' + adj.length + '</b><small><a class="lk" data-filtro="adj">pasan a OT y a PMO</a></small></div><div class="kpi"><span>En elaboración</span><b>' + elab.length + '</b><small>borradores</small></div>' +
    '<div class="kpi"><span>Con errores</span><b style="color:#B42318">' + err.length + '</b><small>no se pueden validar</small></div>' +
    '<div class="kpi"><span>Validadas sin OT</span><b>' + val.length + '</b><small>esperan el resultado de Comercial</small></div>' +
    '<div class="kpi"><span>Altas de recursos</span><b style="color:#C2410C">' + fmt(nAltas, 0) + '</b><small><a class="lk" data-go="altas">revisar altas</a></small></div></div>';
  h += '<div class="chips">' + [['sol', 'Solicitudes de Comercial'], ['elab', 'En elaboración'], ['val', 'Validadas'], ['adj', 'Ganadas sin OT'], ['todas', 'Todas']].map((x) => '<button class="chip" data-filtro="' + x[0] + '" aria-pressed="' + (S.filtro === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  h += '<div class="tw"><table><thead><tr><th>Propuesta</th><th>Asunto</th><th>Cliente</th><th>Línea</th><th class="n">META</th><th class="n">VENTA</th><th class="n">Utilidad</th><th>Controles</th><th>Estado</th><th>Modificada</th></tr></thead><tbody>' +
    (F.length ? F.map((p) => {
      const ctl = N(p.errores) > 0 ? '<span class="st rd">' + p.errores + ' errores</span>' : (N(p.por_revisar) > 0 ? '<span class="st am">' + p.por_revisar + ' por revisar</span>' : '<span class="st ok">OK</span>');
      const est = p.docstatus === 1 ? (p.ot_asignada ? '<span class="st gy">En PMO · ' + esc(otDe(p)) + '</span>' : (p.estado_comercial === 'Reemplazada' ? '<span class="st gy">Histórico · el cliente pidió cambios</span>' : p.estado_comercial === 'Ganada' ? '<span class="st ok">Ganada · Comercial la envía a Proyectos</span>' : '<span class="st ok">Validada · ' + esc(p.estado_comercial || '') + '</span>')) : (p.estado_comercial === 'Oportunidad' ? (p.responsable_ot ? '<span class="st bl">Solicitud · ' + esc(p.responsable_ot.split('@')[0]) + '</span>' : '<span class="st am">Solicitud nueva</span>') : '<span class="st am">Borrador</span>');
      return '<tr class="pick" data-open="' + esc(p.name) + '"><td class="mono">' + esc(p.name) + (p.ot_asignada ? '<br><small class="sub">OT: ' + esc(otDe(p)) + '</small>' : '') + '</td><td><b>' + esc(p.asunto || (p.alcance || '').slice(0, 60)) + '</b></td><td>' + esc(p.cliente || '—') + '</td><td>' + esc((p.tipo_proyecto ? (p.tipo_proyecto === 'EPC' ? 'Proyecto' : (p.tipo_proyecto === 'OPE' ? 'Operación' : p.tipo_proyecto)) + ' · ' : '') + p.linea) + (p.fecha_limite_ot && p.docstatus === 0 ? '<br><small class="sub">límite ' + fdate(p.fecha_limite_ot) + '</small>' : '') + '</td><td class="n">' + fmt(p.costo_proyecto) + '</td><td class="n">' + fmt(p.precio_final) + '</td><td class="n">' + pct(p.utilidad_va) + '</td><td>' + ctl + '</td><td>' + est + '</td><td>' + fdate(p.modified) + '</td></tr>';
    }).join('') : '<tr><td colspan="10" class="empty">No hay propuestas en este filtro.</td></tr>') + '</tbody></table></div>';
  return h;
}

// ---------- 2 · Nueva propuesta (paso a paso) ----------
async function datosNueva() {
  if (!FASES.length) FASES = await list('Fase de Ejecucion', { fields: ['name', 'nombre', 'activa', 'aplica_a', 'orden'], filters: { activa: 1 }, order_by: 'name asc' });
  if (!CLIS.length) CLIS = await list('Customer', { fields: ['name', 'metasil_codigo_cliente', 'metasil_unidades'], order_by: 'name asc' });
}
function sugerirExpediente(cli) {
  const yy = String(new Date().getFullYear()).slice(2);
  const c = CLIS.find((x) => x.name === cli); const cod = (c && c.metasil_codigo_cliente) || 'CCC';
  let mx = 0; PROPS.forEach((p) => { const m = /^PE-MS-\d+-(\d{2})-(\d{3})$/.exec(p.expediente || '') || /^PTE-MS-\d*?(\d{2})-(\d{3})$/.exec(p.expediente || ''); /* MS-OTEC-PR-01: PE-MS-CCC-AA-NNN, correlativo anual */ if (m && m[1] === yy) mx = Math.max(mx, +m[2]); });
  return 'PE-MS-' + String(cod).padStart(3, '0') + '-' + yy + '-' + String(mx + 1).padStart(3, '0');
}
async function vNueva() {
  await datosNueva(); if (!PROPS.length) await loadProps();
  if (!S.W) S.W = { expediente: '', revision: 'B', cliente: '', asunto: '', alcance: '', linea: 'PROY-SA', venta: 'EXTERNA', moneda: 'US$', tipo_cambio: '3.75', regimen_mo: 'CC', plazo_meses: '', fecha_corte: frappe.datetime.get_today(), responsable: 'Oficina Técnica', lugar: '', fases: [{ codigo: 'GG', nombre: 'Gastos generales de obra' }], items: [{ codigo: '00', entregable: 'Toda la orden de trabajo, sin atribución a un entregable', tag: '' }], cotizaciones: [{ cotizacion: 'MADRE', alcance: '', linea: '', regimen: '', utilidad_adoptada: '' }], err: [] };
  const W = S.W, st = S.wstep;
  const stp = (n, t) => '<span class="step' + (st === n ? ' on' : (st > n ? ' ok' : '')) + '"><b>' + (st > n ? '✓' : n) + '</b>' + t + '</span>';
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Nueva propuesta</span><h1>Nueva propuesta paso a paso</h1><span class="sub">Cuatro pasos. Al terminar se crea en borrador y pasas a cargar partidas y APU.</span></div></div>';
  h += '<div class="steps">' + stp(1, 'Datos generales') + stp(2, 'Fases e ítems') + stp(3, 'Cotización madre e hijas') + stp(4, 'Revisar y crear') + '</div>';
  const inp = (k, lab, extra) => '<label>' + lab + '<input data-w="' + k + '" value="' + esc(W[k]) + '"' + (W.err.indexOf(k) >= 0 ? ' class="err"' : '') + (extra || '') + '></label>';
  const sel = (k, lab, opts, labels) => '<label>' + lab + '<select data-w="' + k + '">' + opts.map((o, i) => '<option value="' + esc(o) + '"' + (W[k] === o ? ' selected' : '') + '>' + esc(labels ? labels[i] : o) + '</option>').join('') + '</select></label>';
  h += '<div class="box">';
  if (st === 1) {
    h += '<h2>1 · Datos generales</h2><div class="form">' +
      '<label>Cliente<select data-w="cliente"><option value="">— elegir —</option>' + CLIS.map((c) => '<option value="' + esc(c.name) + '"' + (W.cliente === c.name ? ' selected' : '') + '>' + esc(c.name) + (c.metasil_codigo_cliente ? ' · ' + esc(c.metasil_codigo_cliente) : '') + '</option>').join('') + '</select></label>' +
      inp('expediente', 'Código de propuesta * <small>PTE-MS-[cliente][AA]-NNN · <a class="lk" data-act="sugexp">sugerir</a></small>') + inp('revision', 'Revisión *', ' maxlength="2"') + inp('asunto', 'Asunto (título corto)') + '</div>' +
      '<label>Alcance<textarea data-w="alcance">' + esc(W.alcance) + '</textarea></label>' +
      '<div class="form">' + sel('linea', 'Línea y modalidad *', LINEAS, LINEAS.map((l) => l + ' · ' + LN[l])) + sel('venta', 'Venta *', ['EXTERNA', 'INTERNA']) + sel('moneda', 'Moneda *', ['US$', 'S/']) + inp('tipo_cambio', 'Tipo de cambio (S/ por US$) *', ' inputmode="decimal"') +
      sel('regimen_mo', 'Régimen de la mano de obra *', ['CC', 'RG'], ['CC · construcción civil', 'RG · régimen general']) + inp('plazo_meses', 'Plazo (meses) *', ' inputmode="decimal"') + inp('fecha_corte', 'Fecha de corte de precios', ' type="date"') + inp('lugar', 'Lugar de ejecución') + inp('responsable', 'Responsable') + '</div>';
  } else if (st === 2) {
    h += '<h2>2 · Fases (nivel 1 del presupuesto) e ítems</h2><span class="sub">Cada fase lleva el nombre que tendrá en esta propuesta y en su OT. GG (gastos generales de obra) va siempre.</span>' +
      '<table><thead><tr><th style="width:140px">Código</th><th>Nombre de la fase en esta propuesta</th><th style="width:40px"></th></tr></thead><tbody>' +
      W.fases.map((f, i) => '<tr><td class="e"><select class="gi" data-wt="fases" data-wi="' + i + '" data-wf="codigo">' + FASES.map((x) => '<option value="' + esc(x.name) + '"' + (f.codigo === x.name ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></td><td class="e"><input class="gi" data-wt="fases" data-wi="' + i + '" data-wf="nombre" value="' + esc(f.nombre) + '" placeholder="ej.: Obras civiles"></td><td>' + (MS_ESG(f.codigo) ? '' : '<button class="x" data-wdel="fases|' + i + '" aria-label="Quitar fase">×</button>') + '</td></tr>').join('') +
      '</tbody></table><div class="row"><button class="btn" data-act="waddfase">+ Agregar fase</button></div>' +
      '<h2 style="margin-top:10px">Ítems (entregables)</h2><span class="sub">00 = todo el presupuesto, sin atribución. Usa E## para equipos y S## para sistemas.</span>' +
      '<table><thead><tr><th style="width:120px">Código</th><th>Entregable</th><th style="width:160px">TAG</th><th style="width:40px"></th></tr></thead><tbody>' +
      W.items.map((f, i) => '<tr><td class="e"><input class="gi" data-wt="items" data-wi="' + i + '" data-wf="codigo" value="' + esc(f.codigo) + '"></td><td class="e"><input class="gi" data-wt="items" data-wi="' + i + '" data-wf="entregable" value="' + esc(f.entregable) + '"></td><td class="e"><input class="gi" data-wt="items" data-wi="' + i + '" data-wf="tag" value="' + esc(f.tag) + '"></td><td>' + (f.codigo === '00' ? '' : '<button class="x" data-wdel="items|' + i + '" aria-label="Quitar ítem">×</button>') + '</td></tr>').join('') +
      '</tbody></table><div class="row"><button class="btn" data-act="wadditem">+ Agregar ítem</button></div>';
  } else if (st === 3) {
    h += '<h2>3 · Cotización madre e hijas</h2><span class="sub">La madre es la propuesta al cliente. Agrega una hija (H1, H2…) por cada línea interna que cotiza su parte (por ejemplo, Fabricación o Ingeniería).</span>' +
      '<table><thead><tr><th style="width:100px">Cotización</th><th>Alcance</th><th style="width:220px">Línea</th><th style="width:120px">Régimen MO</th><th style="width:120px">Utilidad %</th><th style="width:40px"></th></tr></thead><tbody>' +
      W.cotizaciones.map((c, i) => '<tr><td class="mono">' + esc(c.cotizacion) + '</td><td class="e"><input class="gi" data-wt="cotizaciones" data-wi="' + i + '" data-wf="alcance" value="' + esc(c.alcance) + '"' + (i === 0 ? ' placeholder="(el de la propuesta)"' : '') + '></td><td class="e">' + (i === 0 ? '<span class="sub">' + esc(W.linea) + ' (de la propuesta)</span>' : '<select class="gi" data-wt="cotizaciones" data-wi="' + i + '" data-wf="linea"><option value=""></option>' + LINEAS.map((l) => '<option' + (c.linea === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>') + '</td><td class="e">' + (i === 0 ? '<span class="sub">' + esc(W.regimen_mo) + '</span>' : '<select class="gi" data-wt="cotizaciones" data-wi="' + i + '" data-wf="regimen"><option value=""></option><option' + (c.regimen === 'CC' ? ' selected' : '') + '>CC</option><option' + (c.regimen === 'RG' ? ' selected' : '') + '>RG</option></select>') + '</td><td class="e">' + (i === 0 ? '<span class="sub">en el paso Resumen</span>' : '<input class="gi n" data-wt="cotizaciones" data-wi="' + i + '" data-wf="utilidad_adoptada" value="' + esc(c.utilidad_adoptada) + '" placeholder="mín. de la línea">') + '</td><td>' + (i === 0 ? '' : '<button class="x" data-wdel="cotizaciones|' + i + '" aria-label="Quitar hija">×</button>') + '</td></tr>').join('') +
      '</tbody></table><div class="row"><button class="btn" data-act="waddhija"' + (W.cotizaciones.length >= 7 ? ' disabled' : '') + '>+ Agregar cotización hija</button></div>';
  } else {
    h += '<h2>4 · Revisar y crear</h2><table><tbody>' +
      [['Expediente', W.expediente + ' · Rev. ' + W.revision], ['Cliente', W.cliente || '—'], ['Asunto', W.asunto || '—'], ['Línea', W.linea + ' · ' + LN[W.linea]], ['Venta · moneda · T.C.', W.venta + ' · ' + W.moneda + ' · ' + W.tipo_cambio], ['Régimen MO · plazo', W.regimen_mo + ' · ' + W.plazo_meses + ' meses'], ['Fases', W.fases.map((f) => f.codigo + ' ' + f.nombre).join(' · ')], ['Ítems', W.items.map((f) => f.codigo).join(' · ')], ['Cotizaciones', W.cotizaciones.map((c) => c.cotizacion + (c.linea ? ' ' + c.linea : '')).join(' · ')]].map((r) => '<tr><td style="width:200px" class="sub">' + r[0] + '</td><td><b>' + esc(r[1]) + '</b></td></tr>').join('') +
      '</tbody></table><div class="msg b">Se crea como borrador con el nombre <b>' + esc(W.expediente + '-' + W.revision) + '</b>. Luego cargas partidas y APU.</div>';
  }
  if (W.msg) h += '<div class="msg r">' + esc(W.msg) + '</div>';
  h += '<div class="row">' + (st > 1 ? '<button class="btn" data-act="wprev">← Atrás</button>' : '') + (st < 4 ? '<button class="btn pri" data-act="wnext">Siguiente →</button>' : '<button class="btn ok" data-act="wcrear">Crear propuesta</button>') + '<button class="btn" data-act="wcancel">Cancelar</button></div></div>';
  return h;
}
function validarPaso() {
  const W = S.W; W.err = []; W.msg = '';
  if (S.wstep === 1) {
    if (!/^PTE-MS-\d{3,5}-\d{3}$/.test(W.expediente || '')) W.err.push('expediente');
    if (!(W.revision || '').trim()) W.err.push('revision');
    if (!(num(W.tipo_cambio) > 0)) W.err.push('tipo_cambio');
    if (!(num(W.plazo_meses) > 0)) W.err.push('plazo_meses');
    if (PROPS.some((p) => p.name === W.expediente + '-' + W.revision)) { W.err.push('expediente'); W.msg = 'Ya existe la propuesta ' + W.expediente + '-' + W.revision + '.'; }
    if (W.err.length && !W.msg) W.msg = 'Revisa los campos marcados: el código va como PTE-MS-[cliente][año]-NNN (ej. PTE-MS-10026-001); tipo de cambio y plazo deben ser mayores a cero.';
  } else if (S.wstep === 2) {
    const cods = W.fases.map((f) => f.codigo);
    if (new Set(cods).size !== cods.length) W.msg = 'Hay una fase repetida.';
    else if (W.fases.some((f) => !(f.nombre || '').trim())) W.msg = 'Cada fase necesita su nombre.';
    else if (new Set(W.items.map((i) => i.codigo)).size !== W.items.length || W.items.some((i) => !(i.codigo || '').trim())) W.msg = 'Los códigos de ítem no pueden repetirse ni quedar vacíos.';
  } else if (S.wstep === 3) {
    if (W.cotizaciones.slice(1).some((c) => !c.linea)) W.msg = 'Cada cotización hija necesita su línea.';
  }
  return !W.msg;
}
async function crearPropuesta() {
  const W = S.W;
  const doc = { doctype: 'Propuesta', expediente: W.expediente, revision: ((W.revision || '').trim().toUpperCase() || 'B') === 'A' ? 'B' : ((W.revision || '').trim().toUpperCase() || 'B'), cliente: W.cliente || null, asunto: W.asunto, alcance: W.alcance, linea: W.linea, venta: W.venta, moneda: W.moneda, tipo_cambio: num(W.tipo_cambio), regimen_mo: W.regimen_mo, plazo_meses: num(W.plazo_meses), fecha_corte: W.fecha_corte, responsable: W.responsable, lugar: W.lugar, igv: 18, estado_comercial: S.estadoNueva || 'En presupuesto',
    fases: W.fases.map((f) => ({ codigo: f.codigo, nombre: f.nombre })), items: W.items.map((i) => ({ codigo: i.codigo, entregable: i.entregable, tag: i.tag })),
    cotizaciones: W.cotizaciones.map((c, i) => i === 0 ? { cotizacion: 'MADRE', alcance: (c.alcance || W.asunto || W.alcance || 'Cotización madre').slice(0, 140) } : { cotizacion: c.cotizacion, alcance: (c.alcance || '').slice(0, 140), linea: c.linea, regimen: c.regimen || null, utilidad_adoptada: num(c.utilidad_adoptada) }) };
  const r = await call('frappe.client.insert', { doc: doc });
  toast('Propuesta ' + r.name + ' creada');
  S.W = null; S.wstep = 1; S.estadoNueva = null;
  await openDoc(r.name); S.tab = 'partidas'; await loadProps(); await go('editor');
}

// ---------- 3 · Editor ----------
const RO = () => !D || D.docstatus !== 0;
function cell(t, i, f, v, type, opts) {
  const dis = RO() ? ' disabled' : '';
  const k = ' data-t="' + t + '" data-i="' + i + '" data-f="' + f + '"';
  if (type === 'check') return '<td class="e" style="text-align:center"><input type="checkbox"' + k + (N(v) ? ' checked' : '') + dis + ' style="width:16px;min-height:16px"></td>';
  if (type === 'select') return '<td class="e"><select class="gi"' + k + dis + '>' + opts.map((o) => '<option value="' + esc(o) + '"' + (String(v == null ? '' : v) === o ? ' selected' : '') + '>' + esc(FLBL(o)) + '</option>').join('') + '</select></td>';
  if (type === 'item') return '<td class="e"><div style="display:flex;gap:2px;align-items:center"><input class="gi mono"' + k + ' data-item="1" value="' + esc(v) + '" autocomplete="off"' + dis + ' style="min-width:140px">' + (RO() ? '' : '<button class="x" data-lupa="' + t + '|' + i + '" title="Buscar en el catálogo (F4)" aria-label="Buscar recurso en el catálogo"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg></button>') + '</div></td>';
  return '<td class="e"><input class="gi' + (type === 'num' ? ' n' : '') + '"' + k + ' value="' + esc(type === 'num' ? (v == null || v === '' ? '' : String(+v === 0 && opts === 'blank0' ? '' : v)) : v) + '"' + dis + (type === 'num' ? ' inputmode="decimal"' : '') + '></td>';
}
const ro = (v, cls) => '<td class="ro' + (cls ? ' ' + cls : '') + '">' + v + '</td>';
const ctlTag = (c) => c ? '<span class="st rd">' + esc(c) + '</span>' : '';
function headEditor() {
  const d = D, m = N(d.precio_final) ? (N(d.precio_final) - N(d.costo_proyecto)) / N(d.precio_final) * 100 : null;
  const est = (d.docstatus === 1 ? (d.ot_asignada ? '<span class="st gy">OT ' + esc(otDe(d)) + ' · en PMO</span>' : '<span class="st ok">Validada</span>') : '<span class="st am">Borrador</span>') + (d.estado_comercial ? ' <span class="st bl">' + esc(d.estado_comercial) + '</span>' : '');
  const col = d.estado_propuesta === 'LISTA PARA CERRAR' ? 'ok' : (d.estado_propuesta === 'SE CIERRA CON SUSTENTO' ? 'am' : 'rd');
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Propuesta</span><h1>' + esc(d.name) + ' · ' + esc(d.asunto || (d.alcance || '').slice(0, 60)) + '</h1>' +
    '<span class="sub">' + esc(d.cliente || 'sin cliente') + ' · ' + esc(d.linea) + ' · ' + esc(d.moneda) + ' · T.C. ' + fmt(d.tipo_cambio, 3) + ' · <label class="jhead">Jornada madre <input data-t="_doc" data-i="0" data-f="jornada" inputmode="decimal" value="' + fmt(jornadaProy(), 2) + '"' + (RO() ? ' disabled' : '') + '> h/día</label> · ' + est + (d.estado_propuesta ? ' <span class="st ' + col + '">' + esc(d.estado_propuesta) + '</span>' : '') + (dirty ? ' <span class="dirty">Cambios sin guardar</span>' : '') + '</span></div>' +
    '<div class="row">' + (d.docstatus === 0 ? '<button class="btn" data-act="calcular">Calcular</button><button class="btn pri" data-act="guardar">Guardar</button><button class="btn ok" data-act="validar">Validar</button>' : '') +
    (d.docstatus === 0 ? '<button class="btn" data-act="reutilizar">Reutilizar de otra propuesta</button>' : '') + '<button class="btn" data-act="bases">Análisis de bases</button><button class="btn" data-act="metrados">Metrados</button><button class="btn" data-act="fichaf01">Ficha F-01</button><button class="btn" data-act="bitacora">Bitácora de consultas</button><button class="btn" data-act="comercial">Ver en Comercial</button>' + (isAdmin() ? '<button class="btn" data-act="form">Formulario (admin)</button>' : '') + '</div></div>';
  h += '<div class="kpis"><div class="kpi"><span>Costo directo</span><b>' + fmt(d.costo_directo) + '</b></div><div class="kpi hi"><span>META · costo del proyecto</span><b>' + fmt(d.costo_proyecto) + '</b></div><div class="kpi hi"><span>VENTA sin IGV</span><b>' + fmt(d.precio_final) + '</b><small>margen ' + pct(m) + '</small></div><div class="kpi"><span>Utilidad madre</span><b>' + pct(d.utilidad_va) + '</b><small>' + fmt(d.utilidad_madre) + '</small></div><div class="kpi"><span>Controles</span><b style="color:' + (N(d.errores) ? '#B42318' : '#1F7A4D') + '">' + N(d.errores) + ' errores</b><small>' + N(d.por_revisar) + ' por revisar</small></div></div>';
  const tabs = [['resumen', 'Resumen y decisiones'], ['hijas', 'Ítems y presupuestos hijos' + (nHijasPend() ? ' (' + nHijasPend() + ')' : '')], ['estructura', 'Fases, ítems y cotizaciones'], ['partidas', 'Partidas (' + (d.partidas || []).length + ')'], ['apu', 'APU (' + (d.apu || []).length + ')'], ['sinapu', 'Costos sin APU (' + (d.sin_apu || []).length + ')'], ['recursos', 'Recursos y precios (' + (d.recursos || []).length + ')'], ['controles', 'Controles' + (N(d.errores) ? ' (' + d.errores + ')' : '')]];
  h += '<div class="tabs" role="tablist" style="overflow-x:auto">' + tabs.map((t) => '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>').join('') + '</div>';
  h += bannerRev();
  h += bannerSolicitud();
  if (d.docstatus === 1) h += '<div class="msg b">Esta revisión está validada: los precios quedan congelados y no se edita. Para cambiarla usa <b>Nueva revisión</b>.</div>';
  return h;
}
async function vEditor() {
  if (!D || D.name !== S.sel) { if (!S.sel) return '<div class="empty">Abre una propuesta desde la bandeja.</div>'; await openDoc(S.sel); }
  await params(); await datosNueva();
  let h = headEditor();
  h += { resumen: tResumen, hijas: tHijas, estructura: tEstructura, partidas: tPartidas, apu: tAPU, sinapu: tSinAPU, recursos: tRecursos, controles: tControles }[S.tab]();
  return h;
}
function fld(f, lab, type, opts) {
  const v = D[f]; const dis = RO() ? ' disabled' : ''; const k = ' data-t="_doc" data-i="0" data-f="' + f + '"';
  if (type === 'select') return '<label>' + lab + '<select' + k + dis + '>' + opts.map((o) => '<option value="' + esc(o) + '"' + (String(v == null ? '' : v) === o ? ' selected' : '') + '>' + esc(FLBL(o)) + '</option>').join('') + '</select></label>';
  if (type === 'text') return '<label>' + lab + '<textarea' + k + dis + '>' + esc(v) + '</textarea></label>';
  return '<label>' + lab + '<input' + k + ' value="' + esc(type === 'num' ? (N(v) === 0 && opts === 'blank0' ? '' : (v == null ? '' : v)) : (v == null ? '' : v)) + '"' + dis + (type === 'date' ? ' type="date"' : '') + (type === 'num' ? ' inputmode="decimal"' : '') + '></label>';
}
function tResumen() {
  let h = '<div class="grid2"><div class="box"><h2>Datos de la propuesta</h2><div class="form">' + fld('asunto', 'Asunto') + fld('cliente', 'Cliente', 'select', [''].concat(CLIS.map((c) => c.name))) + fld('lugar', 'Lugar') + fld('responsable', 'Responsable') + '</div>' + fld('alcance', 'Alcance', 'text') +
    '<div class="form">' + fld('linea_negocio', 'Línea de negocio', 'select', [''].concat(LNEGS)) + fld('modalidad', 'Modalidad', 'select', [''].concat(MODS)) + (D.linea === 'ING' ? fld('tipo_ingenieria', 'Tipo de ingeniería', 'select', ['', 'Conceptual', 'Básica', 'Detalle']) : '') + fld('venta', 'Venta', 'select', ['EXTERNA', 'INTERNA']) + fld('moneda', 'Moneda', 'select', ['US$', 'S/']) + fld('tipo_cambio', 'Tipo de cambio', 'num') + fld('regimen_mo', 'Régimen MO', 'select', ['CC', 'RG']) + fld('plazo_meses', 'Plazo (meses)', 'num') + fld('jornada', 'Jornada madre (h/día)', 'num') + fld('fecha_corte', 'Fecha de corte', 'date') + fld('igv', 'IGV %', 'num') + '</div></div>';
  h += '<div class="box"><h2>Decisiones de precio</h2><span class="sub">Vacío = el ERP usa el mínimo de la línea (Parámetros). Precio adoptado solo si lo fija el mercado.</span><div class="form">' + fld('utilidad_adoptada', 'Utilidad adoptada %', 'num', 'blank0') + fld('contingencia_adoptada', 'Contingencia adoptada %', 'num', 'blank0') + fld('precio_adoptado', 'Precio adoptado sin IGV', 'num', 'blank0') + '</div>' +
    '<div class="form">' + fld('venta_b', 'VENTA · b · GG visible de oficina principal', 'num', 'blank0') + fld('venta_c', 'VENTA · c · diluida en rubros de GG', 'num', 'blank0') + '</div>' +
    '<table><tbody>' + [['Utilidad mínima / máxima de la línea', pct(D.utilidad_min) + ' / ' + pct(D.utilidad_max)], ['Utilidad aplicada', pct(D.utilidad_va) + ' · ' + fmt(D.utilidad_madre)], ['Contingencia aplicada', pct(D.contingencia_aplicada) + ' · ' + fmt(D.contingencia)], ['Tasa de absorción (corporativa + línea)', pct(D.tasa_absorcion)], ['Absorción de la madre', fmt(D.absorcion) + ' · corporativa ' + fmt(D.absorcion_corporativa) + ' · línea ' + fmt(D.absorcion_linea_madre)], ['Absorción de las hijas (tasa de su línea)', fmt(D.absorcion_hijas)], ['Absorción recuperada', fmt(D.absorcion_recuperada)], ['Tarifa mensual (OPE)', D.tipo_proyecto === 'OPE' ? fmt(D.tarifa_mensual) : '—'], ['Utilidad consolidada (con hijas)', fmt(D.utilidad_consolidada)], ['Precio calculado', fmt(D.precio_calculado)], ['Precio con IGV', fmt(D.precio_con_igv)], ['Resultado', esc(D.resultado || '—')]].map((r) => '<tr><td class="sub">' + r[0] + '</td><td class="n">' + r[1] + '</td></tr>').join('') + '</tbody></table>' +
    '<h2 style="margin-top:6px">Costos proporcionales al precio (cartas fianza y pólizas)</h2>' + grid('proporcionales', [['concepto', 'Concepto', 'text'], ['partida', 'Partida', 'select', ['8.01', '8.02']], ['pct_garantizado', '% garantizado', 'num'], ['tasa_anual', 'Tasa anual %', 'num'], ['meses', 'Meses', 'num']], [['pct_precio', '% del precio', (r) => fmt(r.pct_precio, 3)]], { add: true }) + '</div></div>';
  return h;
}
function grid(t, cols, ros, o) {
  o = o || {}; const rows = D[t] || []; const idx = o.idx || rows.map((r, i) => i);
  let h = '<div class="tw g' + (o.main ? ' main-grid' : '') + '"' + (o.maxh ? ' style="max-height:' + o.maxh + 'px"' : '') + '><table' + (o.minw ? ' style="min-width:' + o.minw + 'px"' : '') + '><thead><tr>' + (o.num ? '<th>#</th>' : '') + cols.map((c) => '<th' + (c[2] === 'num' ? ' class="n"' : '') + '>' + c[1] + '</th>').join('') + ros.map((c) => '<th' + (c[3] ? '' : ' class="n"') + '>' + c[1] + '</th>').join('') + (RO() ? '' : '<th></th>') + '</tr></thead><tbody>';
  h += idx.map((i, k) => { const r = rows[i]; return '<tr' + (o.rowAttr ? o.rowAttr(r, i) : '') + '>' + (o.num ? '<td class="ro">' + (k + 1) + '</td>' : '') + cols.map((c) => (o.calc && o.calc(r, c[0]) ? '<td class="ro n calc" title="Calculado: cuadrilla × jornada ÷ rendimiento">' + fmt(r[c[0]], 6) + '</td>' : cell(t, i, c[0], r[c[0]], c[2], c[3]))).join('') + ros.map((c) => ro(c[2](r, i), c[3] ? '' : 'n')).join('') + (RO() ? '' : '<td><button class="x" data-del="' + t + '|' + i + '" aria-label="Eliminar fila">×</button></td>') + '</tr>'; }).join('');
  if (!idx.length) h += '<tr><td colspan="' + (cols.length + ros.length + 2) + '" class="empty">Sin filas.</td></tr>';
  h += '</tbody></table></div>';
  if (o.add && !RO()) h += '<div class="row"><button class="btn" data-add="' + t + '">+ Agregar fila</button>' + '' + (o.extra || '') + '</div>';
  return h;
}
function tEstructura() {
  const fcods = FASES.length ? FASES.map((f) => f.name) : (D.fases || []).map((f) => f.codigo);
  let h = '<div class="grid2"><div class="box"><h2>Fases de esta propuesta</h2>' + grid('fases', [['codigo', 'Código', 'select', [...new Set(fcods.concat((D.fases || []).map((f) => f.codigo)))]], ['nombre', 'Nombre', 'text']], [], { add: true }) +
    '<h2 style="margin-top:6px">Ítems</h2>' + grid('items', [['codigo', 'Código', 'text'], ['entregable', 'Entregable', 'text'], ['tag', 'TAG', 'text']], [], { add: true }) + '</div>';
  h += '<div class="box"><h2>Cotización madre e hijas</h2><span class="sub">La madre toma la línea y el régimen de la propuesta. Cada presupuesto hijo necesita su línea y puede tener su propia jornada (vacía = la del madre). La utilidad vacía usa el máximo de su línea.</span>' +
    grid('cotizaciones', [['cotizacion', 'Cotización', 'select', COTS], ['alcance', 'Alcance', 'text'], ['linea', 'Línea', 'select', [''].concat(LINEAS)], ['regimen', 'Régimen', 'select', ['', 'CC', 'RG']], ['jornada', 'Jornada h/día', 'num', 'blank0'], ['utilidad_adoptada', 'Utilidad %', 'num', 'blank0'], ['f05_firma', 'F-05 firma', 'text'], ['f05_fecha', 'F-05 fecha', 'text']],
      [['costo', 'Costo', (r) => fmt(r.costo)], ['precio_interno', 'Precio interno', (r) => fmt(r.precio_interno)], ['estado', 'Estado', (r) => r.estado ? '<span class="st ' + (r.estado === 'CONFORME' ? 'ok' : (r.estado === 'No aplica' ? 'gy' : 'am')) + '">' + esc(r.estado) + '</span>' : '', 1], ['en_rango', 'En rango', (r) => esc(r.en_rango || ''), 1]], { add: true, minw: 1100 }) + '</div></div>';
  return h;
}
const opsCot = () => [...new Set((D.cotizaciones || []).map((c) => c.cotizacion))];
const opsFase = () => (D.fases || []).map((f) => f.codigo);
// fase con su nombre en las listas desplegables (el valor guardado sigue siendo el código)
// MS-OTEC-PR-02-A-01: unidades cerradas (sin %MO, que solo existe dentro del APU) + PLANO para ingeniería
const UNDS = { UND: 'Unidad', PAR: 'Par', JGO: 'Juego', MIL: 'Millar', VAR: 'Varilla', PLN: 'Plancha', M: 'Metro', KM: 'Kilómetro', M2: 'Metro cuadrado', P2: 'Pie cuadrado', M3: 'Metro cúbico', LTR: 'Litro', GAL: 'Galón', CIL: 'Cilindro', BLD: 'Balde', KG: 'Kilogramo', TON: 'Tonelada', BLS: 'Bolsa', SAC: 'Saco', CJA: 'Caja', PQT: 'Paquete', RLL: 'Rollo', LAT: 'Lata', HH: 'Hora-hombre', HM: 'Hora-máquina', DIA: 'Día', SEM: 'Semana', MES: 'Mes', GLB: 'Global', VJE: 'Viaje', PLANO: 'Plano (ingeniería)' };
function UND_OPC() { const extra = [...new Set((D && D.partidas || []).map((p) => p.und).filter((u) => u && !(u in UNDS)))]; return [''].concat(Object.keys(UNDS), extra); }
function FLBL(o) { if (o && UNDS[o]) return o + ' · ' + UNDS[o]; const f = (typeof D !== 'undefined' && D && D.fases || []).find((x) => x.codigo === o) || (typeof FASES !== 'undefined' ? (FASES || []).map((x) => ({ codigo: x.name, nombre: x.nombre })).find((x) => x.codigo === o) : null); return f && f.nombre ? o + ' · ' + f.nombre : o; }
const opsItem = () => (D.items || []).map((i) => i.codigo);
function tPartidas() {
  const q = (S.pq || '').toUpperCase();
  const idx = (D.partidas || []).map((r, i) => i).filter((i) => { const r = D.partidas[i]; return !q || (r.clave + ' ' + (r.cotizacion || '') + ' ' + (r.codigo_cliente || '') + ' ' + (r.descripcion || '')).toUpperCase().indexOf(q) >= 0; });
  let h = '<div class="toolbar"><label style="flex-direction:row;align-items:center;gap:8px;flex:1 1 320px">Buscar<input id="ot-pq" type="search" value="' + esc(S.pq) + '" placeholder="clave, código del cliente o descripción"></label><span class="sub">' + idx.length + ' de ' + (D.partidas || []).length + ' partidas · Enter baja a la fila siguiente</span></div>';
  h += grid('partidas', [['clave', 'Clave', 'text'], ['cotizacion', 'Cot.', 'select', opsCot()], ['item', 'Ítem', 'select', opsItem()], ['fase', 'Fase', 'select', opsFase()], ['codigo_cliente', 'Código cliente', 'text'], ['descripcion', 'Descripción', 'text'], ['und', 'Und', 'select', UND_OPC()], ['metrado', 'Metrado', 'num'], ['pase_directo', 'Pase directo', 'check']],
    [['precio_unitario', 'P.U. META', (r) => fmt(r.precio_unitario)], ['parcial', 'Parcial META', (r) => fmt(r.parcial)], ['pu_venta', 'P.U. VENTA', (r) => fmt(r.pu_venta)], ['apu', 'APU', (r) => '<a class="lk" data-irapu="' + esc(r.clave) + '">' + (D.apu || []).filter((a) => a.clave === r.clave).length + ' líneas →</a>', 1], ['control', 'Control', (r) => ctlTag(r.control), 1]],
    { add: true, paste: true, idx: idx, main: true, maxh: 620, minw: 1500, num: true });
  h += '';
  return h;
}


// ---------- Biblioteca de APU tipo (recetas) ----------
let BIB = null;
const BIB_ESP = ['Obras civiles', 'Estructuras', 'Arquitectura', 'Equipos mecánicos', 'Eléctricos', 'Sistema contra incendio', 'Piping', 'Fabricación', 'Ingeniería', 'Investigación', 'Otros'];
const BIB_PRE = { 'Obras civiles': 'OC', 'Estructuras': 'ES', 'Arquitectura': 'AR', 'Equipos mecánicos': 'EM', 'Eléctricos': 'EL', 'Sistema contra incendio': 'CI', 'Piping': 'PI', 'Fabricación': 'FA', 'Ingeniería': 'IN', 'Investigación': 'IV', 'Otros': 'OT' };
const puedeAprobarAPU = () => frappe.user.has_role('Jefatura Oficina Tecnica') || frappe.user.has_role('System Manager');
async function cargarBib(force) {
  if (BIB && !force) return BIB;
  BIB = await list('APU Tipo', { fields: ['name', 'codigo', 'version', 'estado', 'descripcion', 'und', 'especialidad', 'rendimiento', 'modified'], order_by: 'codigo asc, version desc' });
  return BIB;
}
function sigCodigoAPU(esp) {
  const pf = BIB_PRE[esp] || 'OT'; let mx = 0;
  (BIB || []).forEach((r) => { const m = new RegExp('^APU-' + pf + '-(\\d+)$').exec(r.codigo || ''); if (m) mx = Math.max(mx, +m[1]); });
  return 'APU-' + pf + '-' + String(mx + 1).padStart(3, '0');
}
// costo de la receta a precios de hoy, con el mismo motor de las propuestas
async function costoReceta(doc, o) {
  const rd = N(doc.rendimiento), jr = N(o.jornada) || 10;
  const apu = (doc.recursos || []).map((r) => ({ clave: 'X', recurso: r.recurso, cuadrilla: N(r.cuadrilla), cantidad: N(r.cantidad), und_origen: r.und_origen || '' }));
  const pseudo = { tipo_cambio: N(o.tc) || 3.75, moneda: o.moneda || 'US$', igv: 18, linea: 'PROY-SA', regimen_mo: o.regimen || 'CC', venta: 'EXTERNA', plazo_meses: 1, jornada: jr,
    cotizaciones: [{ cotizacion: 'MADRE' }], fases: [{ codigo: 'C', nombre: 'C', ambito: 'MADRE' }], items: [], proporcionales: [], sin_apu: [], recursos: [],
    partidas: [{ clave: 'X', cotizacion: 'MADRE', item: '00', fase: 'C', codigo_cliente: doc.codigo, descripcion: doc.descripcion, und: doc.und, metrado: 1, rendimiento: rd }], apu: apu };
  const cat = await catalogo([...new Set(apu.map((a) => a.recurso).filter(Boolean))]);
  if (rd > 0) apu.forEach((a) => { const it = cat[a.recurso]; const u = String((it && it.stock_uom) || a.und_origen || '').toUpperCase(); if (u === 'HH' || u === 'HM') a.cantidad = Math.round(N(a.cuadrilla) * jr / rd * 1e6) / 1e6; });
  metasilCalc(pseudo, cat, await params());
  return pseudo;
}
function s10Tabla(apuRows, p, mon) {
  const G = {}; apuRows.forEach((a) => { const g = grupoS10(a); (G[g.o] = G[g.o] || { n: g.n, r: [] }).r.push(a); });
  let h = '<table><thead><tr><th>Código</th><th>Descripción recurso</th><th>Unidad</th><th class="n">Cuadrilla</th><th class="n">Cantidad</th><th class="n">Precio ' + esc(mon || '') + '</th><th class="n">Parcial ' + esc(mon || '') + '</th></tr></thead><tbody>';
  Object.keys(G).sort().forEach((k) => { const g = G[k]; let st = 0; h += '<tr class="s10g"><td></td><td colspan="6">' + g.n + '</td></tr>';
    g.r.forEach((a) => { st += N(a.parcial_unitario); const pc = String(a.und || '').toUpperCase() === '%MO';
      h += '<tr><td class="mono">' + esc(a.recurso || '') + '</td><td>' + esc(a.denominacion || '') + '</td><td>' + esc((a.und || '').toLowerCase()) + '</td><td class="n">' + (pc || !N(a.cuadrilla) ? '' : fmt(a.cuadrilla, 2)) + '</td><td class="n">' + fmt(a.cantidad, 4) + '</td><td class="n">' + fmt(a.precio, 2) + '</td><td class="n">' + fmt(a.parcial_unitario, 2) + '</td></tr>'; });
    h += '<tr class="s10s"><td colspan="6"></td><td class="n">' + fmt(st, 2) + '</td></tr>'; });
  return h + '</tbody></table>';
}
async function vBiblioteca() {
  await cargarBib();
  S.bo = S.bo || { regimen: 'CC', moneda: 'US$', tc: 3.75, jornada: 10 };
  const q = (S.bq || '').toUpperCase(), esp = S.besp || '', est = S.best || '';
  const vis = BIB.filter((r) => (!q || (r.codigo + ' ' + r.descripcion).toUpperCase().indexOf(q) >= 0) && (!esp || r.especialidad === esp) && (!est || r.estado === est));
  if (!S.bsel || !BIB.some((r) => r.name === S.bsel)) S.bsel = vis.length ? vis[0].name : null;
  const nAp = BIB.filter((r) => r.estado === 'Aprobado').length, nBo = BIB.filter((r) => r.estado === 'Borrador').length;
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Catálogo</span><h1>Biblioteca de APU tipo</h1><span class="sub">Recetas de APU para reutilizar: rendimiento de la cuadrilla y recursos con su cuadrilla y cantidad. No guardan precios ni jornada: al usarlas en una propuesta toman los precios del maestro y la jornada del proyecto. Solo las aprobadas por la Jefatura de Oficina Técnica se usan en propuestas.</span></div>' +
    '<div class="row"><button class="btn pri" data-act="bibnueva">+ Nueva receta</button></div></div>';
  h += '<div class="kpis" style="grid-template-columns:repeat(3,minmax(140px,1fr))"><div class="kpi"><span>Recetas</span><b>' + BIB.length + '</b></div><div class="kpi"><span>Aprobadas</span><b style="color:#1F7A4D">' + nAp + '</b></div><div class="kpi"><span>En borrador</span><b style="color:#C2410C">' + nBo + '</b><small>esperan aprobación</small></div></div>';
  h += '<div class="toolbar"><label style="flex-direction:row;align-items:center;gap:8px;flex:1 1 260px">Buscar<input id="ot-bq" type="search" value="' + esc(S.bq || '') + '" placeholder="código o descripción: excavación, concreto…"></label>' +
    '<select data-bf="esp" style="max-width:220px"><option value="">Todas las especialidades</option>' + BIB_ESP.map((e) => '<option' + (e === esp ? ' selected' : '') + '>' + e + '</option>').join('') + '</select>' +
    '<select data-bf="est" style="max-width:170px"><option value="">Todos los estados</option>' + ['Aprobado', 'Borrador', 'Reemplazado'].map((e) => '<option' + (e === est ? ' selected' : '') + '>' + e + '</option>').join('') + '</select><span class="sub">' + vis.length + ' de ' + BIB.length + '</span></div>';
  h += '<div class="split"><div class="box" style="padding:10px"><div class="plist">' + (vis.length ? vis.map((r) => '<button class="pli" data-bsel="' + esc(r.name) + '" aria-current="' + (r.name === S.bsel) + '"><b>' + esc(r.codigo) + ' · v' + r.version + ' <span class="st ' + (r.estado === 'Aprobado' ? 'ok' : r.estado === 'Borrador' ? 'am' : 'gy') + '">' + esc(r.estado) + '</span></b><span>' + esc((r.descripcion || '').slice(0, 70)) + '</span><span>' + esc(r.und || '') + ' · ' + esc(r.especialidad || '') + (N(r.rendimiento) ? ' · rend. ' + fmt(r.rendimiento, 2) + '/día' : '') + '</span></button>').join('') : '<div class="empty">Sin recetas.</div>') + '</div></div>';
  h += '<div style="min-width:0">' + (S.bsel ? await detalleReceta(S.bsel) : '<div class="empty">Elige una receta.</div>') + '</div></div>';
  return h;
}
async function detalleReceta(name) {
  const d = await frappe.db.get_doc('APU Tipo', name); const o = S.bo;
  let ps = null, err = '';
  try { ps = await costoReceta(d, o); } catch (e) { err = e.message || String(e); }
  const p = ps ? ps.partidas[0] : null;
  const tiene = BIB.filter((r) => r.codigo === d.codigo).map((r) => 'v' + r.version + ' ' + r.estado).join(' · ');
  let h = '<div class="box"><div class="head"><div class="t"><h2>' + esc(d.codigo) + ' · v' + d.version + ' · ' + esc(d.descripcion) + '</h2><span class="sub">' + esc(d.und) + ' · ' + esc(d.especialidad || '') + ' · <span class="st ' + (d.estado === 'Aprobado' ? 'ok' : d.estado === 'Borrador' ? 'am' : 'gy') + '">' + esc(d.estado) + '</span>' + (d.aprobado_por ? ' · aprobada por ' + esc(d.aprobado_por) + ' el ' + esc(frappe.datetime.str_to_user(d.fecha_aprobacion)) : '') + ' · versiones: ' + esc(tiene) + '</span></div>' +
    '<div class="row">' + (d.estado === 'Borrador' ? '<button class="btn" data-act="bibeditar" data-n="' + esc(d.name) + '">Editar</button>' + (puedeAprobarAPU() ? '<button class="btn ok" data-act="bibaprobar" data-n="' + esc(d.name) + '">Aprobar</button>' : '') : '<button class="btn" data-act="bibversion" data-n="' + esc(d.name) + '">Nueva versión</button>') +
    '<button class="btn" data-act="bibduplicar" data-n="' + esc(d.name) + '">Duplicar</button></div></div>';
  h += '<div class="rend"><div class="kpi" style="min-width:170px"><span>Rendimiento de la cuadrilla</span><b>' + (N(d.rendimiento) ? fmt(d.rendimiento, 4) + ' ' + esc(d.und) + '/día' : 'sin definir') + '</b></div><div class="kpi hi" style="min-width:190px"><span>Costo unitario directo hoy por ' + esc(d.und) + '</span><b>' + (p ? esc(o.moneda) + ' ' + fmt(p.precio_unitario) : '—') + '</b></div>' +
    '<label>Régimen MO<select data-bo="regimen">' + ['CC', 'RG'].map((x) => '<option' + (x === o.regimen ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label><label>Moneda<select data-bo="moneda">' + ['US$', 'S/'].map((x) => '<option' + (x === o.moneda ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label><label>T.C.<input data-bo="tc" inputmode="decimal" value="' + o.tc + '"></label><label>Jornada (h/día)<input data-bo="jornada" inputmode="decimal" value="' + o.jornada + '"></label></div>';
  h += (d.notas ? '<span class="sub"><b>Supuestos:</b> ' + esc(d.notas) + '</span>' : '') + (d.origen ? '<span class="sub"> · Origen: ' + esc(d.origen) + '</span>' : '');
  h += err ? '<div class="msg r">No se pudo costear: ' + esc(err) + '</div>' : '<div class="s10">' + s10Tabla(ps.apu, p, o.moneda) + '</div>';
  return h + '<span class="sub">Precios del maestro de hoy, solo referenciales. Con rendimiento, las HH y HM salen de cuadrilla × jornada ÷ rendimiento.</span></div>';
}
async function bibInsert(doc) {
  doc.doctype = 'APU Tipo'; doc.nombre_version = doc.codigo + '-v' + doc.version; doc.autor = frappe.session.user;
  doc.recursos = (doc.recursos || []).map((r) => ({ doctype: 'APU Tipo Recurso', recurso: r.recurso, denominacion: r.denominacion, und: r.und, cuadrilla: N(r.cuadrilla), cantidad: N(r.cantidad), und_origen: r.und_origen || '' }));
  const r = await call('frappe.client.insert', { doc: doc }); await cargarBib(true); S.bsel = r.name; return r;
}
async function bibAccion(a, n) {
  if (a === 'bibnueva') {
    const v = await new Promise((res) => { let ok = false; const dl = new frappe.ui.Dialog({ title: 'Nueva receta de APU', fields: [{ fieldname: 'especialidad', fieldtype: 'Select', label: 'Especialidad', options: BIB_ESP.join('\n'), reqd: 1, default: 'Obras civiles' }, { fieldname: 'descripcion', fieldtype: 'Data', label: 'Descripción', reqd: 1 }, { fieldname: 'und', fieldtype: 'Data', label: 'Unidad (m3, m2, kg…)', reqd: 1 }, { fieldname: 'rendimiento', fieldtype: 'Float', label: 'Rendimiento de la cuadrilla (und/día)' }, { fieldname: 'notas', fieldtype: 'Small Text', label: 'Supuestos' }],
      primary_action_label: 'Crear y agregar recursos', primary_action: (x) => { ok = true; dl.hide(); res(x); } }); dl.onhide = () => { if (!ok) res(null); }; dl.show(); });
    if (!v) return;
    const r = await bibInsert({ codigo: sigCodigoAPU(v.especialidad), version: 1, estado: 'Borrador', descripcion: v.descripcion, und: v.und, especialidad: v.especialidad, rendimiento: v.rendimiento || 0, notas: v.notas || '', origen: 'Creada en la biblioteca',
      recursos: [{ recurso: '20070100030009', denominacion: 'MATERIAL CONSUMIBLE DE OBRA', und: '%MO', cantidad: 3, und_origen: '%MO' }, { recurso: '60021100090012', denominacion: 'HERRAMIENTA MANUAL', und: '%MO', cantidad: 5, und_origen: '%MO' }] });
    frappe.set_route('Form', 'APU Tipo', r.name); return;
  }
  if (a === 'bibeditar') { frappe.set_route('Form', 'APU Tipo', n); return; }
  const d = await frappe.db.get_doc('APU Tipo', n);
  if (a === 'bibaprobar') {
    if (!puedeAprobarAPU()) { frappe.msgprint('Solo la Jefatura de Oficina Técnica aprueba recetas.'); return; }
    if (!(d.recursos || []).length) { frappe.msgprint('La receta no tiene recursos.'); return; }
    const ok = await new Promise((res) => frappe.confirm('¿Aprobar ' + d.codigo + ' v' + d.version + '? Quedará disponible para todas las propuestas' + (d.version > 1 ? ' y la versión aprobada anterior pasará a Reemplazado' : '') + '.', () => res(true), () => res(false)));
    if (!ok) return;
    for (const r of BIB.filter((x) => x.codigo === d.codigo && x.estado === 'Aprobado' && x.name !== d.name)) await call('frappe.client.set_value', { doctype: 'APU Tipo', name: r.name, fieldname: 'estado', value: 'Reemplazado' });
    await call('frappe.client.set_value', { doctype: 'APU Tipo', name: d.name, fieldname: { estado: 'Aprobado', aprobado_por: frappe.session.user, fecha_aprobacion: frappe.datetime.get_today() } });
    await cargarBib(true); toast(d.codigo + ' v' + d.version + ' aprobada'); await render(); return;
  }
  if (a === 'bibversion' || a === 'bibduplicar') {
    const nueva = a === 'bibversion';
    if (nueva && BIB.some((r) => r.codigo === d.codigo && r.estado === 'Borrador')) { frappe.msgprint('Ya hay una versión en borrador de ' + d.codigo + '. Edítala o apruébala.'); return; }
    const mx = Math.max.apply(null, BIB.filter((r) => r.codigo === d.codigo).map((r) => +r.version || 1));
    const r = await bibInsert({ codigo: nueva ? d.codigo : sigCodigoAPU(d.especialidad), version: nueva ? mx + 1 : 1, estado: 'Borrador', descripcion: d.descripcion + (nueva ? '' : ' (copia)'), und: d.und, especialidad: d.especialidad, rendimiento: d.rendimiento, notas: d.notas, origen: nueva ? 'Nueva versión de ' + d.name : 'Copia de ' + d.name, version_anterior: nueva ? d.name : '', recursos: d.recursos });
    toast((nueva ? 'Versión ' + r.version + ' creada' : 'Receta ' + r.codigo + ' creada') + ' en borrador'); await render(); return;
  }
}
// desde el APU de una propuesta
async function guardarComoAPUTipo() {
  const p = (D.partidas || []).find((x) => x.clave === S.partida); if (!p) return;
  const rows = (D.apu || []).filter((a) => a.clave === p.clave && a.recurso);
  if (!rows.length) { frappe.msgprint('La partida no tiene recursos.'); return; }
  await cargarBib();
  const v = await new Promise((res) => { let ok = false; const dl = new frappe.ui.Dialog({ title: 'Guardar como APU tipo', fields: [{ fieldtype: 'HTML', options: '<p class="text-muted">Se guarda en la Biblioteca de APU el rendimiento y los ' + rows.length + ' recursos de la partida ' + esc(p.clave) + ' (con su cuadrilla y cantidad, sin precios). Queda en <b>borrador</b> hasta que la Jefatura de Oficina Técnica la apruebe.</p>' }, { fieldname: 'especialidad', fieldtype: 'Select', label: 'Especialidad', options: BIB_ESP.join('\n'), reqd: 1, default: 'Obras civiles' }, { fieldname: 'descripcion', fieldtype: 'Data', label: 'Descripción', reqd: 1, default: p.descripcion || '' }, { fieldname: 'und', fieldtype: 'Data', label: 'Unidad de la partida (m3, m2, kg, plano, glb…)', reqd: 1, default: p.und || '' }, { fieldname: 'notas', fieldtype: 'Small Text', label: 'Supuestos (condiciones, altura, tipo de terreno…)' }],
    primary_action_label: 'Guardar en la biblioteca', primary_action: (x) => { ok = true; dl.hide(); res(x); } }); dl.onhide = () => { if (!ok) res(null); }; dl.show(); });
  if (!v) return;
  const r = await bibInsert({ codigo: sigCodigoAPU(v.especialidad), version: 1, estado: 'Borrador', descripcion: v.descripcion, und: (v.und || '').trim(), especialidad: v.especialidad, rendimiento: N(p.rendimiento), notas: v.notas || '', origen: D.name + ' · ' + p.clave, recursos: rows });
  if (!p.und && v.und) { p.und = v.und.trim(); if (!p.descripcion) p.descripcion = v.descripcion; dirty = true; await render(); }
  toast('Guardado como ' + r.codigo + ' v1 (borrador)');
}
async function usarAPUTipo() {
  const p = (D.partidas || []).find((x) => x.clave === S.partida); if (!p) return;
  const v = await new Promise((res) => { let ok = false; const dl = new frappe.ui.Dialog({ title: 'Usar APU tipo en la partida ' + p.clave, size: 'large', fields: [
    { fieldname: 'receta', fieldtype: 'Link', label: 'Receta aprobada (escribe código o descripción)', options: 'APU Tipo', reqd: 1, get_query: () => ({ filters: { estado: 'Aprobado' } }), onchange: async () => { const n = dl.get_value('receta'); const box = dl.fields_dict.prev.$wrapper; if (!n) { box.html(''); return; } try { const d = await frappe.db.get_doc('APU Tipo', n); const ps = await costoReceta(d, { regimen: D.regimen_mo, moneda: D.moneda, tc: D.tipo_cambio, jornada: jornadaProy() }); box.html('<div class="text-muted" style="font-size:12px;margin-bottom:6px">' + frappe.utils.escape_html(d.descripcion) + ' · ' + frappe.utils.escape_html(d.und) + ' · rend. ' + (N(d.rendimiento) ? fmt(d.rendimiento, 2) : '—') + ' · ' + (d.recursos || []).length + ' recursos · costo unitario con los precios y la jornada de esta propuesta: <b>' + fmt(ps.partidas[0].precio_unitario) + '</b>' + (String(d.und).toLowerCase() !== String(p.und || '').toLowerCase() ? ' · <b style="color:#B42318">unidad distinta a la partida (' + frappe.utils.escape_html(p.und || '') + ')</b>' : '') + '</div>'); } catch (e) { box.html(''); } } },
    { fieldname: 'prev', fieldtype: 'HTML' },
    { fieldname: 'modo', fieldtype: 'Select', label: 'Qué hacer', options: 'Reemplazar el APU de la partida\nAgregar a los recursos actuales', default: 'Reemplazar el APU de la partida' }],
    primary_action_label: 'Usar receta', primary_action: (x) => { ok = true; dl.hide(); res(x); } }); dl.onhide = () => { if (!ok) res(null); }; dl.show(); });
  if (!v) return;
  const d = await frappe.db.get_doc('APU Tipo', v.receta);
  if (String(v.modo).indexOf('Reemplazar') === 0) D.apu = (D.apu || []).filter((a) => a.clave !== p.clave);
  (d.recursos || []).forEach((r) => D.apu.push({ clave: p.clave, recurso: r.recurso, cuadrilla: N(r.cuadrilla), cantidad: N(r.cantidad), und_origen: r.und_origen || '' }));
  if (N(d.rendimiento)) p.rendimiento = N(d.rendimiento);
  p.apu_tipo = d.name; dirty = true; await calc(); await render(); toast('Receta ' + d.codigo + ' v' + d.version + ' cargada en ' + p.clave);
}

// ---------- APU calculado en el sistema ----------
// con rendimiento, la cantidad de mano de obra y equipo (HH, HM) sale de la cuadrilla: cuadrilla × jornada ÷ rendimiento
const jornadaProy = () => N(D && D.jornada) || 10;
// cada presupuesto hijo puede tener su propia jornada (vacía = la del madre)
const jornadaDe = (cz) => { const c = (cz && cz !== 'MADRE') ? ((D && D.cotizaciones) || []).find((x) => x.cotizacion === cz) : null; return (c && N(c.jornada)) || jornadaProy(); };
const nomPres = (cz) => (!cz || cz === 'MADRE') ? 'presupuesto madre' : 'presupuesto hijo ' + cz;
const uLinea = (l) => { const x = PP && PP.lineas && PP.lineas[l]; return x ? { min: Math.round(x.umin * 10000) / 100, max: Math.round(x.umax * 10000) / 100 } : null; };
const undDe = (a, cat) => String((cat && cat[a.recurso] && cat[a.recurso].stock_uom) || a.und || a.und_origen || '').toUpperCase();
// la cantidad de HH / HM no se digita: QTY = CUADRILLA (del recurso) × JORNADA (del proyecto) ÷ RENDIMIENTO (de la partida)
const esCalc = (a, cat) => { const p = (D.partidas || []).find((x) => x.clave === a.clave); const u = undDe(a, cat); return !!(p && N(p.rendimiento) > 0 && (u === 'HH' || u === 'HM')); };
function autoCantidades(cat) {
  const pp = {}; (D.partidas || []).forEach((p) => { if (N(p.rendimiento) > 0) pp[p.clave] = p; });
  (D.apu || []).forEach((a) => {
    const p = pp[a.clave]; if (!p) return;
    const u = undDe(a, cat); if (u !== 'HH' && u !== 'HM') return;
    a.cantidad = Math.round(N(a.cuadrilla) * jornadaDe(p.cotizacion) / N(p.rendimiento) * 1e6) / 1e6;
  });
}
const recDe = (r) => (D.recursos || []).find((x) => x.recurso === r.recurso && (x.regimen || '') === (r.regimen || '')) || (D.recursos || []).find((x) => x.recurso === r.recurso);
function precioMaestro(r) {
  if (String(r.und || '').toUpperCase() === '%MO') return '<span class="sub">% de MO</span>';
  const x = recDe(r); return x && N(x.precio_ref) ? fmt(x.precio_ref, 4) : '<span class="sub">sin precio</span>';
}
function precioEditable(r) {
  if (String(r.und || '').toUpperCase() === '%MO') return fmt(r.precio, 4);
  const x = recDe(r); const ref = x ? N(x.precio_ref) : 0, us = N(r.precio);
  let fl = '';
  if (x && N(x.precio_declarado) && ref) { const d = us / ref - 1; if (Math.abs(d) >= 0.0005) fl = '<span class="fl ' + (d > 0 ? 'up' : 'dn') + '" title="Precio del maestro ' + fmt(ref, 4) + ' · ' + esc(x.sustento || '') + '">' + (d > 0 ? '▲ +' : '▼ ') + (d * 100).toFixed(1) + '%</span>'; }
  else if (x && N(x.precio_declarado)) fl = '<span class="fl nw" title="Sin precio en el maestro · ' + esc(x.sustento || '') + '">declarado</span>';
  if (RO()) return '<span class="pe-w">' + fmt(us, 4) + fl + '</span>';
  return '<span class="pe-w"><input class="pe" data-rp="' + esc(r.recurso + '|' + (r.regimen || '')) + '" inputmode="decimal" value="' + (us ? us.toFixed(4) : '') + '" title="Escribe otro precio para este recurso: vale para todas las partidas que lo usan. Vacío = vuelve al precio del maestro.">' + fl + '</span>';
}
async function editarPrecioRec(key, val) {
  const k = key.split('|'), cod = k[0], reg = k[1] || '';
  D.recursos = D.recursos || [];
  let x = D.recursos.find((y) => y.recurso === cod && (y.regimen || '') === reg) || D.recursos.find((y) => y.recurso === cod);
  if (!x) { x = { recurso: cod, regimen: reg }; D.recursos.push(x); }
  const v = String(val || '').trim() === '' ? 0 : num(val); const _tp = (String(cod).slice(0, 2) === '10' && ['CC', 'RG'].includes(x.regimen || reg)) ? N(x.precio_ref) : 0; if (v && _tp && v > _tp + 0.00005) { frappe.msgprint({ title: 'HH sobre el tope del escalafón', indicator: 'red', message: 'La HH de ' + esc(x.denominacion || cod) + ' no puede superar ' + fmt(_tp, 4) + ', que es la tarifa del escalafón vigente para ese puesto.<br><br>Si el puesto requiere más, RRHH debe revisar su nivel en el escalafón.' }); await render(); return; }
  if (!v || (N(x.precio_ref) && Math.abs(v - N(x.precio_ref)) < 0.00005)) { x.precio_declarado = 0; x.sustento = ''; }
  else {
    const sus = await new Promise((res) => { let ok = false; const dl = new frappe.ui.Dialog({ title: 'Precio de ' + (x.denominacion || cod), fields: [{ fieldtype: 'HTML', options: '<p class="text-muted">Nuevo precio <b>' + fmt(v, 4) + '</b>' + (N(x.precio_ref) ? ' (maestro ' + fmt(x.precio_ref, 4) + ', ' + ((v / N(x.precio_ref) - 1) * 100).toFixed(1) + ' %)' : '') + '. Vale para todas las partidas de esta propuesta que usan el recurso; el maestro no cambia.</p>' }, { fieldname: 's', fieldtype: 'Data', label: 'Sustento (cotización, última compra, contrato…)', reqd: 1, default: x.sustento || '' }],
      primary_action_label: 'Guardar precio', primary_action: (vv) => { ok = true; dl.hide(); res(vv.s); } }); dl.onhide = () => { if (!ok) res(null); }; dl.show(); });
    if (sus == null) { await render(); return; }
    x.precio_declarado = v; x.sustento = sus;
  }
  dirty = true; await calc(); await render(); toast('Precio actualizado en todas las partidas que usan ' + cod);
}
function grupoS10(a) {
  const c = String(a.recurso || '');
  if (c.slice(0, 2) === '10') return { o: 1, n: 'Mano de obra' };
  if (c[0] === '2') return { o: 2, n: 'Materiales' };
  if (c[0] === '3' || c[0] === '6') return { o: 3, n: 'Equipos' };
  return { o: 4, n: 'Subcontratos y servicios' };
}
// vista del APU con el formato del S10: bloques con subtotal y costo unitario directo
function vistaS10(idx, p) {
  const G = {}; idx.forEach((i) => { const a = D.apu[i], g = grupoS10(a); (G[g.o] = G[g.o] || { n: g.n, r: [] }).r.push(a); });
  const und = esc(p.und || 'und');
  let h = '<div class="s10"><div class="s10h"><div><b>Partida ' + esc(p.codigo_cliente || p.clave) + '</b> · ' + esc(p.descripcion || '') + '</div><div>Rendimiento <b>' + (N(p.rendimiento) ? fmt(p.rendimiento, 4) : '—') + ' ' + und + '/DÍA</b> · Jornada del ' + esc(nomPres(p.cotizacion)) + ' <b>' + fmt(jornadaDe(p.cotizacion), 2) + ' h</b></div><div>Costo unitario directo por : ' + und + ' <b class="s10t">' + fmt(p.precio_unitario) + '</b></div></div>' +
    '<table><thead><tr><th>Código</th><th>Descripción recurso</th><th>Unidad</th><th class="n">Cuadrilla</th><th class="n">Cantidad</th><th class="n">Precio ' + esc(D.moneda || '') + '</th><th class="n">Parcial ' + esc(D.moneda || '') + '</th></tr></thead><tbody>';
  Object.keys(G).sort().forEach((k) => { const g = G[k]; let st = 0;
    h += '<tr class="s10g"><td></td><td colspan="6">' + g.n + '</td></tr>';
    g.r.forEach((a) => { st += N(a.parcial_unitario); const pc = String(a.und || '').toUpperCase() === '%MO';
      h += '<tr><td class="mono">' + esc(a.recurso || '') + '</td><td>' + esc(a.denominacion || '') + '</td><td>' + esc((a.und || '').toLowerCase()) + '</td><td class="n">' + (pc || !N(a.cuadrilla) ? '' : fmt(a.cuadrilla, 2)) + '</td><td class="n">' + fmt(a.cantidad, 4) + '</td><td class="n">' + fmt(a.precio, 2) + '</td><td class="n">' + fmt(a.parcial_unitario, 2) + '</td></tr>'; });
    h += '<tr class="s10s"><td colspan="6"></td><td class="n">' + fmt(st, 2) + '</td></tr>'; });
  return h + '</tbody></table></div>';
}
function resumenAPU(idx) {
  const g = { 'Mano de obra': 0, 'Materiales': 0, 'Equipos y herramientas': 0, 'Servicios y otros': 0 };
  idx.forEach((i) => { const a = D.apu[i], c = String(a.recurso || ''), v = N(a.parcial_unitario);
    if (c.slice(0, 2) === '10') g['Mano de obra'] += v; else if (c[0] === '2') g['Materiales'] += v; else if (c[0] === '3' || c[0] === '6') g['Equipos y herramientas'] += v; else g['Servicios y otros'] += v; });
  const tot = Object.keys(g).reduce((a, k) => a + g[k], 0);
  return '<div class="kpis apu-res">' + Object.keys(g).map((k) => '<div class="kpi"><span>' + k + '</span><b>' + fmt(g[k], 4) + '</b></div>').join('') + '<div class="kpi hi"><span>Costo unitario calculado</span><b>' + fmt(tot, 4) + '</b></div></div>';
}
function tAPU() {
  const parts = D.partidas || [];
  if (!parts.length) return '<div class="empty">Primero carga las partidas.</div>';
  if (!S.partida || !parts.some((p) => p.clave === S.partida)) S.partida = parts[0].clave;
  const q = (S.pq || '').toUpperCase();
  const p = parts.find((x) => x.clave === S.partida);
  const lst = parts.filter((r) => !q || (r.clave + ' ' + (r.cotizacion || '') + ' ' + (r.codigo_cliente || '') + ' ' + (r.descripcion || '')).toUpperCase().indexOf(q) >= 0);
  if (!RO() && p && !(D.apu || []).some((a) => a.clave === p.clave)) { D.apu = D.apu || []; D.apu.push({ clave: p.clave, recurso: '20070100030009', cuadrilla: 0, cantidad: 3, und_origen: '%MO' }, { clave: p.clave, recurso: '60021100090012', cuadrilla: 0, cantidad: 5, und_origen: '%MO' }); dirty = true; setTimeout(() => calc().then(render), 0); }
  const idx = (D.apu || []).map((r, i) => i).filter((i) => D.apu[i].clave === S.partida).sort((x, y) => grupoS10(D.apu[x]).o - grupoS10(D.apu[y]).o || x - y);
  let h = '<div class="split"><div class="box" style="padding:10px"><input id="ot-pq" type="search" value="' + esc(S.pq) + '" placeholder="Buscar partida"><div class="plist">' +
    lst.map((r) => '<button class="pli" data-pp="' + esc(r.clave) + '" aria-current="' + (r.clave === S.partida) + '"><b>' + esc(r.clave) + ' · ' + esc(r.codigo_cliente || '') + '</b><span>' + esc((r.descripcion || '').slice(0, 70)) + '</span><span>P.U. ' + fmt(r.precio_unitario) + ' / ' + esc(r.und || '') + (r.control ? ' · <span style="color:#B42318">' + esc(r.control) + '</span>' : '') + '</span></button>').join('') + '</div></div>';
  h += '<div style="display:flex;flex-direction:column;gap:12px;min-width:0"><div class="box"><div class="head"><div class="t"><h2>APU · ' + esc(p.clave) + ' · ' + esc(p.codigo_cliente || '') + '</h2><span class="sub">' + esc(p.descripcion || '') + ' · metrado ' + fmt(p.metrado) + ' ' + esc(p.und || '') + ' · fase ' + esc(p.fase || '') + ' · ' + esc(p.cotizacion || '') + '</span></div>' +
    '<div class="kpis" style="grid-template-columns:repeat(3,minmax(110px,1fr))"><div class="kpi"><span>Mano de obra</span><b>' + fmt(p.mo_unitaria, 2) + '</b></div><div class="kpi hi"><span>Costo unitario directo por ' + esc(p.und || 'und') + '</span><b>' + fmt(p.precio_unitario) + '</b></div><div class="kpi"><span>Parcial</span><b>' + fmt(p.parcial) + '</b></div></div></div>' +
    '<div class="rend"><label>Rendimiento de la cuadrilla (' + esc(p.und || 'und') + '/día)<input data-t="partidas" data-i="' + (D.partidas || []).indexOf(p) + '" data-f="rendimiento" inputmode="decimal" value="' + (N(p.rendimiento) ? p.rendimiento : '') + '"' + (RO() ? ' disabled' : '') + '></label><div class="kpi" style="min-width:150px"><span>Jornada del ' + esc(nomPres(p.cotizacion)) + '</span><b>' + fmt(jornadaDe(p.cotizacion), 2) + ' h/día</b></div><span class="sub" style="flex:1 1 260px">La cantidad de HH y HM <b>no se digita</b>: QTY = cuadrilla × jornada ÷ rendimiento (ej. 1 × 10 ÷ 80 = 0.125). La cuadrilla va en cada recurso, el rendimiento de la cuadrilla en esta partida y la jornada en su presupuesto: la del madre en el encabezado y la de cada hijo en «Ítems y presupuestos hijos». Sin rendimiento (propuestas importadas) la cantidad viene del Excel. El precio sale del maestro; para usar otro, escríbelo en «Precio usado».</span></div>' +
    '<span class="sub">Cantidad = lo que se usa por cada ' + esc(p.und || 'unidad') + '. En la columna Código escribe el nombre o el código y elige de la lista. Las líneas en %MO (herramienta, consumibles) son un % de la mano de obra.</span>';
  h += grid('apu', [['recurso', 'Código del recurso', 'item'], ['cuadrilla', 'Cuadrilla', 'num'], ['cantidad', 'Cantidad', 'num'], ['und_origen', 'Und origen', 'text']],
    [['denominacion', 'Recurso', (r) => esc(r.denominacion || ''), 1], ['und', 'Und', (r) => esc(r.und || ''), 1], ['pref', 'Precio maestro', (r) => precioMaestro(r)], ['precio', 'Precio usado', (r) => precioEditable(r)], ['parcial_unitario', 'Parcial', (r) => fmt(r.parcial_unitario, 4)], ['parcial_mo', 'De MO', (r) => fmt(r.parcial_mo, 4)], ['regimen', 'Rég.', (r) => esc(r.regimen || ''), 1], ['control', 'Control', (r) => ctlTag(r.control), 1]],
    { add: true, paste: true, idx: idx, main: true, maxh: 520, minw: 1150, calc: (r, f) => f === 'cantidad' && esCalc(r), extra: '<button class="btn pri" data-act="buscarrec" data-dest="apu">Buscar y agregar recursos (F4)</button><button class="btn" data-act="nuevorec" data-dest="apu">+ Nuevo recurso</button><button class="btn" data-act="usarapu">Usar APU tipo</button><button class="btn" data-act="guardarapu">Guardar como APU tipo</button>' }) + '<span class="sub">Consumibles (3 %) y herramientas (5 %) vienen por defecto en %MO: cambia el porcentaje en la columna Cantidad o borra la fila.</span>' + vistaS10(idx, p) + '</div></div></div>';
  return h;
}
function tSinAPU() {
  return '<span class="sub">Gastos generales, staff, equipos por mes y encargos sin análisis. Importe = cantidad × meses × (horas del mes si la unidad es HH o HM) × precio. Con «Dep. plazo» marcado, los meses se toman del plazo de la propuesta y las horas del mes = jornada del presupuesto × días de trabajo por mes (Parámetros).</span>' +
    grid('sin_apu', [['cotizacion', 'Cot.', 'select', opsCot()], ['item', 'Ítem', 'select', [''].concat(opsItem())], ['fase', 'Fase', 'select', opsFase()], ['rubro', 'Rubro', 'text'], ['recurso', 'Código del recurso', 'item'], ['cantidad', 'Cantidad', 'num'], ['meses', 'Meses', 'num', 'blank0'], ['depende_plazo', 'Dep. plazo', 'check'], ['pase_directo', 'Pase dir.', 'check'], ['precio_declarado', 'Precio declarado', 'num', 'blank0'], ['codigo_cliente', 'Código cliente', 'text'], ['descripcion_cliente', 'Descripción cliente', 'text'], ['sustento', 'Sustento', 'text']],
      [['denominacion', 'Recurso', (r) => esc(r.denominacion || ''), 1], ['und', 'Und', (r) => esc(r.und || ''), 1], ['precio', 'Precio', (r) => fmt(r.precio)], ['importe', 'Importe', (r) => fmt(r.importe)], ['control', 'Control', (r) => ctlTag(r.control), 1]],
      { add: true, paste: true, main: true, maxh: 640, minw: 2100, num: true, extra: '<button class="btn pri" data-act="buscarrec" data-dest="sin_apu">Buscar y agregar recursos (F4)</button><button class="btn" data-act="nuevorec" data-dest="sin_apu">+ Nuevo recurso</button>' }) + '';
}
function tRecursos() {
  const lim = (N(PP.desvio) * 100) || 15, q = (S.rq || '').toUpperCase();
  const rows = D.recursos || [];
  const F = { todos: () => true, alerta: (r) => !!r.alerta || (N(r.precio_declarado) && Math.abs(N(r.desviacion)) > lim), decl: (r) => N(r.precio_declarado) !== 0, sinref: (r) => !N(r.precio_ref) }[S.rf];
  const idx = rows.map((r, i) => i).filter((i) => F(rows[i]) && (!q || ((rows[i].recurso || '') + ' ' + (rows[i].denominacion || '')).toUpperCase().indexOf(q) >= 0));
  const cnt = (k) => rows.filter({ todos: () => true, alerta: (r) => !!r.alerta || (N(r.precio_declarado) && Math.abs(N(r.desviacion)) > lim), decl: (r) => N(r.precio_declarado) !== 0, sinref: (r) => !N(r.precio_ref) }[k]).length;
  let h = '<div class="toolbar"><div class="chips">' + [['todos', 'Todos'], ['alerta', 'Con alerta'], ['decl', 'Con precio declarado'], ['sinref', 'Sin referencia']].map((x) => '<button class="chip" data-rf="' + x[0] + '" aria-pressed="' + (S.rf === x[0]) + '">' + x[1] + ' <i>' + cnt(x[0]) + '</i></button>').join('') + '</div><label style="flex-direction:row;align-items:center;gap:8px;flex:0 1 360px">Buscar<input id="ot-rq" type="search" value="' + esc(S.rq) + '"></label></div>';
  h += '<span class="sub">El precio se cambia aquí una sola vez y vale para todas las partidas que usan ese recurso. Si escribes un precio declarado, explica de dónde sale en Sustento. Desvío mayor a ' + fmt(lim, 0) + ' % = por revisar.</span>';
  
  h += grid('recursos', [['precio_declarado', 'Precio declarado', 'num', 'blank0'], ['sustento', 'Sustento', 'text']],
    [['recurso', 'Código', (r) => '<span class="mono">' + esc(r.recurso) + '</span>', 1], ['regimen', 'Rég.', (r) => esc(r.regimen || ''), 1], ['denominacion', 'Denominación', (r) => esc(r.denominacion || ''), 1], ['und', 'Und', (r) => esc(r.und || ''), 1], ['precio_ref', 'Precio ref.', (r) => r.precio_ref ? fmt(r.precio_ref, 4) : '—'], ['fuente', 'Fuente', (r) => esc(r.fuente || '') + (r.fecha_ref ? ' · ' + fdate(r.fecha_ref) : ''), 1], ['precio_usado', 'Precio usado', (r) => fmt(r.precio_usado, 4)], ['desviacion', 'Desvío', (r) => r.desviacion == null || !N(r.precio_declarado) ? '—' : '<span class="st ' + (Math.abs(N(r.desviacion)) > lim ? 'am' : 'ok') + '">' + fmt(r.desviacion, 1) + ' %</span>', 1], ['importe', 'Importe', (r) => fmt(r.importe)], ['alerta', 'Alerta', (r) => r.alerta ? '<span class="st am">' + esc(r.alerta) + '</span>' : '', 1]],
    { idx: idx, main: true, maxh: 640, minw: 1700 });
  return h.replace(/<button class="x" data-del="recursos\|\d+" aria-label="Eliminar fila">×<\/button>/g, '');
}
function tControles() {
  const cs = D.controles || [];
  let h = '<div class="row">' + (D.docstatus === 0 ? '<button class="btn" data-act="calcular">Recalcular controles</button><button class="btn ok" data-act="validar"' + (N(D.errores) ? ' disabled title="Corrige los errores primero"' : '') + '>Validar propuesta</button>' : '') + '</div>';
  h += N(D.errores) ? '<div class="msg r">Hay ' + D.errores + ' controles en ERROR. La propuesta no se puede validar hasta corregirlos.</div>' : '<div class="msg g">Sin errores. ' + (N(D.por_revisar) ? D.por_revisar + ' controles por revisar (se cierra con sustento).' : 'Lista para validar.') + '</div>';
  h += '<div class="tw"><table><thead><tr><th>N.º</th><th>Control</th><th class="n">Valor</th><th>Debe ser</th><th>Estado</th><th>Qué hacer si no cumple</th></tr></thead><tbody>' +
    cs.map((c) => '<tr><td>' + esc(c.n) + '</td><td>' + esc(c.control) + '</td><td class="n">' + esc(c.valor) + '</td><td>' + esc(c.debe_ser) + '</td><td><span class="st ' + (c.estado === 'ERROR' ? 'rd' : (c.estado === 'REVISAR' ? 'am' : 'ok')) + '">' + esc(c.estado) + '</span></td><td class="sub">' + esc(c.estado === 'OK' ? '' : c.que_hacer) + '</td></tr>').join('') + '</tbody></table></div>';
  return h;
}
function setVal(t, i, f, v) {
  if (t === '_doc') { D[f] = v; if (f === 'linea_negocio' || f === 'modalidad' || f === 'plazo_meses') { syncLinea(true); syncMeses(); } return; }
  const r = D[t][+i]; if (!r) return;
  if (t === 'partidas' && f === 'clave') { const old = r.clave; (D.apu || []).forEach((a) => { if (a.clave === old) a.clave = v; }); if (S.partida === old) S.partida = v; }
  r[f] = v;
}
const NUMF = { metrado: 1, rendimiento: 1, jornada: 1, cuadrilla: 1, cantidad: 1, meses: 1, precio_declarado: 1, utilidad_adoptada: 1, contingencia_adoptada: 1, precio_adoptado: 1, igv: 1, venta_b: 1, venta_c: 1, tipo_cambio: 1, plazo_meses: 1, pct_garantizado: 1, tasa_anual: 1 };
function nuevaFila(t) {
  const c0 = 'MADRE', f0 = (opsFase().find((f) => !MS_ESG(f)) || opsFase()[0] || ''), i0 = (opsItem()[0] || '00');
  if (t === 'apu') return { clave: S.partida, recurso: '', cuadrilla: 0, cantidad: 0, und_origen: '' };
  if (t === 'partidas') { let n = (D.partidas || []).length + 1, k; do { k = 'P' + String(n++).padStart(3, '0'); } while ((D.partidas || []).some((p) => p.clave === k)); return { clave: k, cotizacion: c0, item: i0, fase: f0, codigo_cliente: '', descripcion: '', und: '', metrado: 0, pase_directo: 0 }; }
  if (t === 'sin_apu') return { cotizacion: c0, item: i0, fase: MS_GDE(D), rubro: '', recurso: '', cantidad: 1, meses: 0, depende_plazo: 0, pase_directo: 0, precio_declarado: 0 };
  if (t === 'fases') return { codigo: (FASES.find((f) => !opsFase().includes(f.name)) || {}).name || '', nombre: '' };
  if (t === 'items') return { codigo: '', entregable: '', tag: '' };
  if (t === 'cotizaciones') return { cotizacion: COTS.find((c) => !opsCot().includes(c)) || 'H6', alcance: '', linea: '', regimen: '', utilidad_adoptada: 0 };
  if (t === 'proporcionales') return { concepto: '', partida: '8.01', pct_garantizado: 0, tasa_anual: 0, meses: 0 };
  return {};
}
function recalcPronto() { clearTimeout(calcTimer); calcTimer = setTimeout(async () => { try { await calc(); } catch (e) { console.error(e); } await render(); }, 350); }
async function pegar(t) {
  const desc = { partidas: 'hoja Partidas del F-02, columnas A a J: Clave · Cotización · Ítem · Fase · Código del cliente · Descripción interna · Descripción para el cliente · Und · Metrado · Pase directo', apu: 'hoja APU del F-02, columnas A a E: Clave · Código del recurso · Cuadrilla · Cantidad · Und del origen (o, para la partida abierta, sin la Clave)', sin_apu: 'hoja SinAPU del F-02, columnas A a K (o A a V para incluir Código y Descripción del cliente): Cotización · Ítem · Fase · Rubro · Código · Cantidad · Meses · ¿Depende del plazo? · Pase directo · Precio declarado · Sustento', recursos: 'hoja Recursos del F-02, columnas A a M: Código · Régimen · … · Precio declarado (L) · Sustento (M). Solo se toman las filas con precio declarado' }[t];
  const v = await new Promise((res) => { const dlg = new frappe.ui.Dialog({ title: 'Pegar desde Excel', fields: [{ fieldtype: 'HTML', options: '<p class="text-muted">Copia las celdas en Excel (sin títulos) y pégalas aquí. Columnas: <b>' + esc(desc) + '</b></p><p><button type="button" class="btn btn-xs btn-default" onclick="window.__msPlantilla && window.__msPlantilla()">⬇ Descargar plantilla Excel</button> <span class="text-muted small">misma estructura, con listas de esta propuesta</span></p>' }, { fieldname: 'txt', fieldtype: 'Code', label: 'Celdas', reqd: 1 }, { fieldname: 'modo', fieldtype: 'Select', label: 'Qué hacer', options: 'Agregar al final\nReemplazar las filas actuales' + (t === 'apu' ? ' de esta partida' : '') }], primary_action_label: 'Pegar', primary_action: (x) => { dlg.hide(); res(x); } }); dlg.show(); });
  const lines = String(v.txt || '').replace(/\r/g, '').split('\n').filter((l) => l.trim());
  const rows = lines.map((l) => l.split('\t').map((c) => c.trim()));
  const rep = String(v.modo).indexOf('Reemplazar') === 0;
  let n = 0;
  const SI = (x) => /^(s[ií]|si|1|x|true)$/i.test(String(x || '').trim());
  const ESCOT = (x) => /^(MADRE|H\d)$/i.test(String(x || '').trim());
  if (t === 'partidas' && rows.length && rows[0].length >= 9 && ESCOT(rows[0][1])) {
    // formato del F-02: Clave · Cotización · Ítem · Fase · Código cliente · Descripción · Descripción cliente · Und · Metrado · Pase directo
    if (rep) { const keep = new Set(rows.map((c) => c[0])); D.partidas = []; D.apu = (D.apu || []).filter((a) => keep.has(a.clave)); }
    rows.forEach((c) => { if (!c[0] || !ESCOT(c[1])) return; const r = nuevaFila('partidas'); Object.assign(r, { clave: c[0], cotizacion: c[1].toUpperCase(), item: c[2] || '00', fase: c[3] || r.fase, codigo_cliente: c[4] || '', descripcion: c[5] || '', descripcion_cliente: c[6] || '', und: c[7] || '', metrado: num(c[8]), pase_directo: SI(c[9]) ? 1 : 0 }); D.partidas.push(r); n++; });
  } else if (t === 'sin_apu' && rows.length && rows[0].length >= 10 && ESCOT(rows[0][0])) {
    // formato del F-02: Cotización · Ítem · Fase · Rubro · Código · Cantidad · Meses · ¿Depende del plazo? · Pase directo · Precio declarado · Sustento … (U) Código cliente · (V) Descripción cliente
    if (rep) D.sin_apu = [];
    rows.forEach((c) => { if (!c[4] || !ESCOT(c[0])) return; const r = nuevaFila('sin_apu'); Object.assign(r, { cotizacion: c[0].toUpperCase(), item: c[1] || '00', fase: c[2] || MS_GDE(D), rubro: c[3] || '', recurso: c[4].replace(/\./g, ''), cantidad: num(c[5]), meses: num(c[6]), depende_plazo: SI(c[7]) ? 1 : 0, pase_directo: SI(c[8]) ? 1 : 0, precio_declarado: num(c[9]), sustento: c[10] || '', codigo_cliente: c[20] || '', descripcion_cliente: c[21] || '' }); D.sin_apu.push(r); n++; });
  } else if (t === 'recursos') {
    D.recursos = D.recursos || [];
    rows.forEach((c) => { const cod = (c[0] || '').replace(/\./g, ''); const pd = num(c[11]); if (!cod || !pd) return; const reg = (c[1] || '').trim(); let r = D.recursos.find((x) => x.recurso === cod && (x.regimen || '') === reg); if (!r) { r = { recurso: cod, regimen: reg }; D.recursos.push(r); } r.precio_declarado = pd; r.sustento = c[12] || r.sustento || ''; n++; });
  } else if (t === 'partidas') {
    if (rep) { const keep = new Set(rows.map((c) => c[0])); D.partidas = []; D.apu = (D.apu || []).filter((a) => keep.has(a.clave)); }
    rows.forEach((c) => { if (!c[0]) return; const r = nuevaFila('partidas'); r.clave = c[0]; r.codigo_cliente = c[1] || ''; r.descripcion = c[2] || ''; r.und = c[3] || ''; r.metrado = num(c[4]); if (c[5]) r.fase = c[5].padStart(2, '0').replace(/^0G$/, 'GG'); if (c[6]) r.cotizacion = c[6].toUpperCase(); if (c[7]) r.item = c[7]; D.partidas.push(r); n++; });
  } else if (t === 'apu') {
    const conClave = rows.length && rows[0].length >= 5;
    if (rep) D.apu = (D.apu || []).filter((a) => conClave ? !rows.some((c) => c[0] === a.clave) : a.clave !== S.partida);
    rows.forEach((c) => { const o = conClave ? c : [S.partida].concat(c); if (!o[1]) return; D.apu.push({ clave: o[0], recurso: o[1].replace(/\./g, ''), cuadrilla: num(o[2]), cantidad: num(o[3]), und_origen: o[4] || '' }); n++; });
  } else if (t === 'sin_apu') {
    if (rep) D.sin_apu = [];
    rows.forEach((c) => { if (!c[3]) return; const r = nuevaFila('sin_apu'); r.cotizacion = (c[0] || 'MADRE').toUpperCase(); r.fase = c[1] || MS_GDE(D); r.rubro = c[2] || ''; r.recurso = c[3].replace(/\./g, ''); r.cantidad = num(c[4]); r.meses = num(c[5]); r.precio_declarado = num(c[6]); r.codigo_cliente = c[7] || ''; r.descripcion_cliente = c[8] || ''; D.sin_apu.push(r); n++; });
  }
  dirty = true; toast(n + ' filas pegadas'); await calc(); await render();
}

// sugerencias de recurso
let sugBox = null, sugTimer = null, sugFor = null;
function cerrarSug() { if (sugBox) { sugBox.remove(); sugBox = null; } sugFor = null; }
async function sugerir(inp) {
  const q = inp.value.trim(); if (q.length < 2) { cerrarSug(); return; }
  const qq = q.replace(/\./g, '');
  const r = await call('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_estado_catalogo'], or_filters: [['item_name', 'like', '%' + q + '%'], ['item_code', 'like', qq + '%']], limit_page_length: 15, order_by: 'item_code asc' });
  if (R.activeElement !== inp) return;
  cerrarSug(); sugFor = inp;
  sugBox = document.createElement('div'); sugBox.className = 'sug';
  const rc = inp.getBoundingClientRect(); sugBox.style.left = rc.left + 'px'; sugBox.style.top = (rc.bottom + 2) + 'px';
  sugBox.innerHTML = r.length ? r.map((x) => '<button data-pick="' + esc(x.item_code) + '"><b class="mono">' + esc(x.item_code) + '</b> · ' + esc(x.item_name) + '<small>' + esc(x.stock_uom) + (x.metasil_estado_catalogo && x.metasil_estado_catalogo !== 'Vigente' ? ' · ' + esc(x.metasil_estado_catalogo) : '') + '</small></button>').join('') : '<button disabled>Sin resultados · pide el alta en “Altas de recursos”</button>';
  R.querySelector('.app').appendChild(sugBox);
}


// ---------- buscador de recursos (ventana emergente) ----------
let PK = null, pkEl = null, pkTimer = null;
const PK_G = [['Todos', 'Todos'], ['10', 'Personal'], ['20', 'Materiales'], ['30', 'Equipos de procura'], ['40', 'Servicios de terceros'], ['50', 'Servicios internos'], ['60', 'Equipos propios'], ['70', 'Campo y movilización'], ['80', 'Seguros']];
function pkPrecio(r) {
  if (N(r.metasil_tarifa_rg) || N(r.metasil_tarifa_cc)) return ['S/ ' + fmt(N(r.metasil_tarifa_rg) || N(r.metasil_tarifa_cc)) + ' /h', '<span class="st ok">Escalafón</span>'];
  if (N(r.metasil_tarifa_equipo)) return ['S/ ' + fmt(r.metasil_tarifa_equipo) + ' /h', '<span class="st ok">Tarifario</span>'];
  if (N(r.metasil_precio_ref)) { const e = r.metasil_estado_precio || 'Vigente'; return [(r.metasil_moneda_ref || 'S/') + ' ' + fmt(r.metasil_precio_ref), '<span class="st ' + (e === 'Vigente' ? 'ok' : 'am') + '">' + esc(e) + '</span>']; }
  return ['—', '<span class="st rd">Sin precio</span>'];
}
async function abrirBuscador(o) {
  PK = Object.assign({ q: '', g: 'Todos', rows: [], sel: new Map(), cargando: true }, o);
  if (!pkEl) {
    pkEl = document.createElement('div'); R.appendChild(pkEl);
    pkEl.addEventListener('click', pkClick); pkEl.addEventListener('input', pkInput); pkEl.addEventListener('keydown', pkKey);
  }
  pkPintar(true); await pkBuscar();
}
function cerrarBuscador() { PK = null; if (pkEl) pkEl.innerHTML = ''; }

// ---------- Nuevo recurso: alta en el catálogo desde el sistema (código sugerido por familia) ----------
async function nuevoRecurso(o) {
  o = o || {};
  const X = (m, a) => frappe.xcall(m, a || {});
  const E = (s) => frappe.utils.escape_html(String(s == null ? '' : s));
  const enProp = o.modo === 'propuesta';
  let sib = null, pcOk = false, d = null;
  const sugerir = async () => {
    const fam = String(d.get_value('familia') || ''); const fc = fam.slice(0, 10);
    if (!/^\d{10}$/.test(fc)) { d.set_value('codigo', ''); d.set_value('partida', ''); return; }
    let rows = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'stock_uom', 'is_stock_item', 'metasil_naturaleza'], filters: [['item_code', 'like', fc + '%']], order_by: 'item_code desc', limit_page_length: 1 });
    sib = rows[0] || null;
    let n = sib ? (parseInt(String(sib.item_code).slice(10), 10) || 0) + 1 : 1;
    if (!sib) { const r2 = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'stock_uom', 'is_stock_item', 'metasil_naturaleza'], filters: [['item_code', 'like', fc.slice(0, 7) + '%']], order_by: 'item_code desc', limit_page_length: 1 }); sib = r2[0] || null; }
    let code = fc + String(n).padStart(4, '0');
    for (let k = 0; k < 20 && await frappe.db.exists('Item', code); k++) { n++; code = fc + String(n).padStart(4, '0'); }
    const pc = fc.slice(0, 4); pcOk = !!(await frappe.db.exists('Partida de Control', pc));
    d.set_value('codigo', code); d.set_value('partida', pc[0] + '.' + pc.slice(2, 4) + ' (' + pc + ')');
    if (sib) { if (!d.get_value('und')) d.set_value('und', sib.stock_uom); if (!d.get_value('naturaleza')) d.set_value('naturaleza', sib.metasil_naturaleza || ''); }
    parecidos();
  };
  const parecidos = async () => {
    const nm = String(d.get_value('nombre') || '').trim().toUpperCase(); const box = d.fields_dict.par.$wrapper;
    const fc = String(d.get_value('familia') || '').slice(0, 10);
    const pal = nm.split(/[^A-Z0-9ÁÉÍÓÚÑ\/]+/).filter((w) => w.length > 3 && ['PARA', 'CON', 'TIPO', 'MARCA'].indexOf(w) < 0).slice(0, 3);
    let mismos = [], fam = [];
    if (pal.length) mismos = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_estado_catalogo'], filters: pal.map((w) => ['item_name', 'like', '%' + w + '%']), limit_page_length: 5 });
    if (/^\d{10}$/.test(fc)) fam = await X('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_estado_catalogo'], filters: [['item_code', 'like', fc + '%']], order_by: 'item_code asc', limit_page_length: 6 });
    const li = (r) => '<b>' + E(r.item_code) + '</b> · ' + E(r.item_name) + ' · ' + E(r.stock_uom) + (r.metasil_estado_catalogo && r.metasil_estado_catalogo !== 'Vigente' ? ' · <i>' + E(r.metasil_estado_catalogo) + '</i>' : '');
    let h = '';
    if (mismos.length) h += '<div class="alert alert-warning" style="font-size:12px;margin:0 0 6px;padding:6px 10px">¿Ya existe? Nombres parecidos en el catálogo:<br>' + mismos.map(li).join('<br>') + '</div>';
    if (fam.length) h += '<div class="text-muted" style="font-size:12px;margin:0 0 8px">En esta familia ya hay:<br>' + fam.map(li).join('<br>') + '</div>';
    if (!h && nm.length >= 3) h = '<div class="text-muted" style="font-size:12px;margin:0 0 8px">No hay recursos con un nombre parecido.</div>';
    box.html(h);
  };
  const fields = [
    { fieldtype: 'HTML', fieldname: 'ayuda', options: '<p class="text-muted" style="font-size:13px">Elige la <b>familia</b> del catálogo (10 dígitos) y el sistema propone el <b>siguiente código libre</b> de 14 dígitos y su partida de control. El recurso queda como <b>Alta solicitada</b>: se puede usar de inmediato' + (enProp ? ' en esta propuesta' : '') + ' y Oficina Técnica lo aprueba en «Altas de recursos».</p>' },
    { fieldtype: 'Link', fieldname: 'familia', label: 'Familia del catálogo', options: 'Item Group', reqd: 1, get_query: () => ({ filters: [['Item Group', 'name', 'like', '__________ · %']] }), onchange: () => sugerir() },
    { fieldtype: 'Data', fieldname: 'codigo', label: 'Código propuesto', read_only: 1 },
    { fieldtype: 'Data', fieldname: 'partida', label: 'Partida de control', read_only: 1 },
    { fieldtype: 'Column Break' },
    { fieldtype: 'Data', fieldname: 'nombre', label: 'Denominación', reqd: 1, default: o.q && !/^\d+$/.test(o.q) ? String(o.q).toUpperCase() : '', onchange: () => parecidos() },
    { fieldtype: 'HTML', fieldname: 'par' },
    { fieldtype: 'Link', fieldname: 'und', label: 'Unidad', options: 'UOM', reqd: 1 },
    { fieldtype: 'Select', fieldname: 'naturaleza', label: 'Naturaleza', options: '\nArtículo\nServicio\nCargo\nConcepto' },
    { fieldtype: 'Section Break', label: enProp ? 'Precio para esta propuesta' : 'Precio de referencia (opcional)' },
    { fieldtype: 'Float', fieldname: 'precio', label: enProp ? 'Precio declarado (' + (o.moneda || 'moneda de la propuesta') + ')' : 'Precio de referencia', precision: 4 },
    enProp ? { fieldtype: 'Float', fieldname: 'cantidad', label: o.dest === 'apu' ? 'Cantidad por unidad de la partida' : 'Cantidad', hidden: !o.dest || o.dest === 'fila' ? 1 : 0, precision: 4 } : { fieldtype: 'Select', fieldname: 'moneda', label: 'Moneda', options: 'US$\nS/', default: 'US$' },
    { fieldtype: 'Column Break' },
    { fieldtype: 'Data', fieldname: 'sustento', label: enProp ? 'Sustento del precio (obligatorio si hay precio)' : 'Fuente del precio' },
    { fieldtype: 'Data', fieldname: 'motivo', label: 'Motivo del alta', default: o.motivo || '' },
  ];
  return new Promise((resolve) => {
    let ok = false;
    d = new frappe.ui.Dialog({ title: 'Nuevo recurso del catálogo', size: 'large', fields: fields,
      primary_action_label: enProp && o.dest && o.dest !== 'fila' ? 'Crear y agregar' : 'Crear recurso',
      primary_action: async (v) => {
        const code = String(d.get_value('codigo') || '');
        if (!/^\d{14}$/.test(code)) { frappe.msgprint('Elige una familia de 10 dígitos para generar el código.'); return; }
        if (v.precio && enProp && !String(v.sustento || '').trim()) { frappe.msgprint('Escribe el sustento del precio (cotización, contrato o estimación).'); return; }
        const doc = { doctype: 'Item', item_code: code, item_name: String(v.nombre).toUpperCase().trim().slice(0, 140), item_group: v.familia, stock_uom: v.und,
          is_stock_item: sib ? (sib.is_stock_item ? 1 : 0) : (v.naturaleza === 'Artículo' ? 1 : 0), metasil_naturaleza: v.naturaleza || '', metasil_estado_catalogo: 'Alta solicitada', metasil_motivo_alta: v.motivo || '' };
        if (pcOk) doc.metasil_partida_control = code.slice(0, 4);
        if (!enProp && v.precio) Object.assign(doc, { metasil_precio_ref: v.precio, metasil_moneda_ref: v.moneda || 'US$', metasil_fuente_ref: v.sustento || '', metasil_fecha_ref: frappe.datetime.get_today(), metasil_estado_precio: 'Vigente' });
        try { await X('frappe.client.insert', { doc: doc }); }
        catch (e) { await sugerir(); frappe.msgprint('No se pudo crear el recurso (' + E(e && e.message || e) + '). Revisa el código propuesto e inténtalo de nuevo.'); return; }
        ok = true; d.hide(); resolve({ code: code, nombre: doc.item_name, precio: v.precio || 0, sustento: v.sustento || '', cantidad: v.cantidad || 0 });
      } });
    d.onhide = () => { if (!ok) resolve(null); };
    d.show();
    if (o.familia) d.set_value('familia', o.familia);
    if (d.get_value('nombre')) parecidos();
  });
}

async function altaDesdePropuesta(o) {
  o = o || {};
  if (!D || RO()) { const r0 = await nuevoRecurso({ modo: 'catalogo' }); if (r0) toast('Recurso ' + r0.code + ' creado · alta solicitada'); return; }
  if (o.dest === 'apu' && !S.partida) { frappe.msgprint('Elige primero la partida a la que agregarás el recurso.'); return; }
  const r = await nuevoRecurso({ modo: 'propuesta', dest: o.dest, q: o.q || '', moneda: D.moneda, motivo: 'Propuesta ' + D.name });
  if (!r) return;
  delete CAT[r.code];
  if (o.dest === 'apu') D.apu.push({ clave: S.partida, recurso: r.code, cuadrilla: 0, cantidad: num(r.cantidad), und_origen: '' });
  else if (o.dest === 'sin_apu') { const x = nuevaFila('sin_apu'); x.recurso = r.code; x.cantidad = num(r.cantidad) || 1; D.sin_apu.push(x); }
  else if (o.dest === 'fila' && o.t != null) setVal(o.t, o.i, 'recurso', r.code);
  dirty = true; await calc();
  if (r.precio) {
    let hay = false; (D.recursos || []).forEach((x) => { if (x.recurso === r.code) { x.precio_declarado = r.precio; x.sustento = r.sustento; hay = true; } });
    if (!hay) { D.recursos = D.recursos || []; D.recursos.push({ recurso: r.code, regimen: '', precio_declarado: r.precio, sustento: r.sustento }); }
    await calc();
  }
  await render(); toast('Recurso ' + r.code + ' creado · alta solicitada' + (o.dest && o.dest !== 'fila' ? ' y agregado' : ''));
}
// ---------- Plantillas Excel: escritor .xlsx mínimo (sin librerías externas) ----------
async function xlsxBytes(hojas) {
  const enc = new TextEncoder();
  const X = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colL = (n) => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00##"/></numFmts>' +
    '<fonts count="6"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF15212E"/><name val="Calibri"/></font><font><sz val="9"/><color rgb="FF5B6573"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF0E7490"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF8D97A3"/><name val="Calibri"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E7490"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF1F4"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF8E7"/></patternFill></fill></fills>' +
    '<borders count="2"><border/><border><left style="thin"><color rgb="FFD9DEE5"/></left><right style="thin"><color rgb="FFD9DEE5"/></right><top style="thin"><color rgb="FFD9DEE5"/></top><bottom style="thin"><color rgb="FFD9DEE5"/></bottom></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + // 0 normal
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" xfId="0"><alignment wrapText="1" vertical="center" horizontal="center"/></xf>' + // 1 título de columna
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1" xfId="0"/>' + // 2 título de hoja
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" xfId="0"/>' + // 3 texto (códigos)
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" applyFont="1" applyAlignment="1" xfId="0"><alignment wrapText="1" vertical="top"/></xf>' + // 4 nota
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1" xfId="0"/>' + // 5 destacado
    '<xf numFmtId="0" fontId="5" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" xfId="0"><alignment wrapText="1" vertical="center" horizontal="center"/></xf>' + // 6 columna que no se usa
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" xfId="0"/>' + // 7 número
    '<xf numFmtId="0" fontId="0" fillId="4" borderId="0" applyFill="1" xfId="0"/>' + // 8 crema
    '<xf numFmtId="49" fontId="0" fillId="4" borderId="0" applyNumberFormat="1" applyFill="1" xfId="0"/>' + // 9 texto crema
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const sheetXml = (h) => {
    const cols = (h.cols || []).map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.w || 12) + '"' + (c.s ? ' style="' + c.s + '"' : '') + ' customWidth="1"/>').join('');
    const rows = (h.rows || []).map((r, ri) => {
      if (!r) return '';
      const cells = r.map((c, ci) => {
        if (c == null || c === '') return '';
        const o = typeof c === 'object' ? c : { v: c };
        const ref = colL(ci) + (ri + 1); const s = o.s != null ? ' s="' + o.s + '"' : '';
        if (o.f) return '<c r="' + ref + '"' + s + '><f>' + X(o.f) + '</f></c>';
        if (o.v == null || o.v === '') return '<c r="' + ref + '"' + s + '/>';
        if (typeof o.v === 'number' && isFinite(o.v)) return '<c r="' + ref + '"' + s + '><v>' + o.v + '</v></c>';
        return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + X(o.v) + '</t></is></c>';
      }).join('');
      return '<row r="' + (ri + 1) + '"' + (h.alto && h.alto[ri] ? ' ht="' + h.alto[ri] + '" customHeight="1"' : '') + '>' + cells + '</row>';
    }).join('');
    const fr = h.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + (h.freeze - 1) + '" topLeftCell="A' + h.freeze + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
    const mg = (h.merges || []).length ? '<mergeCells count="' + h.merges.length + '">' + h.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '';
    const dv = (h.dv || []).length ? '<dataValidations count="' + h.dv.length + '">' + h.dv.map((d) => '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + d.sqref + '"><formula1>' + (d.ref ? X(d.ref) : '"' + X(d.list.join(',')) + '"') + '</formula1></dataValidation>').join('') + '</dataValidations>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + fr + (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + rows + '</sheetData>' + (h.filtro ? '<autoFilter ref="' + h.filtro + '"/>' : '') + mg + dv + '</worksheet>';
  };
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + hojas.map((h, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + hojas.map((h, i) => '<sheet name="' + X(h.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + hojas.map((h, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (hojas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', styles],
  ].concat(hojas.map((h, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(h)]));
  // zip sin compresión
  const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const parts = [], central = []; let off = 0;
  for (const [name, txt] of files) {
    const nb = enc.encode(name), raw = enc.encode(txt), cr = crc(raw);
    let db = raw, met = 0;
    try { if (typeof CompressionStream !== 'undefined') { db = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); met = 8; } } catch (e) { db = raw; met = 0; }
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, met, true); lh.setUint32(14, cr, true); lh.setUint32(18, db.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, db);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, met, true); ch.setUint32(16, cr, true); ch.setUint32(20, db.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);
    off += 30 + nb.length + db.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function xlsxDescargar(nombre, hojas) {
  const b = await xlsxBytes(hojas); const u = URL.createObjectURL(b); const a = document.createElement('a');
  a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1500);
}
// arma una hoja de carga con el formato del F-02: título (1), ayuda (2), aviso (3), notas por columna (4), títulos (5), datos desde la fila 6
function hojaCarga(nombre, titulo, ayuda, cols, datos, dvs, fx) {
  const rows = [[{ v: titulo, s: 2 }], [{ v: ayuda, s: 4 }], [{ v: '▼ Llena desde la fila 6 (celdas crema). Para cargar: selecciona las filas llenas SIN los títulos, Ctrl+C, y en el ERP «Pegar desde Excel» → Ctrl+V. Las columnas grises no se llenan.', s: 5 }],
    cols.map((c) => ({ v: c.nota || '', s: 4 })), cols.map((c) => ({ v: c.t, s: c.uso === false ? 6 : 1 }))];
  for (let k = 0; k < 4; k++) { while (rows[k].length < cols.length) rows[k].push({ v: '', s: 0 }); }
  (datos || []).forEach((r) => rows.push(r.map((v, i) => ({ v: v == null ? '' : v, s: cols[i] && cols[i].txt ? 9 : (typeof v === 'number' ? 7 : 0) }))));
  const n = Math.max(400, (datos || []).length + 200);
  Object.keys(fx || {}).forEach((ci) => { for (let k = 0; k < n; k++) { const ri = 5 + k; rows[ri] = rows[ri] || []; rows[ri][+ci] = { f: fx[ci](6 + k), s: 0 }; } });
  return { name: nombre, rows: rows, freeze: 6, alto: { 1: 42, 3: 60, 4: 34 }, merges: ['A2:' + String.fromCharCode(64 + Math.min(cols.length, 12)) + '2', 'A3:' + String.fromCharCode(64 + Math.min(cols.length, 12)) + '3'],
    cols: cols.map((c) => ({ w: c.w, s: c.txt ? 9 : (c.uso === false ? 0 : 8) })), dv: (dvs || []).map((d) => ({ sqref: d.col + '6:' + d.col + (5 + n), list: d.list, ref: d.ref })) };
}
// plantilla de carga del presupuesto (formato F-02), vacía o con los datos de la propuesta abierta
async function plantillaPresupuesto(conDatos) {
  frappe.show_alert({ message: 'Preparando la plantilla con el catálogo del sistema…', indicator: 'blue' }, 4);
  let cat = [];
  try { cat = await frappe.xcall('frappe.client.get_list', { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_partida_control', 'metasil_estado_catalogo', 'metasil_precio_ref', 'metasil_moneda_ref', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_tarifa_equipo'], filters: [['metasil_estado_catalogo', '!=', 'Cerrado']], order_by: 'item_code asc', limit_page_length: 0 }); } catch (e) { cat = []; }
  cat = cat.filter((r) => /^\d{14}$/.test(r.item_code || ''));
  const P = D || {}; const si = (x) => (x ? 'Sí' : 'No');
  const cots = (P.cotizaciones || []).length ? P.cotizaciones.map((c) => [c.cotizacion, (c.linea || '') + ' · ' + (c.alcance || '')]) : [['MADRE', 'Cotización madre']].concat([1, 2, 3, 4, 5, 6].map((k) => ['H' + k, 'Hija ' + k]));
  const items = (P.items || []).length ? P.items.map((i) => [i.codigo, (i.entregable || '') + (i.fase ? ' · fase ' + i.fase : '')]) : [['00', 'Todo el presupuesto, sin atribución a un entregable']];
  const fases = (P.fases || []).length ? P.fases.map((f) => [f.codigo, (f.nombre || '') + ' · ' + (f.ambito || 'MADRE')]) : [['E', 'Ingeniería'], ['P', 'Procura'], ['C', 'Construcción y montaje'], ['M', 'Puesta en marcha'], ['GP', 'Gestión de proyecto'], ['GG', 'Gastos generales'], ['IF', 'Ingeniería de fabricación'], ['PF', 'Procura de fabricación'], ['HA', 'Habilitación'], ['SD', 'Soldadura'], ['EP', 'Escoriado y pintura'], ['GF', 'Gestión de fabricación y calidad'], ['IG', 'Ingeniería'], ['IV', 'Investigación']];
  const lst = [[{ v: 'VALORES VÁLIDOS ' + (P.name ? 'DE ' + P.name : '(genéricos)'), s: 2 }], [{ v: 'Las listas desplegables de las otras hojas salen de aquí. Si agregas ítems o hijas en el ERP, descarga otra vez la plantilla.', s: 4 }], [],
    [{ v: 'Cotización', s: 1 }, { v: 'Descripción', s: 1 }, '', { v: 'Ítem', s: 1 }, { v: 'Entregable', s: 1 }, '', { v: 'Fase', s: 1 }, { v: 'Nombre', s: 1 }, '', { v: 'Sí / No', s: 1 }, '', { v: 'Régimen', s: 1 }]];
  const nmax = Math.max(cots.length, items.length, fases.length, 3);
  for (let k = 0; k < nmax; k++) lst.push([cots[k] ? { v: cots[k][0], s: 3 } : '', cots[k] ? cots[k][1] : '', '', items[k] ? { v: items[k][0], s: 3 } : '', items[k] ? items[k][1] : '', '', fases[k] ? { v: fases[k][0], s: 3 } : '', fases[k] ? fases[k][1] : '', '', ['Sí', 'No', ''][k] || '', '', ['CC', 'RG', '—'][k] || '']);
  const R = (col, n) => 'Listas!$' + col + '$5:$' + col + '$' + (4 + n);
  const dCot = R('A', cots.length), dIt = R('D', items.length), dFa = R('G', fases.length), dSN = 'Listas!$J$5:$J$6', dRg = 'Listas!$L$5:$L$7';
  const g = (t) => ({ t: t, w: 11, uso: false, nota: 'Informativo: no se pega (lo calcula el ERP).' });
  const NC = cat.length + 5;
  const VL = (col, k) => (r) => 'IF(' + col + r + '="","",IFERROR(VLOOKUP(' + col + r + ',Catalogo!$A$6:$E$' + NC + ',' + k + ',FALSE),"NO EXISTE EN EL CATÁLOGO"))';
  const VL2 = (col, k) => (r) => 'IF(' + col + r + '="","",IFERROR(VLOOKUP(' + col + r + ',Catalogo!$A$6:$E$' + NC + ',' + k + ',FALSE),""))';
  const hP = hojaCarga('Partidas', 'PARTIDAS · ERP › Oficina Técnica › Partidas › Pegar desde Excel (columnas A a J)',
    'Una fila por partida. La Clave es única (P001, P002…) y la usa el APU. Una partida del cliente que se fabrica en una hija y se monta en la madre va en dos filas con el mismo código del cliente y el mismo metrado.',
    [{ t: 'Clave', w: 9, txt: 1, nota: 'Única: P001, P002…' }, { t: 'Cotización', w: 11, nota: 'MADRE o la hija (lista)' }, { t: 'Ítem', w: 8, txt: 1, nota: 'Ítem de la madre (lista)' }, { t: 'Fase', w: 7, txt: 1, nota: 'Fase de la madre o de la hija (lista)' },
      { t: 'Código del cliente', w: 13, txt: 1, nota: 'Ej. 01.01.01. Sin código no sale en el cuadro de precios.' }, { t: 'Descripción interna', w: 44 }, { t: 'Descripción para el cliente', w: 34, nota: 'Opcional' }, { t: 'Und', w: 7 }, { t: 'Metrado', w: 11 }, { t: 'Pase directo', w: 9, nota: 'Sí / No' }],
    conDatos ? (P.partidas || []).map((r) => [r.clave, r.cotizacion, r.item, r.fase, r.codigo_cliente, r.descripcion, r.descripcion_cliente, r.und, r.metrado, si(r.pase_directo)]) : [],
    [{ col: 'B', ref: dCot }, { col: 'C', ref: dIt }, { col: 'D', ref: dFa }, { col: 'J', ref: dSN }]);
  const hA = hojaCarga('APU', 'APU · ERP › Oficina Técnica › APU › Pegar desde Excel (columnas A a E)',
    'Una fila por recurso y por partida. El precio NO se escribe: sale del catálogo o del precio declarado. Consumibles y herramientas en %MO: la cantidad es el porcentaje (3 = 3 % de la mano de obra de la partida).',
    [{ t: 'Clave', w: 9, txt: 1, nota: 'La de la hoja Partidas' }, { t: 'Código del recurso', w: 17, txt: 1, nota: '14 dígitos. Si no existe: «+ Nuevo recurso» en el ERP.' }, { t: 'Cuadrilla', w: 9 }, { t: 'Cantidad', w: 10, nota: 'Por unidad de la partida' }, { t: 'Und del origen', w: 9, nota: 'Igual a la del catálogo' }, Object.assign(g('Denominación (del catálogo)'), { w: 40, nota: 'Sale sola de la hoja Catalogo al escribir el código.' }), Object.assign(g('Und del catálogo'), { w: 9 }), Object.assign(g('Estado en catálogo'), { w: 12 })],
    conDatos ? (P.apu || []).map((r) => [r.clave, r.recurso, r.cuadrilla, r.cantidad, r.und_origen]) : [], [], { 5: VL('B', 2), 6: VL2('B', 3), 7: VL2('B', 5) });
  const hS = hojaCarga('SinAPU', 'COSTOS SIN APU · ERP › Oficina Técnica › Costos sin APU › Pegar desde Excel (columnas A a V)',
    'Gastos generales, staff y equipos por mes, compras directas (OC) y costos de las hijas sin APU. Con unidad HH o HM: importe = cantidad × meses × 180.857 h × precio. Las columnas grises L a T no se llenan.',
    [{ t: 'Cotización', w: 10, nota: 'Lista' }, { t: 'Ítem', w: 7, txt: 1 }, { t: 'Fase', w: 7, txt: 1, nota: 'GG para gastos generales' }, { t: 'Rubro', w: 8, txt: 1 }, { t: 'Código del recurso', w: 17, txt: 1 }, { t: 'Cantidad', w: 9 }, { t: 'Meses', w: 7 }, { t: '¿Depende del plazo?', w: 9, nota: 'Sí / No' }, { t: 'Pase directo', w: 8, nota: 'Sí / No' }, { t: 'Precio declarado', w: 11, nota: 'Opcional' }, { t: 'Sustento', w: 36, nota: 'Obligatorio si hay precio' },
      g('Régimen'), g('Denominación'), g('Und'), g('Precio'), g('Importe'), g('Partida'), g('Partida madre'), g('Factor interno'), g('Importe madre'), { t: 'Código del cliente', w: 13, txt: 1, nota: 'Para costo directo que va al cuadro' }, { t: 'Descripción para el cliente', w: 30 }],
    conDatos ? (P.sin_apu || []).map((r) => [r.cotizacion, r.item, r.fase, r.rubro, r.recurso, r.cantidad, r.meses || '', si(r.depende_plazo), si(r.pase_directo), r.precio_declarado || '', r.sustento, r.regimen, r.denominacion, r.und, r.precio, r.importe, r.partida, r.partida_madre, '', r.importe_madre, r.codigo_cliente, r.descripcion_cliente]) : [],
    [{ col: 'A', ref: dCot }, { col: 'B', ref: dIt }, { col: 'C', ref: dFa }, { col: 'H', ref: dSN }, { col: 'I', ref: dSN }], { 12: VL('E', 2), 13: VL2('E', 3) });
  const ins = { name: 'Instrucciones', cols: [{ w: 6 }, { w: 22 }, { w: 110 }], rows: [
    [{ v: 'PLANTILLA DE CARGA DEL PRESUPUESTO · ERP METASIL', s: 2 }],
    [{ v: (P.name ? 'Propuesta ' + P.name + ' · ' + (P.asunto || '') + (conDatos ? ' · con los datos cargados al ' + frappe.datetime.str_to_user(frappe.datetime.get_today()) : ' · plantilla vacía') : 'Plantilla vacía') + '. Mismo orden de columnas que el MS-OTEC-PR-01-F-02.', s: 4 }], [],
    [{ v: 'Paso', s: 1 }, { v: 'Hoja', s: 1 }, { v: 'Cómo se carga en el ERP', s: 1 }],
    ['1', { v: 'Antes', s: 5 }, 'En «Ítems y presupuestos hijos» arma los ítems y abre los presupuestos hijos (H1, H2…): salen en las listas desplegables de esta plantilla (hoja Listas).'],
    ['2', { v: 'Partidas', s: 5 }, 'Llena desde la fila 6. Selecciona las filas llenas de A a J (sin títulos), Ctrl+C → ERP › Partidas › Pegar desde Excel → Ctrl+V → Agregar o Reemplazar.'],
    ['3', { v: 'APU', s: 5 }, 'Columnas A a E, con la misma Clave de la partida → ERP › APU › Pegar desde Excel.'],
    ['4', { v: 'SinAPU', s: 5 }, 'Columnas A a V → ERP › Costos sin APU › Pegar desde Excel.'],
    ['5', { v: 'Catalogo', s: 5 }, 'Catálogo de recursos del sistema al día de la descarga (' + cat.length + ' códigos vigentes y en alta). Busca aquí el código de 14 dígitos (filtro en la fila 5). Los precios NO se escriben en la plantilla: los toma el ERP. Si un recurso necesita otro precio, se declara en el ERP › Recursos y precios con su sustento.'],
    ['6', { v: 'Controles', s: 5 }, 'Revisa la pestaña Controles: 0 errores. Si un código no existe, créalo en el ERP con «+ Nuevo recurso» y vuelve a pegar.'], [],
    [{ v: 'Reglas', s: 5 }], ['•', '', 'Celdas crema: se llenan. Columnas grises: no (solo mantienen el orden del F-02 o muestran valores calculados).'],
    ['•', '', 'Los códigos de recurso van como texto de 14 dígitos (la plantilla ya tiene ese formato).'],
    ['•', '', 'La Clave de partida no se repite y cada fila del APU debe tener una Clave que exista en Partidas.'],
    ['•', '', 'En el APU no se escribe el precio. %MO: la cantidad es el porcentaje de la mano de obra de la misma partida.'],
    ['•', '', 'En APU, la denominación y la unidad se llenan solas desde la hoja Catalogo: si sale «NO EXISTE EN EL CATÁLOGO», el código está mal o hay que crearlo en el ERP con «+ Nuevo recurso».'],
    ['•', '', 'En SinAPU se puede declarar un precio por fila (columna J) siempre con su sustento.'],
    ['•', '', 'Para corregir una propuesta ya cargada: descarga la plantilla «con los datos actuales», corrige y pega con «Reemplazar las filas actuales».']] };
  const nom = 'Plantilla_presupuesto_' + (P.name ? P.name : 'METASIL') + (conDatos ? '_con_datos' : '') + '.xlsx';
  const cr = [[{ v: 'CATÁLOGO DE RECURSOS DEL SISTEMA · solo consulta (no se pega)', s: 2 }], [{ v: 'Copia del catálogo del ERP al ' + frappe.datetime.str_to_user(frappe.datetime.get_today()) + '. Usa el filtro de la fila 5 para buscar por nombre o código. Precio de referencia en su moneda; tarifas de mano de obra y equipo en S/ por hora.', s: 4 }], [], [],
    ['Código', 'Denominación', 'Und', 'Partida', 'Estado', 'Precio de referencia', 'Moneda', 'Tarifa CC S/ h', 'Tarifa RG S/ h', 'Tarifa equipo S/ h'].map((t) => ({ v: t, s: 1 }))];
  cat.forEach((r) => cr.push([{ v: r.item_code, s: 3 }, r.item_name, r.stock_uom, r.metasil_partida_control, r.metasil_estado_catalogo, r.metasil_precio_ref || '', r.metasil_moneda_ref || '', r.metasil_tarifa_cc || '', r.metasil_tarifa_rg || '', r.metasil_tarifa_equipo || '']));
  const hC = { name: 'Catalogo', rows: cr, freeze: 6, filtro: 'A5:J' + NC, cols: [{ w: 17, s: 3 }, { w: 56 }, { w: 7 }, { w: 8 }, { w: 14 }, { w: 12 }, { w: 7 }, { w: 10 }, { w: 10 }, { w: 10 }] };
  xlsxDescargar(nom, [ins, hP, hA, hS, hC, { name: 'Listas', rows: lst, cols: [{ w: 11 }, { w: 40 }, { w: 2 }, { w: 9 }, { w: 44 }, { w: 2 }, { w: 7 }, { w: 34 }, { w: 2 }, { w: 8 }, { w: 2 }, { w: 9 }] }]);
}
function elegirPlantilla() {
  const tiene = D && ((D.partidas || []).length + (D.apu || []).length + (D.sin_apu || []).length) > 0;
  const d = new frappe.ui.Dialog({ title: 'Plantilla Excel de carga', fields: [{ fieldtype: 'HTML', options: '<p class="text-muted">Una sola plantilla con las hojas Partidas, APU y SinAPU en el orden del F-02, la hoja Catalogo con los recursos del sistema (solo consulta) con listas desplegables de las cotizaciones, ítems y fases de ' + (D ? '<b>' + frappe.utils.escape_html(D.name) + '</b>' : 'la propuesta') + '. Se llena en Excel y se pega en cada pestaña con «Pegar desde Excel».</p>' }],
    primary_action_label: 'Plantilla vacía', primary_action: () => { d.hide(); plantillaPresupuesto(false); } });
  if (tiene) d.set_secondary_action_label('Con los datos actuales'), d.set_secondary_action(() => { d.hide(); plantillaPresupuesto(true); });
  d.show();
}
window.__msPlantilla = () => elegirPlantilla();
async function pkBuscar() {
  if (!PK) return;
  const raw = PK.q.trim(), q = raw.replace(/\./g, '');
  const filters = []; if (PK.g !== 'Todos') filters.push(['item_code', 'like', PK.g + '%']);
  const args = { doctype: 'Item', fields: ['item_code', 'item_name', 'stock_uom', 'metasil_partida_control', 'metasil_naturaleza', 'metasil_estado_catalogo', 'metasil_precio_ref', 'metasil_moneda_ref', 'metasil_estado_precio', 'metasil_tarifa_cc', 'metasil_tarifa_rg', 'metasil_tarifa_equipo'], filters: filters, order_by: 'item_code asc', limit_page_length: 80 };
  if (raw) args.or_filters = [['item_name', 'like', '%' + raw.replace(/\s+/g, '%') + '%'], ['item_code', 'like', q + '%']];
  PK.cargando = true; pkPintar();
  try { PK.rows = await call('frappe.client.get_list', args); } catch (e) { PK.rows = []; }
  if (!PK) return; PK.cargando = false; pkPintar();
}
function pkPintar(foco) {
  if (!PK || !pkEl) return;
  const varios = PK.modo === 'varios';
  const destino = PK.dest === 'apu' ? 'la partida ' + esc(S.partida) : 'Costos sin APU';
  const qi = pkEl.querySelector('#pk-q'); const st = qi ? [qi.selectionStart, qi === R.activeElement] : null;
  pkEl.innerHTML = '<div class="pk-ov"><div class="pk" role="dialog" aria-modal="true" aria-label="Buscar recurso">' +
    '<div class="pk-h"><div><h2>Buscar recurso del catálogo</h2><span class="sub">' + (varios ? 'Marca uno o varios, escribe su cantidad y pulsa Agregar. Se agregan a ' + destino + '.' : 'Toca el recurso para ponerlo en la fila. Enter elige el primero.') + '</span></div><button class="x" data-pk="cerrar" aria-label="Cerrar">×</button></div>' +
    '<div class="pk-s"><input id="pk-q" type="search" value="' + esc(PK.q) + '" placeholder="Nombre o código: soldador, plancha 1/2, 2001…" autocomplete="off"><span class="sub">' + (PK.cargando ? 'Buscando…' : PK.rows.length + (PK.rows.length >= 80 ? '+' : '') + ' resultados') + '</span></div>' +
    '<div class="chips">' + PK_G.map((g) => '<button class="chip" data-pkg="' + g[0] + '" aria-pressed="' + (PK.g === g[0]) + '">' + (g[0] === 'Todos' ? 'Todos' : g[0] + ' · ' + g[1]) + '</button>').join('') + '</div>' +
    '<div class="tw" style="max-height:52vh"><table><thead><tr>' + (varios ? '<th style="width:36px"></th>' : '') + '<th>Código</th><th>Denominación</th><th>Und</th><th>Partida</th><th class="n">Precio de referencia</th><th>Estado</th>' + (varios ? '<th class="n" style="width:120px">Cantidad</th>' : '') + '</tr></thead><tbody>' +
    (PK.rows.length ? PK.rows.map((r) => { const on = PK.sel.has(r.item_code), p = pkPrecio(r);
      return '<tr class="pick' + (on ? ' sel' : '') + '" data-pkr="' + esc(r.item_code) + '">' + (varios ? '<td><input type="checkbox" tabindex="-1"' + (on ? ' checked' : '') + ' style="width:16px;min-height:16px;pointer-events:none"></td>' : '') + '<td class="mono">' + esc(r.item_code) + '</td><td>' + esc(r.item_name) + (r.metasil_estado_catalogo && r.metasil_estado_catalogo !== 'Vigente' ? ' <span class="st gy">' + esc(r.metasil_estado_catalogo) + '</span>' : '') + '</td><td>' + esc(r.stock_uom) + '</td><td class="mono">' + esc(r.metasil_partida_control || '') + '</td><td class="n">' + p[0] + '</td><td>' + p[1] + '</td>' +
        (varios ? '<td class="e">' + (on ? '<input class="gi n" data-pkc="' + esc(r.item_code) + '" value="' + esc(PK.sel.get(r.item_code)) + '" inputmode="decimal" placeholder="0">' : '') + '</td>' : '') + '</tr>'; }).join('') :
      '<tr><td colspan="8" class="empty">' + (PK.cargando ? 'Buscando…' : 'Sin resultados. Prueba con otra palabra o créalo con «+ Nuevo recurso».') + '</td></tr>') + '</tbody></table></div>' +
    (varios ? '<div class="pk-f"><span class="sub"><b>' + PK.sel.size + '</b> seleccionados</span><div class="row"><button class="btn" data-pk="nuevo">+ Nuevo recurso</button><button class="btn" data-pk="cerrar">Cancelar</button><button class="btn pri" data-pk="agregar"' + (PK.sel.size ? '' : ' disabled') + '>Agregar ' + (PK.sel.size || '') + '</button></div></div>' : '<div class="pk-f"><span class="sub">Esc para cerrar</span><div class="row"><button class="btn" data-pk="nuevo">+ Nuevo recurso</button><button class="btn" data-pk="cerrar">Cancelar</button></div></div>') +
    '</div></div>';
  const ni = pkEl.querySelector('#pk-q');
  if (foco || (st && st[1])) { ni.focus(); const pos = st ? st[0] : ni.value.length; try { ni.setSelectionRange(pos, pos); } catch (e) { /* no aplica */ } }
}
function pkElegir(code) {
  const t = PK.t, i = PK.i; cerrarBuscador();
  setVal(t, i, 'recurso', code); dirty = true;
  focusKey = { t: t, i: String(i), f: 'cantidad' };
  calc().then(render);
}
async function pkAgregar() {
  const items = [...PK.sel.entries()]; const dest = PK.dest; cerrarBuscador();
  items.forEach(([code, cant]) => {
    if (dest === 'apu') D.apu.push({ clave: S.partida, recurso: code, cuadrilla: 0, cantidad: num(cant), und_origen: '' });
    else { const r = nuevaFila('sin_apu'); r.recurso = code; r.cantidad = num(cant) || 1; D.sin_apu.push(r); }
  });
  dirty = true; toast(items.length + ' recurso(s) agregados'); await calc(); await render();
}
function pkClick(ev) {
  const t = ev.target.closest('button, tr, .pk-ov'); if (!t || !PK) return;
  if (t.classList.contains('pk-ov') && ev.target === t) { cerrarBuscador(); return; }
  const ds = t.dataset;
  if (ds.pk === 'cerrar') { cerrarBuscador(); return; }
  if (ds.pk === 'agregar') { pkAgregar(); return; }
  if (ds.pk === 'nuevo') { const o = PK.modo === 'varios' ? { dest: PK.dest, q: PK.q } : { dest: 'fila', t: PK.t, i: PK.i, q: PK.q }; cerrarBuscador(); altaDesdePropuesta(o); return; }
  if (ds.pkg) { PK.g = ds.pkg; pkBuscar(); return; }
  if (ds.pkr) {
    if (ev.target.dataset.pkc) return;
    if (PK.modo !== 'varios') { pkElegir(ds.pkr); return; }
    if (PK.sel.has(ds.pkr)) PK.sel.delete(ds.pkr); else PK.sel.set(ds.pkr, '');
    pkPintar(); const c = pkEl.querySelector('[data-pkc="' + ds.pkr + '"]'); if (c) c.focus();
  }
}
function pkInput(ev) {
  const t = ev.target;
  if (t.id === 'pk-q') { PK.q = t.value; clearTimeout(pkTimer); pkTimer = setTimeout(pkBuscar, 280); return; }
  if (t.dataset.pkc) PK.sel.set(t.dataset.pkc, t.value);
}
function pkKey(ev) {
  if (ev.key === 'Escape') { ev.stopPropagation(); cerrarBuscador(); return; }
  if (ev.key === 'Enter' && ev.target.id === 'pk-q') { ev.preventDefault(); if (PK.modo !== 'varios' && PK.rows.length) pkElegir(PK.rows[0].item_code); return; }
  if (ev.key === 'Enter' && ev.target.dataset.pkc) { ev.preventDefault(); const q = pkEl.querySelector('#pk-q'); if (q) q.focus(); }
}

// ---------- 4 · Altas ----------
let ALTAS = [], ALTSEL = new Set();
async function vAltas() {
  ALTAS = await list('Item', { fields: ['item_code', 'item_name', 'stock_uom', 'metasil_naturaleza', 'metasil_partida_control', 'metasil_motivo_alta', 'metasil_precio_ref', 'metasil_moneda_ref', 'metasil_estado_catalogo', 'creation'], filters: [['metasil_estado_catalogo', 'in', ['Alta solicitada', 'En revisión']]], order_by: 'item_code asc' });
  let usos = {};
  if (ALTAS.length) { try { const u = await call('frappe.client.get_list', { doctype: 'Propuesta Recurso', parent: 'Propuesta', fields: ['recurso', 'parent'], filters: [['recurso', 'in', ALTAS.map((a) => a.item_code)]], limit_page_length: 0 }); u.forEach((x) => { (usos[x.recurso] = usos[x.recurso] || new Set()).add(x.parent); }); } catch (e) { usos = {}; } }
  const q = (S.aq || '').toUpperCase();
  const vis = ALTAS.filter((a) => !q || (a.item_code + ' ' + a.item_name).toUpperCase().indexOf(q) >= 0);
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Catálogo</span><h1>Altas de recursos</h1><span class="sub">Códigos pedidos por las propuestas que todavía no están vigentes en el catálogo MS-OTEC-PR-02-A-03. Aprobar = pasa a Vigente; Rechazar = Cerrado.</span></div>' +
    '<div class="row"><button class="btn pri" data-act="nuevaalta">+ Nuevo recurso</button></div></div>';
  h += '<div class="toolbar"><label style="flex-direction:row;align-items:center;gap:8px;flex:1 1 320px">Buscar<input id="ot-aq" type="search" value="' + esc(S.aq) + '"></label><div class="row"><span class="sub">' + vis.length + ' pendientes · ' + ALTSEL.size + ' seleccionadas</span><button class="btn ok" data-act="aprobsel"' + (ALTSEL.size ? '' : ' disabled') + '>Aprobar seleccionadas</button><button class="btn bad" data-act="rechsel"' + (ALTSEL.size ? '' : ' disabled') + '>Rechazar seleccionadas</button></div></div>';
  h += '<div class="tw main-grid" style="max-height:640px"><table style="min-width:1200px"><thead><tr><th><input type="checkbox" data-allalt="1" style="width:16px;min-height:16px"' + (vis.length && vis.every((a) => ALTSEL.has(a.item_code)) ? ' checked' : '') + '></th><th>Código</th><th>Denominación</th><th>Und</th><th>Naturaleza</th><th>Partida</th><th>Motivo del alta</th><th class="n">Precio ref.</th><th>Usado en</th><th>Estado</th><th></th></tr></thead><tbody>' +
    (vis.length ? vis.map((a) => '<tr><td><input type="checkbox" data-alt="' + esc(a.item_code) + '"' + (ALTSEL.has(a.item_code) ? ' checked' : '') + ' style="width:16px;min-height:16px"></td><td class="mono">' + esc(a.item_code) + '</td><td>' + esc(a.item_name) + '</td><td>' + esc(a.stock_uom) + '</td><td>' + esc(a.metasil_naturaleza || '') + '</td><td>' + esc(a.metasil_partida_control || '') + '</td><td class="sub">' + esc(a.metasil_motivo_alta || '') + '</td><td class="n">' + (N(a.metasil_precio_ref) ? esc(a.metasil_moneda_ref || '') + ' ' + fmt(a.metasil_precio_ref) : '—') + '</td><td class="sub">' + esc([...(usos[a.item_code] || [])].join(', ')) + '</td><td><span class="st am">' + esc(a.metasil_estado_catalogo) + '</span></td><td style="white-space:nowrap"><button class="btn ok" style="min-height:30px;padding:0 10px" data-alta="' + esc(a.item_code) + '|Vigente">Aprobar</button> <button class="btn bad" style="min-height:30px;padding:0 10px" data-alta="' + esc(a.item_code) + '|Cerrado">Rechazar</button> <a class="lk" data-item="' + esc(a.item_code) + '">ficha</a></td></tr>').join('') : '<tr><td colspan="11" class="empty">No hay altas pendientes.</td></tr>') + '</tbody></table></div>';
  return h;
}
function afterAltas() { }
async function decidirAltas(codes, estado) {
  if (!codes.length) return;
  if (!(await confirmar((estado === 'Vigente' ? 'Aprobar ' : 'Rechazar ') + codes.length + ' código(s)?'))) return;
  frappe.dom.freeze('Actualizando catálogo…');
  try { for (const c of codes) { await call('frappe.client.set_value', { doctype: 'Item', name: c, fieldname: 'metasil_estado_catalogo', value: estado }); delete CAT[c]; ALTSEL.delete(c); } } finally { frappe.dom.unfreeze(); }
  toast(codes.length + ' código(s) ' + (estado === 'Vigente' ? 'aprobados' : 'rechazados')); await render();
}

// ---------- 5 · Parámetros ----------
let PAR = null;
async function vParametros() {
  PAR = await call('frappe.client.get', { doctype: 'Parametros Oficina Tecnica', name: 'Parametros Oficina Tecnica' });
  const pcs = await list('Partida de Control', { fields: ['name', 'nombre'], order_by: 'name asc' });
  const f = (k, lab) => '<label>' + lab + '<input data-par="' + k + '" value="' + esc(PAR[k] == null ? '' : PAR[k]) + '" inputmode="decimal"' + (isAdmin() ? '' : ' disabled') + '></label>';
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Parámetros</span><h1>Parámetros de Oficina Técnica</h1><span class="sub">Tasas que usa el motor en todas las propuestas. ' + esc(PAR.doc_ref || '') + (PAR.vigente_desde ? ' · vigente desde ' + fdate(PAR.vigente_desde) : '') + '</span></div>' + (isAdmin() ? '<div class="row"><button class="btn pri" data-act="guardarpar">Guardar parámetros</button></div>' : '') + '</div>';
  if (!isAdmin()) h += '<div class="msg b">Solo el administrador cambia los parámetros. Aquí puedes consultarlos.</div>';
  h += '<div class="box"><h2>Tasas generales</h2><div class="form">' + f('absorcion_externa', 'Absorción corporativa (venta externa) %') + f('absorcion_interna', 'Absorción del encargo interno %') + f('igv', 'IGV %') + f('horas_mes', 'Horas de un mes de trabajo') + f('desvio', 'Desvío admitido sobre la referencia %') + f('redondeo', 'Redondeo admitido del cuadro %') + f('umbral_monto', 'Comercial · requiere Gerencia si la VENTA supera (US$)') + f('margen_minimo', 'Comercial · margen mínimo %') + '</div></div>';
  h += '<div class="box"><h2>Por línea de negocio y modalidad</h2><div class="tw"><table><thead><tr><th>Línea</th><th>Nombre</th><th class="n">Utilidad mín. %</th><th class="n">Utilidad máx. %</th><th class="n">Contingencia mín. %</th><th class="n">Absorción de la línea %</th><th>Partida del encargo en la madre</th><th>Sigla</th></tr></thead><tbody>' +
    (PAR.lineas || []).map((l, i) => '<tr><td class="mono">' + esc(l.clave) + '</td><td class="e"><input class="gi" data-pl="' + i + '|nombre" value="' + esc(l.nombre || '') + '"' + (isAdmin() ? '' : ' disabled') + '></td>' + ['utilidad_min', 'utilidad_max', 'contingencia_min', 'tasa_linea'].map((k) => '<td class="e"><input class="gi n" data-pl="' + i + '|' + k + '" value="' + esc(l[k]) + '"' + (isAdmin() ? '' : ' disabled') + '></td>').join('') + '<td class="e"><select class="gi" data-pl="' + i + '|partida_encargo"' + (isAdmin() ? '' : ' disabled') + '><option value=""></option>' + pcs.map((p) => '<option value="' + esc(p.name) + '"' + (l.partida_encargo === p.name ? ' selected' : '') + '>' + esc(p.name + ' · ' + p.nombre) + '</option>').join('') + '</select></td><td class="e"><input class="gi" data-pl="' + i + '|sigla" value="' + esc(l.sigla || '') + '"' + (isAdmin() ? '' : ' disabled') + '></td></tr>').join('') + '</tbody></table></div></div>';
  return h;
}

// ---------- acciones del editor ----------
async function validarDoc() {
  if ((await guardar(true)) === false) return;
  const fl = chequeoFlujo(); if (fl.length) { S.tab = 'hijas'; await render(); frappe.msgprint({ title: 'Falta completar el flujo', indicator: 'orange', message: fl.map(esc).join('<br>') }); return; }
  if (N(D.errores) > 0) { S.tab = 'controles'; await render(); frappe.msgprint('La propuesta tiene ' + D.errores + ' controles en ERROR. Corrígelos antes de validar.'); return; }
  if (!(await confirmar('Al validar, la revisión ' + esc(D.revision) + ' queda congelada (ya no se edita). ¿Validar ' + esc(D.name) + '?'))) return;
  let r = await call('frappe.client.submit', { doc: D });
  try { r = await call('frappe.client.set_value', { doctype: 'Propuesta', name: r.name, fieldname: { cierre_ot_por: frappe.session.user_fullname || frappe.session.user, cierre_ot_fecha: frappe.datetime.now_datetime() } }); } catch (e) { console.error(e); }
  D = clone(r); BASE = clone(D); (D.items || []).forEach((i) => { if (i.modo === 'OT hija') i.modo = 'Presupuesto hijo'; }); toast('Propuesta validada'); await loadProps(); await render();
}
async function nuevaRevision() {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const revs = PROPS.filter((p) => p.expediente === D.expediente).map((p) => p.revision || '');
  let nx = D.revision; do { const i = letras.indexOf(nx); nx = i >= 0 && i < 25 ? letras[i + 1] : nx + '1'; } while (revs.indexOf(nx) >= 0);
  if (!(await confirmar('Se crea la revisión ' + nx + ' como copia en borrador de ' + esc(D.name) + '. ¿Continuar?'))) return;
  const c = clone(D);
  ['name', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx', 'amended_from', 'ot_asignada', 'aprobacion', 'aprobado_por', 'fecha_aprobacion', 'comentario_gerencia', 'enviado_aprobacion', 'aprob_gg', 'aprob_gg_por', 'aprob_gg_fecha', 'aprob_gg_com', 'aprob_fin', 'aprob_fin_por', 'aprob_fin_fecha', 'aprob_fin_com', 'fecha_emision', 'motivo_perdida'].forEach((k) => delete c[k]);
  ['revision_siguiente', 'motivo_cliente', 'fecha_respuesta_cliente'].forEach((k) => delete c[k]);
  c.revision = nx; c.estado_comercial = 'En presupuesto'; c.doctype = 'Propuesta'; c.revision_anterior = D.name;
  (c.cotizaciones || []).forEach((r) => { r.ot_hija = null; });
  Object.keys(c).forEach((k) => { if (Array.isArray(c[k])) c[k].forEach((r) => ['name', 'parent', 'parentfield', 'parenttype', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx'].forEach((x) => delete r[x])); });
  const r = await call('frappe.client.insert', { doc: c });
  if (['Ganada', 'Perdida'].indexOf(D.estado_comercial) < 0) { try { await call('frappe.client.set_value', { doctype: 'Propuesta', name: D.name, fieldname: { estado_comercial: 'Reemplazada', revision_siguiente: r.name } }); } catch (e) { console.error(e); } }
  toast('Revisión ' + r.name + ' creada · la anterior queda como histórico'); await loadProps(); await openDoc(r.name); await render();
}
// ---------- duplicar y reutilizar (para no rehacer APU) ----------
const SYS = ['name', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx', 'parent', 'parentfield', 'parenttype', 'doctype', '__last_sync_on', '__unsaved', '__islocal'];
const limpia = (r) => { const o = Object.assign({}, r); SYS.forEach((k) => delete o[k]); return o; };
const limpiaCot = (c) => Object.assign(limpia(c), { aprob_linea: '', aprob_linea_por: null, aprob_linea_fecha: null, aprob_linea_costo: 0, aprob_linea_coment: '', f05_firma: '', f05_fecha: null, ot_hija: null });
// código de hija: PTE-MS-[cliente][AA]-NNN-LÍNEA-nn (nn = correlativo de la hija dentro de su línea)
const codHijas = (doc) => { const n = {}; (doc.cotizaciones || []).slice().sort((a, b) => (a.cotizacion || '').localeCompare(b.cotizacion || '')).forEach((c) => { if (c.cotizacion === 'MADRE' || !c.linea) { if (c.cotizacion === 'MADRE') c.codigo_hija = ''; return; } n[c.linea] = (n[c.linea] || 0) + 1; c.codigo_hija = doc.expediente + '-' + c.linea + '-' + String(n[c.linea]).padStart(2, '0'); }); };
async function duplicar() {
  if (dirty && !(await confirmar('Hay cambios sin guardar. Se duplicará la versión guardada. ¿Continuar?'))) return;
  await datosNueva(); await loadProps();
  const v = await new Promise((res) => {
    const dlg = new frappe.ui.Dialog({ title: 'Duplicar ' + D.name, fields: [
      { fieldtype: 'HTML', options: '<p class="text-muted" style="font-size:12px">Se crea una propuesta nueva en borrador con todo el presupuesto (fases, ítems, hijas, partidas, APU, costos sin APU y precios declarados). Recibe su propio código de propuesta (PTE-MS-…) y sus hijas el suyo. Las aprobaciones no se copian.</p>' },
      { fieldname: 'cliente', label: 'Cliente', fieldtype: 'Link', options: 'Customer', default: D.cliente, reqd: 1 },
      { fieldname: 'asunto', label: 'Asunto', fieldtype: 'Data', default: (D.asunto || '') + ' (copia)', reqd: 1 }],
      primary_action_label: 'Duplicar', primary_action: (x) => { dlg.hide(); res(x); } });
    dlg.show();
  });
  const src = await call('frappe.client.get', { doctype: 'Propuesta', name: D.name });
  const c = limpia(src);
  ['amended_from', 'ot_asignada', 'aprobacion', 'aprobado_por', 'fecha_aprobacion', 'comentario_gerencia', 'enviado_aprobacion', 'aprob_gg', 'aprob_gg_por', 'aprob_gg_fecha', 'aprob_gg_com', 'aprob_fin', 'aprob_fin_por', 'aprob_fin_fecha', 'aprob_fin_com', 'fecha_emision', 'motivo_perdida', 'solicitado_por', 'fecha_solicitud', 'tdr', 'fecha_limite_ot', 'ref_cliente', 'atencion', 'fecha_vence', 'revision_anterior', 'revision_siguiente', 'motivo_cliente', 'fecha_respuesta_cliente'].forEach((k) => delete c[k]);
  Object.assign(c, { doctype: 'Propuesta', cliente: v.cliente, asunto: v.asunto, expediente: sugerirExpediente(v.cliente), revision: 'B', codigo_comercial: '', estado_comercial: 'En presupuesto',
    responsable_ot: frappe.session.user, fecha_aceptacion_ot: frappe.datetime.now_datetime() });
  Object.keys(c).forEach((k) => { if (Array.isArray(c[k])) c[k] = c[k].map(k === 'cotizaciones' ? limpiaCot : limpia); });
  codHijas(c);
  const r = await call('frappe.client.insert', { doc: c });
  try { await call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Propuesta', reference_name: r.name, content: 'Duplicada de ' + src.name + '.' } }); } catch (e) { /* sin bloqueo */ }
  toast('Propuesta ' + r.name + ' creada como copia de ' + src.name);
  await openDoc(r.name); await guardar(true); await loadProps(); S.tab = 'hijas'; await go('editor');
}
async function reutilizar() {
  if (RO()) return;
  const v = await new Promise((res) => {
    const dlg = new frappe.ui.Dialog({ title: 'Reutilizar de otra propuesta', fields: [
      { fieldname: 'fuente', label: 'Propuesta de origen', fieldtype: 'Link', options: 'Propuesta', reqd: 1, get_query: () => ({ filters: [['name', '!=', D.name], ['docstatus', '<', 2]] }) },
      { fieldname: 'modo', label: 'Qué hacer', fieldtype: 'Select', reqd: 1, default: 'Agregar', options: [
        { value: 'Agregar', label: 'Agregar sus partidas con APU a esta propuesta (lo actual se mantiene)' },
        { value: 'Reemplazar', label: 'Reemplazar todo el presupuesto por el de la otra propuesta' }] },
      { fieldname: 'sin', label: 'Incluir costos sin APU', fieldtype: 'Check', default: 1 },
      { fieldname: 'hijas', label: 'Incluir partidas de las hijas (solo si aquí existe la misma hija H1, H2…)', fieldtype: 'Check', default: 0 },
      { fieldtype: 'HTML', options: '<p class="text-muted" style="font-size:12px">Los precios declarados (con su sustento) también se copian. No se copian aprobaciones ni datos de la solicitud de Comercial. Revisa y guarda al terminar.</p>' }],
      primary_action_label: 'Reutilizar', primary_action: (x) => { dlg.hide(); res(x); } });
    dlg.show();
  });
  const src = await call('frappe.client.get', { doctype: 'Propuesta', name: v.fuente });
  if (v.modo === 'Reemplazar') {
    ['fases', 'items', 'proporcionales'].forEach((t) => { D[t] = (src[t] || []).map(limpia); });
    D.cotizaciones = (src.cotizaciones || []).map(limpiaCot); codHijas(D);
    D.partidas = (src.partidas || []).map(limpia); D.apu = (src.apu || []).map(limpia);
    D.sin_apu = v.sin ? (src.sin_apu || []).map(limpia) : [];
    D.recursos = (src.recursos || []).filter((r) => N(r.precio_declarado) !== 0).map(limpia);
    ['linea', 'venta', 'moneda', 'tipo_cambio', 'regimen_mo', 'plazo_meses', 'igv', 'utilidad_adoptada', 'contingencia_adoptada', 'precio_adoptado', 'venta_b', 'venta_c'].forEach((k) => { if (src[k] != null) D[k] = src[k]; });
  } else {
    ['partidas', 'apu', 'sin_apu', 'recursos'].forEach((t) => { D[t] = D[t] || []; });
    const cots = new Set(opsCot()), fases = new Set(opsFase()), items = new Set(opsItem());
    const f0 = opsFase().find((f) => !MS_ESG(f)) || opsFase()[0] || 'GG';
    const okCot = (cz) => cz === 'MADRE' || (v.hijas && cots.has(cz));
    const usadas = new Set((D.partidas || []).map((p) => p.clave)); let n = (D.partidas || []).length + 1;
    const nueva = () => { let k; do { k = 'P' + String(n++).padStart(3, '0'); } while (usadas.has(k)); usadas.add(k); return k; };
    const mapa = {}; let np = 0, na = 0, ns = 0;
    (src.partidas || []).filter((p) => okCot(p.cotizacion)).forEach((p) => {
      const k = nueva(); mapa[p.clave] = k; np++;
      D.partidas.push(Object.assign(limpia(p), { clave: k, fase: fases.has(p.fase) ? p.fase : f0, item: items.has(p.item) ? p.item : '00' }));
    });
    (src.apu || []).filter((a) => mapa[a.clave]).forEach((a) => { na++; D.apu.push(Object.assign(limpia(a), { clave: mapa[a.clave] })); });
    if (v.sin) (src.sin_apu || []).filter((x) => okCot(x.cotizacion)).forEach((x) => { ns++; D.sin_apu.push(Object.assign(limpia(x), { fase: fases.has(x.fase) ? x.fase : (MS_ESG(x.fase) ? MS_GDE(D) : f0), item: items.has(x.item) ? x.item : '00' })); });
    const ya = new Set((D.recursos || []).map((r) => r.recurso + '|' + (r.regimen || '')));
    (src.recursos || []).filter((r) => N(r.precio_declarado) !== 0 && !ya.has(r.recurso + '|' + (r.regimen || ''))).forEach((r) => D.recursos.push(limpia(r)));
    toast('Copiadas ' + np + ' partidas, ' + na + ' líneas de APU' + (v.sin ? ' y ' + ns + ' costos sin APU' : '') + ' de ' + src.name + '. Las fases que no existen aquí quedaron en ' + f0 + '.');
  }
  dirty = true; await calc(); S.tab = 'partidas'; await render();
  if (v.modo === 'Reemplazar') toast('Presupuesto reemplazado por el de ' + src.name + '. Revisa y guarda.');
  try { await call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Propuesta', reference_name: D.name, content: 'Oficina Técnica reutilizó el presupuesto de ' + src.name + ' (' + (v.modo === 'Reemplazar' ? 'reemplazo total' : 'partidas agregadas') + '). Pendiente de guardar.' } }); } catch (e) { /* sin bloqueo */ }
}

// ---------- flujo Comercial → OT → gerencias de línea → PMO (2026-10) ----------
const GL = { FAB: 'Gerencia Fabricacion', ING: 'Gerencia Ingenieria', INV: 'Gerencia Laboratorio' };
const GLN = { FAB: 'Gerencia de Fabricación', ING: 'Gerencia de Ingeniería', INV: 'Gerencia de Laboratorio' };
const puedeLinea = (l) => isAdmin() || !!(GL[l] && frappe.user.has_role(GL[l]));
const hijasDe = () => ((D && D.cotizaciones) || []).filter((c) => c.cotizacion !== 'MADRE');
const nHijasPend = () => hijasDe().filter((c) => N(c.costo) > 0 && c.estado !== 'CONFORME').length;
const fasesMadre = () => (D.fases || []).filter((f) => !f.ambito || f.ambito === 'MADRE').map((f) => f.codigo);
let LINQ = [], NLIN = 0;
async function loadLineas() {
  try {
    const r = await list('Propuesta', { fields: ['name', 'cliente', 'asunto', '`tabPropuesta Cotizacion`.cotizacion as cz', '`tabPropuesta Cotizacion`.codigo_hija as ch', '`tabPropuesta Cotizacion`.linea as ln', '`tabPropuesta Cotizacion`.alcance as alc', '`tabPropuesta Cotizacion`.costo as costo', '`tabPropuesta Cotizacion`.precio_interno as pi'],
      filters: [['Propuesta Cotizacion', 'aprob_linea', '=', 'Enviada'], ['Propuesta', 'docstatus', '=', 0]] });
    LINQ = r.filter((x) => puedeLinea(x.ln));
  } catch (e) { console.error(e); LINQ = []; }
  NLIN = LINQ.length;
}
async function comentarOT(txt) {
  try { await call('frappe.client.insert', { doc: { doctype: 'Comment', comment_type: 'Comment', reference_doctype: 'Propuesta', reference_name: D.name, content: txt } }); } catch (e) { /* sin bloqueo */ }
}
function estadoLinea(c) {
  if (!c.aprob_linea) return N(c.costo) > 0 ? (c.estado === 'CONFORME' ? '<span class="st am">F-05 manual · falta aprobar por sistema</span>' : '<span class="st gy">Sin enviar</span>') : '<span class="st gy">Sin costo todavía</span>';
  if (c.aprob_linea === 'Aprobada') return c.estado === 'CONFORME' ? '<span class="st ok">Aprobada</span>' : '<span class="st am">Cambió después de aprobada · reenviar</span>';
  if (c.aprob_linea === 'Enviada') return '<span class="st bl">En ' + esc(GLN[c.linea] || 'gerencia') + '</span>';
  return '<span class="st am">Observada</span>';
}
function bannerRev() {
  const d = D; const revs = PROPS.filter((p) => p.expediente === d.expediente).sort((x, y) => (x.revision || '').localeCompare(y.revision || ''));
  if (revs.length < 2 && !d.revision_anterior) return '';
  const prev = d.revision_anterior ? PROPS.find((p) => p.name === d.revision_anterior) : null;
  let h = '<div class="msg ' + (d.estado_comercial === 'Reemplazada' ? 'a' : 'b') + '"><b>Revisiones:</b> ' +
    revs.map((p) => (p.name === d.name ? '<b>Rev. ' + esc(p.revision) + '</b>' : '<a class="lk" data-open="' + esc(p.name) + '">Rev. ' + esc(p.revision) + '</a>') + ' <small>(' + esc(p.estado_comercial === 'Reemplazada' ? 'histórico' : (p.estado_comercial || '')) + ')</small>').join(' → ');
  if (prev && prev.motivo_cliente) h += '<br>Esta Rev. ' + esc(d.revision) + ' existe porque el cliente observó la Rev. ' + esc(prev.revision) + ': «' + esc(prev.motivo_cliente) + '»';
  if (d.estado_comercial === 'Reemplazada') h += '<br>Esta revisión es <b>histórico</b>' + (d.motivo_cliente ? ' (el cliente pidió: «' + esc(d.motivo_cliente) + '»)' : '') + '. La vigente es ' + (d.revision_siguiente ? '<a class="lk" data-open="' + esc(d.revision_siguiente) + '">' + esc(d.revision_siguiente) + '</a>' : 'la siguiente') + '.';
  return h + '</div>';
}
function docsCli(d) { const r = (d.documentos_cliente || []).filter((x) => x.archivo || x.enlace); if (!r.length) return ''; return '<div style="margin-top:6px"><b>Documentos del cliente:</b> ' + r.map((x) => '<a class="lk" href="' + esc(x.archivo || x.enlace) + '" target="_blank" rel="noopener">' + esc(x.tipo + (x.descripcion ? ' · ' + x.descripcion : '') + (x.revision ? ' · Rev. ' + x.revision : '')) + '</a>').join(' · ') + '</div>'; }
function bannerSolicitud() {
  const d = D; if (!d.tipo_proyecto && !d.tdr && !(d.documentos_cliente || []).length) return '';
  const nueva = d.estado_comercial === 'Oportunidad' && !d.responsable_ot;
  let h = '<div class="msg ' + (nueva ? 'a' : 'b') + '"><b>Solicitud de Comercial</b> · tipo ' + esc(d.tipo_proyecto === 'EPC' ? 'Proyecto' : (d.tipo_proyecto === 'OPE' ? 'Operación de plantas' : (d.tipo_proyecto || '—'))) + (d.solicitado_por ? ' · pedida por ' + esc(d.solicitado_por) + ' el ' + fdate(d.fecha_solicitud) : '') + (d.fecha_limite_ot ? ' · <b>fecha límite ' + fdate(d.fecha_limite_ot) + '</b>' : '') +
    (d.tdr ? ' · <a class="lk" href="' + esc(d.tdr) + '" target="_blank" rel="noopener">Ver TDR</a>' : ' · sin TDR adjunto') + (d.responsable_ot ? ' · responsable en Oficina Técnica: ' + esc(d.responsable_ot) : '') + docsCli(d);
  if (nueva && d.docstatus === 0) h += '<div class="row" style="margin-top:6px"><button class="btn pri" data-act="aceptar">Aceptar la solicitud y asignármela</button></div>';
  return h + '</div>';
}
async function aceptarSolicitud() {
  const jr = await new Promise((res) => { let ok = false; const dl = new frappe.ui.Dialog({ title: 'Aceptar la solicitud', fields: [{ fieldtype: 'HTML', options: '<p class="text-muted">Define la <b>jornada laboral del proyecto</b>: con ella se calculan las HH y HM de todos los APU (cuadrilla × jornada ÷ rendimiento). Se puede cambiar después en el encabezado de la propuesta.</p>' }, { fieldname: 'jornada', fieldtype: 'Float', label: 'Jornada laboral (horas por día)', reqd: 1, default: N(D.jornada) || 10 }], primary_action_label: 'Aceptar y asignármela', primary_action: (v) => { ok = true; dl.hide(); res(v.jornada); } }); dl.onhide = () => { if (!ok) res(null); }; dl.show(); });
  if (jr == null) return;
  D.jornada = N(jr) || 10;
  D.responsable_ot = frappe.session.user; D.fecha_aceptacion_ot = frappe.datetime.now_datetime(); D.estado_comercial = 'En presupuesto';
  dirty = true; if ((await guardar(true)) === false) return;
  await comentarOT('Oficina Técnica aceptó la solicitud. Responsable: ' + frappe.session.user + '.');
  toast('Solicitud aceptada · ahora arma el META'); S.tab = 'hijas'; await render();
}
function tHijas() {
  const fm = fasesMadre(); const nomF = {}; (D.fases || []).forEach((f) => { nomF[f.codigo] = f.nombre; });
  let h = '<div class="box"><h2>Ítems de la madre</h2><span class="sub">Cada ítem (por ejemplo, un tanque 30×30) va en una fase de la madre. Elige cómo se ejecuta: <b>compra directa (OC)</b>, el costo va en Costos sin APU con su cotización; <b>ejecución propia</b>, partidas y APU en la madre (por ejemplo, Construcción y montaje); u <b>presupuesto hijo</b>, se fabrica o desarrolla en METASIL: se abre un presupuesto hijo con su línea y su propia estructura, y en el META de la madre aparece como un solo ítem.</span>' +
    grid('items', [['codigo', 'Código', 'text'], ['entregable', 'Entregable', 'text'], ['tag', 'TAG', 'text'], ['fase', 'Fase de la madre', 'select', [''].concat(fm)], ['clase', 'Clase', 'select', ['', 'Principal', 'Secundario']], ['modo', 'Cómo se ejecuta', 'select', ['', 'Ejecución propia', 'Compra directa (OC)', 'Presupuesto hijo']]],
      [['cotizacion_hija', 'Presupuesto hijo', (r, i) => r.cotizacion_hija ? '<span class="mono">' + esc(r.cotizacion_hija) + '</span>' : (r.modo === 'Presupuesto hijo' && !RO() ? '<button class="btn" data-act="abrirhija" data-it="' + i + '">Abrir presupuesto hijo</button>' : ''), 1]], { add: true, minw: 1000 }) + '</div>';
  const hs = hijasDe();
  h += '<div class="box"><h2>Presupuestos hijos de esta propuesta</h2><span class="sub">Oficina Técnica arma cada presupuesto hijo en Partidas, APU y Costos sin APU, eligiendo su cotización (H1, H2…) y las fases de su línea. Después la envía a su gerencia de línea, que la aprueba por sistema. Si el presupuesto hijo cambia después de aprobado, vuelve a aprobación.<br><b>Precio interno = Costo ÷ (1 − tasa de absorción de su línea − Utilidad)</b> (MS-OTEC-PR-01-A-01). La utilidad parte en el máximo de la línea del hijo y se puede bajar hasta el mínimo; el margen (precio interno − costo − absorción de su línea) se suma a la utilidad consolidada. La jornada vacía usa la del madre.</span>' +
    '<div class="tw"><table style="min-width:1500px"><thead><tr><th>Hijo</th><th>Línea</th><th>Alcance</th><th>Ítem · fase del madre</th><th>Estructura del hijo</th><th class="n">Jornada h/día</th><th class="n">Costo</th><th class="n">Utilidad %</th><th>Rango de la línea</th><th class="n">Margen</th><th class="n">Precio interno</th><th>Aprobación</th><th></th></tr></thead><tbody>' +
    (hs.length ? hs.map((c) => {
      const fs = (D.fases || []).filter((f) => f.ambito === c.linea || MS_ESG(f.codigo)).map((f) => f.codigo + ' ' + f.nombre).join(' · ') || '—';
      const pend = c.aprob_linea === 'Enviada';
      let acc = '';
      if (!RO() && !pend && N(c.costo) > 0 && !(c.aprob_linea === 'Aprobada' && c.estado === 'CONFORME')) acc += '<button class="btn" data-act="enviarlinea" data-cz="' + esc(c.cotizacion) + '">Enviar a ' + esc(GLN[c.linea] || 'gerencia') + '</button>';
      if (!RO() && pend && puedeLinea(c.linea)) acc += '<button class="btn ok" data-act="declinea" data-cz="' + esc(c.cotizacion) + '" data-dec="Aprobada">Aprobar</button><button class="btn warn" data-act="declinea" data-cz="' + esc(c.cotizacion) + '" data-dec="Observada">Observar</button>';
      acc += '<button class="btn" data-act="verhija" data-cz="' + esc(c.cotizacion) + '">Ver partidas</button>';
      const info = c.aprob_linea_por ? '<br><small class="sub">' + esc(c.aprob_linea_por.split('@')[0]) + ' · ' + esc((c.aprob_linea_fecha || '').slice(0, 16)) + (c.aprob_linea_coment ? ' · ' + esc(c.aprob_linea_coment) : '') + '</small>' : '';
      return '<tr><td class="mono">' + esc(c.cotizacion) + (c.codigo_hija ? '<br><small>' + esc(c.codigo_hija) + ' Rev ' + esc(D.revision || '') + '</small>' : '') + (c.ot_hija ? '<br><small><b>OT ' + esc(OTN[c.ot_hija] || c.ot_hija) + '</b></small>' : '') + '</td><td>' + esc(c.linea || '—') + '</td><td>' + esc(c.alcance || '') + '</td><td>' + esc((c.item_madre || '—') + ' · ' + (c.fase_madre ? c.fase_madre + ' ' + (nomF[c.fase_madre] || '') : '—')) + '</td><td class="sub">' + esc(fs) + '</td>' + inHijo(c, 'jornada', fmt(jornadaProy(), 2)) + '<td class="n">' + fmt(c.costo) + '</td>' + inHijo(c, 'utilidad_adoptada', (uLinea(c.linea) || {}).max) + '<td>' + rangoHijo(c) + '</td><td class="n">' + fmt(c.margen) + '</td><td class="n"><b>' + fmt(c.precio_interno) + '</b></td><td>' + estadoLinea(c) + info + '</td><td><div class="row" style="flex-wrap:nowrap">' + acc + '</div></td></tr>';
    }).join('') : '<tr><td colspan="13" class="empty">Sin presupuestos hijos. Marca un ítem como “Presupuesto hijo” y pulsa “Abrir presupuesto hijo”.</td></tr>') + '</tbody></table></div></div>';
  return h;
}
// celda editable de un presupuesto hijo; el placeholder muestra el valor que se usa si queda vacía
function inHijo(c, f, ph) {
  const ix = (D.cotizaciones || []).indexOf(c), v = N(c[f]);
  return '<td class="e"><input class="gi n" data-t="cotizaciones" data-i="' + ix + '" data-f="' + f + '" inputmode="decimal" placeholder="' + esc(ph == null ? '' : String(ph)) + '" value="' + (v ? esc(String(v)) : '') + '"' + (RO() ? ' disabled' : '') + ' style="min-width:70px"></td>';
}
function rangoHijo(c) {
  const u = uLinea(c.linea); if (!u) return '—';
  return fmt(u.min, 0) + ' – ' + fmt(u.max, 0) + ' %' + (c.utilidad_aplicada != null ? '<br><small class="sub">aplicada ' + fmt(c.utilidad_aplicada, 2) + ' %' + (c.en_rango === 'FUERA' ? ' · <b style="color:#B42318">fuera de rango</b>' : '') + '</small>' : '');
}
async function abrirHija(i) {
  await params();
  const it = D.items[+i]; if (!it) return;
  if (!(it.codigo || '').trim()) { frappe.msgprint('Ponle código al ítem primero (por ejemplo, E01).'); return; }
  await datosNueva();
  const fm = fasesMadre();
  const libre = COTS.slice(1).find((c) => !opsCot().includes(c));
  if (!libre) { frappe.msgprint('Ya hay seis hijas (H1 a H6), el máximo de esta versión.'); return; }
  const defF = (l) => it.fase || (((MS_HIJA[D.tipo_proyecto] || {})[l] && fm.includes(MS_HIJA[D.tipo_proyecto][l])) ? MS_HIJA[D.tipo_proyecto][l] : null) || (l === 'FAB' ? (fm.includes('P') ? 'P' : fm[0]) : (fm.includes('E') ? 'E' : fm[0]));
  const v = await new Promise((res) => {
    const dlg = new frappe.ui.Dialog({ title: 'Abrir presupuesto hijo ' + libre + ' · ' + (it.entregable || it.codigo), fields: [
      { fieldname: 'linea', label: 'Línea que la ejecuta', fieldtype: 'Select', options: [{ value: 'FAB', label: 'FAB · Fabricación' }, { value: 'ING', label: 'ING · Ingeniería' }, { value: 'INV', label: 'INV · Investigación (laboratorio)' }], default: 'FAB', reqd: 1, onchange: () => { if (!it.fase) dlg.set_value('fase_madre', defF(dlg.get_value('linea'))); const u = uLinea(dlg.get_value('linea')); if (u) dlg.set_value('utilidad', u.max); } },
      { fieldname: 'fase_madre', label: 'Fase de la madre donde aparece', fieldtype: 'Select', options: fm.map((c) => ({ value: c, label: FLBL(c) })), default: defF('FAB'), reqd: 1 },
      { fieldname: 'alcance', label: 'Alcance de la hija', fieldtype: 'Data', default: it.entregable || '' },
      { fieldname: 'utilidad', label: 'Utilidad del presupuesto hijo %', fieldtype: 'Float', default: (uLinea('FAB') || {}).max, description: 'Parte en el máximo de la línea; se puede bajar hasta el mínimo. Precio interno = costo ÷ (1 − utilidad).' },
      { fieldname: 'jornada', label: 'Jornada del presupuesto hijo (h/día)', fieldtype: 'Float', reqd: 1, default: jornadaProy(), description: 'Con ella se calculan las HH y HM de sus APU. Puede ser distinta a la del madre (' + fmt(jornadaProy(), 2) + ' h).' }],
      primary_action_label: 'Crear hija', primary_action: (x) => { dlg.hide(); res(x); } });
    dlg.show();
  });
  D.cotizaciones.push({ cotizacion: libre, alcance: (v.alcance || '').slice(0, 140), linea: v.linea, regimen: 'RG', utilidad_adoptada: N(v.utilidad), jornada: N(v.jornada), item_madre: it.codigo, fase_madre: v.fase_madre });
  it.cotizacion_hija = libre; codHijas(D); if (!it.fase) it.fase = v.fase_madre;
  const est = FASES.filter((f) => f.aplica_a === v.linea).sort((a, b) => N(a.orden) - N(b.orden));
  est.filter((f) => !opsFase().includes(f.name)).forEach((f) => { const row = { codigo: f.name, nombre: f.nombre, ambito: v.linea }; const g = D.fases.findIndex((x) => MS_ESG(x.codigo)); if (g >= 0) D.fases.splice(g, 0, row); else D.fases.push(row); });
  dirty = true; await calc(); await render();
  toast('Hija ' + ((D.cotizaciones.find((x) => x.cotizacion === libre) || {}).codigo_hija || libre) + ' creada · carga sus partidas con la cotización ' + libre + ' y las fases ' + est.map((f) => f.name).join(', '));
}
async function enviarLinea(cz) {
  const c = (D.cotizaciones || []).find((x) => x.cotizacion === cz); if (!c) return;
  if (!c.item_madre || !c.fase_madre) { frappe.msgprint('La hija ' + esc(cz) + ' necesita su ítem y su fase de la madre.'); return; }
  Object.assign(c, { aprob_linea: 'Enviada', aprob_linea_por: null, aprob_linea_fecha: null, aprob_linea_costo: 0, aprob_linea_coment: '', f05_firma: '', f05_fecha: null });
  const lin = c.linea, costo = c.costo;
  dirty = true; if ((await guardar(true)) === false) return;
  await comentarOT('Hija ' + cz + ' (' + (lin || '') + ') enviada a ' + (GLN[lin] || 'su gerencia') + ' · costo ' + D.moneda + ' ' + fmt(costo) + '.');
  toast('Enviada a ' + (GLN[lin] || 'la gerencia')); await loadProps(); await render();
}
async function decidirLinea(cz, dec) {
  const c0 = (D.cotizaciones || []).find((x) => x.cotizacion === cz); if (!c0) return;
  if (!puedeLinea(c0.linea)) { frappe.msgprint('Solo ' + esc(GLN[c0.linea] || 'la gerencia de la línea') + ' puede decidir esta hija.'); return; }
  let com = '';
  if (dec === 'Observada') com = await new Promise((res) => frappe.prompt([{ fieldname: 'c', fieldtype: 'Small Text', label: 'Qué debe corregir Oficina Técnica', reqd: 1 }], (x) => res(x.c), 'Observar hija ' + cz, 'Observar'));
  else if (!(await confirmar('¿Aprobar la hija ' + esc(cz) + ' (' + esc(c0.linea) + ') con costo ' + esc(D.moneda) + ' ' + fmt(c0.costo) + ' y precio interno ' + fmt(c0.precio_interno) + '?'))) return;
  await calc();
  const c = D.cotizaciones.find((x) => x.cotizacion === cz);
  const ok = dec === 'Aprobada';
  Object.assign(c, { aprob_linea: dec, aprob_linea_por: frappe.session.user, aprob_linea_fecha: frappe.datetime.now_datetime(), aprob_linea_coment: com || '', aprob_linea_costo: ok ? Math.round(N(c.costo) * 100) / 100 : 0,
    f05_firma: ok ? 'Aprobado en el ERP · ' + (GLN[c.linea] || c.linea) + ' · ' + frappe.session.user : '', f05_fecha: ok ? frappe.datetime.get_today() : null });
  const lin = c.linea;
  dirty = true; if ((await guardar(true)) === false) return;
  await comentarOT((GLN[lin] || 'Gerencia de línea') + ': hija ' + cz + ' ' + dec.toLowerCase() + (com ? ' — ' + com : '') + '.');
  toast(ok ? 'Hija ' + cz + ' aprobada' : 'Hija ' + cz + ' observada: vuelve a Oficina Técnica', ok ? 'green' : 'orange'); await loadProps(); await render();
}
function chequeoFlujo() {
  if (!D.tipo_proyecto) return [];
  const f = [];
  if (!D.responsable_ot) f.push('La solicitud no tiene responsable en Oficina Técnica (botón “Aceptar la solicitud”).');
  (D.items || []).forEach((i) => { if (i.modo === 'Presupuesto hijo' && !i.cotizacion_hija) f.push('El ítem ' + i.codigo + ' está marcado como presupuesto hijo, pero su presupuesto hijo no está abierto.'); });
  hijasDe().forEach((c) => {
    if (N(c.costo) === 0) return;
    if (!c.item_madre || !c.fase_madre) f.push('La hija ' + c.cotizacion + ' no tiene su ítem o su fase de la madre.');
    if (c.aprob_linea !== 'Aprobada' || c.estado !== 'CONFORME') f.push('La hija ' + c.cotizacion + ' (' + (c.linea || '') + ') no está aprobada por ' + (GLN[c.linea] || 'su gerencia') + '.');
  });
  return f;
}
async function vLineas() {
  await loadLineas();
  let h = '<div class="head"><div class="t"><span class="crumb">Oficina Técnica › Aprobaciones de línea</span><h1>Aprobaciones de las gerencias de línea</h1><span class="sub">Hijas que Oficina Técnica envió a Fabricación, Ingeniería o Laboratorio. Cada gerencia ve y decide las de su línea' + (isAdmin() ? ' (como administrador ves todas)' : '') + '.</span></div></div>';
  h += '<div class="tw"><table><thead><tr><th>Propuesta</th><th>Hija</th><th>Línea</th><th>Alcance</th><th>Cliente</th><th class="n">Costo</th><th class="n">Precio interno</th><th>Decide</th><th></th></tr></thead><tbody>' +
    (LINQ.length ? LINQ.map((x) => '<tr><td class="mono">' + esc(x.name) + '</td><td class="mono">' + esc(x.ch || x.cz) + '</td><td>' + esc(x.ln) + '</td><td>' + esc(x.alc || '') + '</td><td>' + esc(x.cliente || '') + '</td><td class="n">' + fmt(x.costo) + '</td><td class="n">' + fmt(x.pi) + '</td><td>' + esc(GLN[x.ln] || '—') + '</td><td><button class="btn pri" data-act="revisarhija" data-name="' + esc(x.name) + '">Revisar y decidir</button></td></tr>').join('') : '<tr><td colspan="9" class="empty">No hay hijas esperando aprobación.</td></tr>') + '</tbody></table></div>';
  return h;
}
async function adjudicar() {
  if (D.estado_comercial !== 'Ganada') { frappe.msgprint('Se adjudica cuando Comercial registra la propuesta como ganada.'); return; }
  let sug = '';
  try {
    const c = D.cliente ? await call('frappe.client.get_value', { doctype: 'Customer', filters: { name: D.cliente }, fieldname: ['metasil_codigo_cliente'] }) : null;
    const cod = (c && c.metasil_codigo_cliente) || 'CCC'; const yy = String(new Date().getFullYear()).slice(2);
    const prj = await list('Project', { fields: ['project_name'] }); let mx = 0;
    prj.forEach((p) => { const m = /^OT-(\w+)-(\d+)-(\d{2})$/.exec(p.project_name || ''); if (m && m[1] === cod && m[3] === yy) mx = Math.max(mx, +m[2]); });
    sug = 'OT-' + cod + '-' + String(mx + 1).padStart(2, '0') + '-' + yy;
  } catch (e) { sug = ''; }
  const frm = { doc: D, ot_sugerida: sug, reload_doc: async () => {} };
  await ms_adjudicar(frm);
  const oc = frm._ot_creadas; if (!oc) return;
  for (const cz of Object.keys(oc.hijas || {})) { const row = (D.cotizaciones || []).find((x) => x.cotizacion === cz); if (row && row.name) { try { await call('frappe.client.set_value', { doctype: 'Propuesta Cotizacion', name: row.name, fieldname: 'ot_hija', value: oc.hijas[cz] }); } catch (e) { console.error(e); } } }
  await comentarOT('Adjudicada por Oficina Técnica: OT madre ' + oc.madre + Object.keys(oc.hijas || {}).map((k) => ' · ' + k + ' → ' + oc.hijas[k]).join('') + '. Transferida a PMO.');
  let pmo = []; try { pmo = (await list('User', { filters: [['Has Role', 'role', '=', 'PMO'], ['enabled', '=', 1]], fields: ['name'] })).map((x) => x.name); } catch (e) { pmo = []; }
  if (pmo.length) { try { await call('frappe.desk.form.assign_to.add', { doctype: 'Project', name: oc.madre, assign_to: pmo, description: 'OT ' + oc.madre + ' adjudicada desde ' + D.name + ': recibir y planificar.' }); } catch (e) { console.error(e); } }
  else toast('Transferida a PMO. Todavía no hay usuarios con el rol PMO: asígnalo para que les llegue la tarea.', 'orange');
  await openDoc(D.name); await loadProps(); await render();
}

// ---------- eventos ----------
host.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button, a, tr, input[type=checkbox]'); if (!t || !(host.contains(t) || (sugBox && sugBox.contains(t)))) return;
  const ds = t.dataset;
  try {
    if (ds.pick && sugFor) { const inp = sugFor; inp.value = ds.pick; cerrarSug(); setVal(inp.dataset.t, inp.dataset.i, inp.dataset.f, ds.pick); dirty = true; await calc(); focusKey = { t: inp.dataset.t, i: inp.dataset.i, f: 'cantidad' }; await render(); return; }
    if (ds.bsel) { S.bsel = ds.bsel; await render(); return; }
    if (ds.go) { ev.preventDefault(); if (S.view === 'editor' && ds.go !== 'editor' && !(await salirSiSucio())) return; if (ds.go === 'nueva') { S.W = null; S.wstep = 1; } if (ds.go !== 'editor' && S.view === 'editor') { dirty = false; } await go(ds.go); return; }
    if (ds.ws) { if (!(await salirSiSucio())) return; frappe.set_route('Workspaces', ds.ws); return; }
    if (ds.list) { if (!(await salirSiSucio())) return; frappe.set_route('List', ds.list); return; }
    if (ds.filtro) { S.filtro = ds.filtro; await render(); return; }
    if (ds.open) { await openDoc(ds.open); S.tab = 'resumen'; S.partida = null; S.pq = ''; await go('editor'); return; }
    if (ds.tab) { S.tab = ds.tab; if (ds.tab !== 'apu' && ds.tab !== 'partidas') S.pq = S.pq; await render(); return; }
    if (ds.pp) { S.partida = ds.pp; await render(); return; }
    if (ds.irapu) { S.partida = ds.irapu; S.tab = 'apu'; await render(); return; }
    if (ds.rf) { S.rf = ds.rf; await render(); return; }
    if (ds.del) { const [tb, i] = ds.del.split('|'); const r = D[tb][+i]; if (tb === 'partidas' && (D.apu || []).some((a) => a.clave === r.clave)) { if (!(await confirmar('La partida ' + esc(r.clave) + ' tiene APU. ¿Eliminar la partida y sus líneas de APU?'))) return; D.apu = D.apu.filter((a) => a.clave !== r.clave); } D[tb].splice(+i, 1); dirty = true; await calc(); await render(); return; }
    if (ds.add) { (D[ds.add] = D[ds.add] || []).push(nuevaFila(ds.add)); dirty = true; const i = D[ds.add].length - 1; focusKey = { t: ds.add, i: String(i), f: { apu: 'recurso', partidas: 'codigo_cliente', sin_apu: 'recurso', fases: 'nombre', items: 'codigo', cotizaciones: 'alcance', proporcionales: 'concepto' }[ds.add] }; await render(); const sc = R.querySelector('.tw.main-grid'); if (sc) sc.scrollTop = sc.scrollHeight; return; }
    
    if (ds.lupa) { const [tb, i] = ds.lupa.split('|'); cerrarSug(); const inp = R.querySelector('[data-t="' + tb + '"][data-i="' + i + '"][data-f="recurso"]'); await abrirBuscador({ modo: 'uno', t: tb, i: +i, q: inp && !/^\d{6,}$/.test(inp.value) ? inp.value : '' }); return; }
    if (ds.alta) { const [c, e] = ds.alta.split('|'); await decidirAltas([c], e); return; }
    if (ds.alt) { if (t.checked) ALTSEL.add(ds.alt); else ALTSEL.delete(ds.alt); await render(); return; }
    if (ds.allalt) { const q = (S.aq || '').toUpperCase(); ALTAS.filter((a) => !q || (a.item_code + ' ' + a.item_name).toUpperCase().indexOf(q) >= 0).forEach((a) => { if (t.checked) ALTSEL.add(a.item_code); else ALTSEL.delete(a.item_code); }); await render(); return; }
    if (ds.item && t.tagName === 'A') { frappe.set_route('Form', 'Item', ds.item); return; }
    if (ds.wdel) { const [tb, i] = ds.wdel.split('|'); S.W[tb].splice(+i, 1); await render(); return; }
    const a = ds.act; if (!a) return;
    if (a === 'sugexp') { S.W.expediente = sugerirExpediente(S.W.cliente); await render(); }
    else if (a === 'waddfase') { S.W.fases.splice(S.W.fases.length - 1, 0, { codigo: (FASES.find((f) => !S.W.fases.some((x) => x.codigo === f.name)) || {}).name || '01', nombre: '' }); await render(); }
    else if (a === 'wadditem') { S.W.items.push({ codigo: 'E' + String(S.W.items.length).padStart(2, '0'), entregable: '', tag: '' }); await render(); }
    else if (a === 'waddhija') { S.W.cotizaciones.push({ cotizacion: 'H' + S.W.cotizaciones.length, alcance: '', linea: '', regimen: 'RG', utilidad_adoptada: '' }); await render(); }
    else if (a === 'wnext') { if (validarPaso()) S.wstep++; await render(); }
    else if (a === 'wprev') { S.W.msg = ''; S.wstep--; await render(); }
    else if (a === 'wcancel') { S.W = null; S.wstep = 1; await go('bandeja'); }
    else if (a === 'wcrear') { try { await crearPropuesta(); } catch (e) { S.W.msg = 'No se pudo crear: ' + (e.message || e); await render(); } }
    else if (a === 'plantilla') elegirPlantilla();
    else if (a.indexOf('bib') === 0) await bibAccion(a, ds.n);
    else if (a === 'usarapu') await usarAPUTipo();
    else if (a === 'guardarapu') await guardarComoAPUTipo();
    else if (a === 'nuevorec') await altaDesdePropuesta({ dest: ds.dest });
    else if (a === 'buscarrec') await abrirBuscador({ modo: 'varios', dest: ds.dest });
    else if (a === 'calcular') { await calc(); dirty = true; await render(); toast('Recalculado · precio ' + D.moneda + ' ' + fmt(D.precio_final)); }
    else if (a === 'guardar') { await guardar(); await render(); }
    else if (a === 'validar') await validarDoc();
    else if (a === 'revision') frappe.msgprint('Las nuevas revisiones las crea Comercial cuando el cliente pide cambios.');
    
    else if (a === 'aceptar') await aceptarSolicitud();
    else if (a === 'reutilizar') await reutilizar();
    else if (a === 'duplicar') frappe.msgprint('Las propuestas nuevas las crea Comercial.');
    else if (a === 'fichaf01') { if (dirty) { frappe.msgprint('Guarda primero: la ficha toma las cifras guardadas.'); } else { window.open('/printview?doctype=Propuesta&name=' + encodeURIComponent(D.name) + '&format=' + encodeURIComponent('Ficha de Aprobacion F-01') + '&no_letterhead=1&trigger_print=0', '_blank'); } }
    else if (a === 'bitacora') { frappe.set_route('List', 'Consulta de Propuesta', { propuesta: D.name }); }
    else if (a === 'bases' || a === 'metrados') { const dt = a === 'bases' ? 'Analisis de Bases' : 'Planilla de Metrados'; const nm = (a === 'bases' ? 'AB-' : 'MET-') + D.name; const ex = await frappe.db.exists(dt, nm); if (ex) frappe.set_route('Form', dt, nm); else frappe.new_doc(dt, { propuesta: D.name }); }
    else if (a === 'abrirhija') await abrirHija(ds.it);
    else if (a === 'enviarlinea') await enviarLinea(ds.cz);
    else if (a === 'declinea') await decidirLinea(ds.cz, ds.dec);
    else if (a === 'verhija') { S.tab = 'partidas'; S.pq = ds.cz; await render(); }
    else if (a === 'revisarhija') { await openDoc(ds.name); S.tab = 'hijas'; await go('editor'); }
    else if (a === 'comercial') { if (!(await salirSiSucio())) return; frappe.set_route('Workspaces', 'Comercial'); }
    else if (a === 'form') { if (!(await salirSiSucio())) return; frappe.set_route('Form', 'Propuesta', D.name); }
    else if (a === 'aprobsel') await decidirAltas([...ALTSEL], 'Vigente');
    else if (a === 'rechsel') await decidirAltas([...ALTSEL], 'Cerrado');
    else if (a === 'nuevaalta') { const r = await nuevoRecurso({ modo: 'catalogo', motivo: 'Alta desde Oficina Técnica' }); if (r) { toast('Recurso ' + r.code + ' creado · alta solicitada'); await render(); } }
    else if (a === 'guardarpar') { await call('frappe.client.save', { doc: PAR }); PP = null; toast('Parámetros guardados'); await render(); }
  } catch (e) { console.error(e); frappe.msgprint('Error: ' + esc(e.message || e)); }
});
host.addEventListener('change', async (ev) => {
  const t = ev.target, ds = t.dataset;
  if (ds.bf) { if (ds.bf === 'esp') S.besp = t.value; else S.best = t.value; await render(); return; }
  if (ds.bo) { S.bo[ds.bo] = (ds.bo === 'tc' || ds.bo === 'jornada') ? num(t.value) : t.value; await render(); return; }
  if (ds.rp && !RO()) { await editarPrecioRec(ds.rp, t.value); return; }
  if (ds.t && !RO()) {
    let v = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value;
    if (NUMF[ds.f]) v = num(v);
    if (ds.f === 'recurso') v = String(v).replace(/\./g, '').trim();
    setVal(ds.t, ds.i, ds.f, v); dirty = true;
    if (ds.f === 'recurso' && sugBox) return;
    recalcPronto(); return;
  }
  if (ds.w) { S.W[ds.w] = t.value; if (ds.w === 'cliente' && !S.W.expediente) S.W.expediente = sugerirExpediente(t.value); if (ds.w === 'cliente' || ds.w === 'linea' || ds.w === 'regimen_mo') await render(); return; }
  if (ds.wt) { S.W[ds.wt][+ds.wi][ds.wf] = t.value; if (ds.wt === 'fases' && ds.wf === 'codigo' && !S.W.fases[+ds.wi].nombre) await render(); return; }
  if (ds.par) { PAR[ds.par] = num(t.value); return; }
  if (ds.pl) { const [i, k] = ds.pl.split('|'); PAR.lineas[+i][k] = (k === 'nombre' || k === 'sigla' || k === 'partida_encargo') ? t.value : num(t.value); return; }
});
host.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.id === 'ot-pq' || t.id === 'ot-rq' || t.id === 'ot-aq' || t.id === 'ot-bq') { clearTimeout(sugTimer); sugTimer = setTimeout(async () => { if (t.id === 'ot-pq') S.pq = t.value; else if (t.id === 'ot-rq') S.rq = t.value; else if (t.id === 'ot-bq') S.bq = t.value; else S.aq = t.value; focusKey = null; await render(); const el = R.getElementById(t.id); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 300); return; }
  if (t.dataset.item && t.dataset.t) { clearTimeout(sugTimer); sugTimer = setTimeout(() => sugerir(t), 250); return; }
  if (t.dataset.w) S.W[t.dataset.w] = t.value;
  if (t.dataset.wt) S.W[t.dataset.wt][+t.dataset.wi][t.dataset.wf] = t.value;
});
host.addEventListener('keydown', (ev) => {
  const t = ev.target;
  if (ev.key === 'Enter' && t.dataset && t.dataset.t && t.tagName === 'INPUT') {
    ev.preventDefault();
    if (sugBox && sugFor === t) { const b = sugBox.querySelector('button[data-pick]'); if (b) b.click(); return; }
    const all = [...R.querySelectorAll('[data-t="' + t.dataset.t + '"][data-f="' + t.dataset.f + '"]')];
    const k = all.indexOf(t); const nx = all[k + 1]; if (nx) nx.focus(); else t.blur();
  }
  if (ev.key === 'Escape') cerrarSug();
  if (ev.key === 'F4' && S.view === 'editor' && !RO()) { ev.preventDefault(); cerrarSug(); if (t.dataset && t.dataset.item) abrirBuscador({ modo: 'uno', t: t.dataset.t, i: +t.dataset.i, q: /^\d{6,}$/.test(t.value) ? '' : t.value }); else if (S.tab === 'apu' || S.tab === 'sinapu') abrirBuscador({ modo: 'varios', dest: S.tab === 'apu' ? 'apu' : 'sin_apu' }); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's' && S.view === 'editor') { ev.preventDefault(); ev.stopPropagation(); t.blur && t.blur(); setTimeout(async () => { await guardar(); await render(); }, 400); }
});
host.addEventListener('focusout', (ev) => { if (ev.target.dataset && ev.target.dataset.item) setTimeout(() => { if (sugBox && !sugBox.matches(':hover')) cerrarSug(); }, 200); });
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

(async () => { try { await loadProps(); } catch (e) { console.error(e); } await render(); })();
})();
