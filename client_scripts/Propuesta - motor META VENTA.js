/* A-01 Rev. 01 · fases fijas por línea (gestión, procura, fase de la madre para cada hija) */
const MS_GEST = { EPC: 'PROY-08', OPE: 'OPE-08', FAB: 'FAB-11', ING: 'ING-01', INV: 'INV-01' };
const MS_GSET = new Set(['GG', 'PROY-08', 'OPE-08', 'FAB-11', 'ING-01', 'INV-01']);
const MS_ESG = (f) => MS_GSET.has(f);
const MS_GDE = (d) => (d && MS_GEST[d.tipo_proyecto]) || 'GG';
const MS_PROC = { EPC: { '2': 'PROY-02.2', '3': 'PROY-02.1' }, FAB: { '2': 'FAB-02', '3': 'FAB-02' }, OPE: { '2': 'OPE-05' } };
const MS_HIJA = { EPC: { ING: 'PROY-01', FAB: 'PROY-02.3', INV: 'PROY-01' }, OPE: { FAB: 'OPE-04', ING: 'OPE-08', INV: 'OPE-06' }, INV: { ING: 'INV-05', FAB: 'INV-05' }, ING: { INV: 'ING-02', FAB: 'ING-11' }, FAB: { ING: 'FAB-01' } };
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
  metasilCalc(d, cat, P); if (((d).__tope_rech || []).length) frappe.msgprint({ title: 'HH sobre el tope del escalafón', indicator: 'red', message: 'No se puede asignar una HH mayor a la tarifa del escalafón para ese puesto. Se dejó la tarifa vigente en:<br>' + (d).__tope_rech.map(z => '· ' + z.recurso + ' (' + (z.regimen || '') + '): ' + z.intento.toFixed(2) + ' → tope ' + z.tope.toFixed(2)).join('<br>') + '<br><br>Si el puesto requiere más, RRHH debe revisar su nivel en el escalafón.' });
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

frappe.ui.form.on('Propuesta', {
  setup(frm) {
    ['partidas', 'sin_apu'].forEach(t => frm.set_query('fase', t, () => ({ filters: { name: ['in', (frm.doc.fases || []).map(f => f.codigo)] } })));
    frm.set_query('codigo', 'fases', () => ({ filters: { activa: 1 } }));
  },
  onload(frm) {
    if (frm.is_new() && !(frm.doc.fases || []).length) {
      frm.add_child('fases', { codigo: 'GG', nombre: 'Gastos generales de obra' });
      frm.add_child('items', { codigo: '00', entregable: 'Toda la orden de trabajo, sin atribución a un entregable' });
      frm.add_child('cotizaciones', { cotizacion: 'MADRE' });
    }
  },
  refresh(frm) {
    ms_headline(frm);
    if (!frm.is_new()) {
      ms_parametros().then(P => { frm._ms_P = P; ms_render_meta(frm); });
      if (frm.doc.docstatus === 0) frm.add_custom_button(__('Calcular'), () => frm.save());
      
      if (frm.doc.ot_asignada) frm.add_custom_button(__('Ver OT'), () => frappe.set_route('Form', 'Project', frm.doc.ot_asignada));
    }
    frm.set_intro(__('El META es el presupuesto interno; el VENTA, el mismo precio con la forma que verá el cliente. Cada vez que guarda se recalcula todo: recursos, APU, hijas, precio, VENTA, línea base y controles.'), 'blue');
  },
  async validate(frm) {
    await ms_calcular(frm);
  },
  before_submit(frm) {
    if ((frm.doc.errores || 0) > 0) { frappe.throw(__('La propuesta tiene {0} controles en ERROR. No se cierra.', [frm.doc.errores])); }
  },
  after_save(frm) { ms_render_meta(frm); ms_headline(frm); },
  cliente(frm) { if (frm.doc.cliente) frappe.db.get_value('Customer', frm.doc.cliente, 'customer_name').then(r => frm.set_value('cliente_nombre', r.message.customer_name)); }
});
