// logica.js · fórmulas del tablero: funciones puras sobre window.DATOS y el estado de filtros (sin DOM).
// Compañía = UMM + UMC. Cada categoría y cada total traen su valor ya resuelto por el ETL (sigue la fórmula del Excel y
// corrige lo roto); aquí solo se suman segmentos y meses. % = positivos ÷ encuestas. Más alto = mejor en todo indicador.
// Ojo: sin .at(), replaceAll, flat, flatMap ni Object.fromEntries (Chromium viejo de Tableau).

export const SEGS = ['Compañía', 'UMM', 'UMC'];
export const rango = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
const mas = (a, b) => (!a ? (b ? [b[0], b[1]] : 0) : !b ? a : [a[0] + b[0], a[1] + b[1]]);
export const sinTildes = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plano = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, ' ').trim();
const ultimo = (a) => a[a.length - 1];

// ------------------------------------------------------------ filas de un indicador en un segmento
// total, categorías canónicas (01–07) y estudios; en Compañía los estudios del mismo nombre y categoría se suman.
export function modelo(D, I, seg) {
  const P = D.periodos.length, porNota = {};
  I.notas.forEach((n) => {
    const m = porNota[n[0]] || (porNota[n[0]] = {});
    (m[n[1]] || (m[n[1]] = [])).push({tipo: n[2], texto: n[3], s: I.filas[n[0]].s});
  });
  const fila = (id, tipo, nombre, extra) => Object.assign({id, tipo, nombre, v: new Array(P).fill(0), partes: [], segs: []}, extra);
  const sumar = (r, fi) => {
    r.partes.push(fi);
    const s = I.filas[fi].s;
    if (r.segs.indexOf(s) < 0) r.segs.push(s);
    for (let p = 0; p < P; p++) r.v[p] = mas(r.v[p], I.v[fi][p]);
  };
  const total = fila('T', 't', seg === 'Compañía' ? 'Total Compañía' : 'Total ' + seg);
  const cats = D.cats.map((c, ci) => fila('C' + ci, 'c', c[2], {ci, num: c[1], k: c[0], est: [], excel: []}));
  const est = {};
  I.filas.forEach((f, fi) => {
    if (seg !== 'Compañía' && f.s !== seg) return;
    if (f.t === 't') { sumar(total, fi); return; }
    if (f.t === 'c') { sumar(cats[f.c], fi); cats[f.c].excel.push([f.s, f.num]); return; }
    const id = 'E' + f.c + '|' + f.k;
    let r = est[id];
    if (!r) { r = est[id] = fila(id, 'e', f.n, {ci: f.c, k: f.k, largo: [], fuente: []}); cats[f.c].est.push(r); }
    sumar(r, fi);
    if (f.l && r.largo.indexOf(f.l) < 0) r.largo.push(f.l);
    if (f.f && r.fuente.indexOf(f.f) < 0) r.fuente.push(f.f);
  });
  const presentes = cats.filter((c) => c.partes.length), todas = [total], porId = {};
  presentes.forEach((c) => { todas.push(c); c.est.forEach((e) => { e.cat = c; todas.push(e); }); });
  todas.forEach((r) => {
    porId[r.id] = r;
    r.celdas = r.partes.map((fi) => I.filas[fi].x);
    r.notas = (pi) => r.partes.reduce((a, fi) => a.concat((porNota[fi] && porNota[fi][pi]) || []), []);
  });
  return {seg, total, cats: presentes, todas, porId};
}

// ------------------------------------------------------------ cifras de unos meses
export function enMeses(v, ms) {
  let t = 0, p = 0, n = 0;
  for (let j = 0; j < ms.length; j++) { const x = v[ms[j]]; if (x) { t += x[0]; p += x[1]; n++; } }
  return n && t ? {t, p, n, pct: (p / t) * 100} : null;
}
export function sumaFilas(rs, P) {
  const v = new Array(P).fill(0);
  rs.forEach((r) => { for (let p = 0; p < P; p++) v[p] = mas(v[p], r.v[p]); });
  return v;
}
// Bloque anterior del mismo largo (solo si los meses elegidos van seguidos): nov → oct; ago–oct → may–jul
export function anterior(ms) {
  const k = ms.length, a = ms[0], b = ultimo(ms);
  if (b - a !== k - 1 || a - k < 0) return null;
  return rango(a - k, a - 1);
}
export const delta = (a, b) => (a && b ? a.pct - b.pct : null);

// ------------------------------------------------------------ lo elegido: foco de la tabla › tipos de estudio › categorías › total
export function seleccion(M, st, conFoco) {
  if (conFoco && st.foco && M.porId[st.foco]) return {rs: [M.porId[st.foco]], tipo: 'foco'};
  if (st.est.length) { const rs = st.est.map((id) => M.porId[id]).filter(Boolean); return {rs, tipo: 'e', vacio: !rs.length}; }
  if (st.cats.length) { const rs = st.cats.map((ci) => M.porId['C' + ci]).filter(Boolean); return {rs, tipo: 'c', vacio: !rs.length}; }
  return {rs: [M.total], tipo: 't'};
}
export function nombreSel(sel) {
  if (sel.vacio) return 'Sin datos en este segmento';
  if (sel.rs.length === 1) { const r = sel.rs[0]; return r.tipo === 'c' ? r.num + ' · ' + r.nombre : r.nombre; }
  return sel.rs.length + (sel.tipo === 'c' ? ' categorías' : ' tipos de estudio');
}

// ------------------------------------------------------------ tabla: total, categorías y sus estudios, con filtros y orden
// orden = {k: 'num' | 'pct' | 'delta' | 'vol', dir: 1 (mayor primero) | -1}
export function tabla(M, st, ms, orden) {
  const ant = anterior(ms), fe = st.est.length ? st.est : null;
  const val = (r) => { const a = enMeses(r.v, ms), b = ant ? enMeses(r.v, ant) : null; return {a, b, d: delta(a, b)}; };
  const llave = (x) => (orden.k === 'pct' ? (x.a ? x.a.pct : -1e9) : orden.k === 'delta' ? (x.d == null ? -1e9 : x.d) : x.a ? x.a.t : -1e9);
  const ordenar = (arr) => (orden.k === 'num' ? (orden.dir < 0 ? arr.slice().reverse() : arr)
    : arr.slice().sort((p, q) => (llave(q.x) - llave(p.x)) * orden.dir));
  let cats = M.cats;
  if (st.cats.length) cats = cats.filter((c) => st.cats.indexOf(c.ci) >= 0);
  if (fe) cats = cats.filter((c) => c.est.some((e) => fe.indexOf(e.id) >= 0));
  const grupos = ordenar(cats.map((c) => ({r: c, x: val(c)}))).map((g) => {
    const es = g.r.est.filter((e) => !fe || fe.indexOf(e.id) >= 0).map((e) => ({r: e, x: val(e)}));
    const base = es.reduce((a, e) => a + (e.x.a ? e.x.a.t : 0), 0);
    es.forEach((e) => { e.peso = base && e.x.a ? e.x.a.t / base : null; });
    return {r: g.r, x: g.x, est: ordenar(es)};
  });
  const total = {r: M.total, x: val(M.total)};
  grupos.forEach((g) => { g.peso = total.x.a && g.x.a ? g.x.a.t / total.x.a.t : null; });
  return {total, grupos, ant};
}
export function filasDe(T) {
  const out = [T.total];
  T.grupos.forEach((g) => { out.push(g); g.est.forEach((e) => out.push(e)); });
  return out;
}

// ------------------------------------------------------------ alertas: último mes elegido frente al anterior, filas de la tabla
export const NIVELES = {
  critica: {nom: 'Crítica', pl: 'críticas', ord: 0},
  alta: {nom: 'Alta', pl: 'altas', ord: 1},
  seguimiento: {nom: 'En seguimiento', pl: 'en seguimiento', ord: 2},
  mejora: {nom: 'Mejora', pl: 'mejoras', ord: 3},
};
export function zDe(a, b) {
  const pa = a[1] / a[0], pb = b[1] / b[0], pp = (a[1] + b[1]) / (a[0] + b[0]);
  const se = Math.sqrt(pp * (1 - pp) * (1 / a[0] + 1 / b[0]));
  return se ? (pa - pb) / se : 0;
}
export function alertas(D, M, st) {
  const U = D.umbrales, i = ultimo(st.meses), j = i - 1, lista = [];
  if (j < 0) return {lista, i, j: null};
  const T = tabla(M, st, [i], {k: 'num', dir: 1});
  filasDe(T).forEach((f) => {
    const r = f.r, a = r.v[i], b = r.v[j];
    if (!a || !b || a[1] > a[0] || b[1] > b[0] || a[0] < U.nMin || b[0] < U.nMin) return;
    const d = (a[1] / a[0] - b[1] / b[0]) * 100, z = zDe(a, b), sig = Math.abs(z) >= U.z, vol = a[0] / b[0] - 1;
    const cc = r.notas(i).filter((n) => n.tipo === 'cc');
    let nivel = null, motivo = '';
    if (cc.length) { nivel = 'seguimiento'; motivo = 'Suma estudios distintos a los del mes anterior: la variación no compara lo mismo.'; }
    else if (d <= -U.critica && sig) nivel = 'critica';
    else if (d <= -U.alta && sig) nivel = 'alta';
    else if (d >= U.mejora && sig) nivel = 'mejora';
    else if (Math.abs(d) >= U.seguimiento) { nivel = 'seguimiento'; motivo = 'Se mueve mucho, pero cabe en el margen de error de su base.'; }
    else if (Math.abs(vol) >= U.volumen) { nivel = 'seguimiento'; motivo = 'Las encuestas ' + (vol > 0 ? 'suben' : 'bajan') + ' ' + Math.round(Math.abs(vol) * 100) + ' % frente al mes anterior: revisa la carga.'; }
    if (nivel) lista.push({nivel, r, d, z, sig, a, b, vol, motivo});
  });
  lista.sort((p, q) => NIVELES[p.nivel].ord - NIVELES[q.nivel].ord || Math.abs(q.d) - Math.abs(p.d));
  return {lista, i, j};
}
export const prioritarias = (al) => al.lista.filter((x) => x.nivel === 'critica' || x.nivel === 'alta');
// Los que más se movieron (cualquier dirección, base suficiente): para la tarjeta
export function movimientos(D, M, st, k) {
  const i = ultimo(st.meses), j = i - 1, out = [];
  if (j < 0) return out;
  filasDe(tabla(M, st, [i], {k: 'num', dir: 1})).forEach((f) => {
    const a = f.r.v[i], b = f.r.v[j];
    if (f.r.tipo === 't' || !a || !b || a[0] < D.umbrales.nMin || b[0] < D.umbrales.nMin || a[1] > a[0] || b[1] > b[0]) return;
    out.push({r: f.r, d: (a[1] / a[0] - b[1] / b[0]) * 100, sig: Math.abs(zDe(a, b)) >= D.umbrales.z});
  });
  return out.sort((p, q) => Math.abs(q.d) - Math.abs(p.d)).slice(0, k || 3);
}

// ------------------------------------------------------------ relato del encabezado: mayor alza y mayor caída entre los estudios
export function extremos(D, M, st, ms) {
  const ant = anterior(ms);
  if (!ant) return {alza: null, caida: null};
  let alza = null, caida = null;
  filasDe(tabla(M, st, ms, {k: 'num', dir: 1})).forEach((f) => {
    if (f.r.tipo !== 'e') return;
    const a = enMeses(f.r.v, ms), b = enMeses(f.r.v, ant);
    if (!a || !b || a.t < D.umbrales.nMin || b.t < D.umbrales.nMin || a.p > a.t || b.p > b.t) return;
    const d = a.pct - b.pct;
    if (d > 0 && (!alza || d > alza.d)) alza = {r: f.r, d};
    if (d < 0 && (!caida || d < caida.d)) caida = {r: f.r, d};
  });
  return {alza, caida};
}

// ------------------------------------------------------------ buscador: sin tildes ni mayúsculas, en categoría, estudio y nombre largo
export function buscar(MC, q, ms, max) {
  const toks = plano(q).split(' ').filter(Boolean);
  if (!toks.length) return [];
  const res = [];
  MC.todas.forEach((r) => {
    if (r.tipo === 't') return;
    const nom = plano(r.nombre);
    const hay = [nom, r.tipo === 'e' ? plano(r.cat.nombre) : '', plano((r.largo || []).join(' ')), r.segs.join(' ').toLowerCase(),
      r.tipo === 'c' ? r.num + ' categoria' : 'estudio'].join(' ');
    if (!toks.every((t) => hay.indexOf(t) >= 0)) return;
    const k = nom.indexOf(toks[0]);
    res.push({r, x: enMeses(r.v, ms), score: (k === 0 ? 0 : k > 0 ? 1 : 2) + (r.tipo === 'c' ? 0 : 0.5)});
  });
  return res.sort((a, b) => a.score - b.score || (b.x ? b.x.t : 0) - (a.x ? a.x.t : 0)).slice(0, max || 8);
}
export function coincide(r, q) {
  const toks = plano(q).split(' ').filter(Boolean);
  if (!toks.length) return false;
  const hay = plano(r.nombre) + ' ' + plano((r.largo || []).join(' '));
  return toks.every((t) => hay.indexOf(t) >= 0);
}

// ------------------------------------------------------------ opciones de los filtros (con las encuestas de los meses elegidos)
export function opcionesCat(M, ms) {
  return M.cats.map((c) => ({v: c.ci, etq: c.num + ' · ' + c.nombre, n: (enMeses(c.v, ms) || {t: 0}).t}));
}
export function opcionesEst(M, st, ms) {
  const out = [];
  M.cats.forEach((c) => {
    if (st.cats.length && st.cats.indexOf(c.ci) < 0) return;
    c.est.forEach((e) => out.push({v: e.id, etq: e.nombre, sub: c.num + ' · ' + c.nombre, segs: e.segs, n: (enMeses(e.v, ms) || {t: 0}).t}));
  });
  return out;
}

// ------------------------------------------------------------ CSV con los filtros activos (lo que muestra la tabla)
export function csv(D, I, M, st, ms, etqMeses) {
  const T = tabla(M, st, ms, {k: 'num', dir: 1}), f2 = (x) => (x == null ? '' : x.toFixed(2).replace('.', ','));
  const cab = ['indicador', 'segmento', 'meses', 'numero', 'categoria', 'tipo_fila', 'estudio', 'segmentos', 'encuestas',
    'positivos', 'porcentaje', 'variacion_pp', 'periodo_anterior', 'notas'];
  const lin = filasDe(T).map((f) => {
    const r = f.r, a = f.x.a, c = r.tipo === 'e' ? r.cat : r.tipo === 'c' ? r : null;
    const notas = [];
    ms.forEach((pi) => r.notas(pi).forEach((n) => notas.push(D.periodos[pi] + ' ' + n.s + ': ' + n.texto)));
    return [I.nombre, M.seg, etqMeses, c ? c.num : '', c ? c.nombre : '', {t: 'Total', c: 'Categoría', e: 'Estudio'}[r.tipo],
      r.tipo === 'e' ? r.nombre : '', r.segs.join(' + '), a ? a.t : '', a ? a.p : '', a ? f2(a.pct) : '', f2(f.x.d),
      T.ant ? T.ant.map((i) => D.periodos[i]).join(' ') : '', notas.join(' | ')]
      .map((v) => { v = String(v); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';');
  });
  return '﻿' + [cab.join(';')].concat(lin).join('\r\n');
}
