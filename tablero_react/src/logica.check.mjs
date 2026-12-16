// npm run check · logica.js debe dar las mismas cifras que el ETL de Python (bloque control de datos.js) en todo
// indicador × segmento × mes, las cifras oficiales de etl/config.py, sumas de varios meses, filtros y alertas completas.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {NIVELES, SEGS, alertas, anterior, buscar, csv, enMeses, filasDe, modelo, rango, seleccion, sumaFilas, tabla} from './logica.js';

const js = fs.readFileSync(new URL('../../tablero/datos.js', import.meta.url), 'utf8');
const D = JSON.parse(js.slice(js.indexOf('window.DATOS=') + 13).trim().replace(/;$/, ''));
const P = D.periodos.length, todos = rango(0, P - 1);
let n = 0;
for (const I of D.indicadores) {
  for (const seg of SEGS.filter((s) => s === 'Compañía' || I.segs.indexOf(s) >= 0)) {
    const M = modelo(D, I, seg);
    for (let p = 0; p < P; p++) {
      assert.deepEqual(M.total.v[p] || 0, I.control[seg][p], `${I.id} ${seg} ${D.periodos[p]}: total`);
      D.cats.forEach((_, ci) => {
        const r = M.porId['C' + ci];
        assert.deepEqual(r ? r.v[p] || 0 : 0, I.controlCat[seg][ci][p], `${I.id} ${seg} ${D.periodos[p]}: categoría ${ci + 1}`);
        n++;
      });
      // un estudio de Compañía = la suma de sus partes en UMM y UMC
      if (seg === 'Compañía') M.todas.filter((r) => r.tipo === 'e').forEach((r) => {
        const t = r.partes.reduce((a, fi) => a + (I.v[fi][p] ? I.v[fi][p][0] : 0), 0);
        assert.equal(r.v[p] ? r.v[p][0] : 0, t, `${I.id} ${r.nombre} ${D.periodos[p]}`);
      });
    }
    // varios meses = suma de los meses; tabla sin filtros: categorías y estudios presentes
    const x = enMeses(M.total.v, todos);
    assert.equal(x.t, I.control[seg].reduce((a, v) => a + (v ? v[0] : 0), 0), `${I.id} ${seg}: suma de todos los meses`);
    const T = tabla(M, {cats: [], est: []}, [P - 1], {k: 'pct', dir: 1});
    assert.equal(T.grupos.length, M.cats.length);
    for (let g = 1; g < T.grupos.length; g++) {
      const a = T.grupos[g - 1].x.a, b = T.grupos[g].x.a;
      if (a && b) assert.ok(a.pct >= b.pct, 'orden por %');
    }
    // filtros: una categoría = su fila; un estudio = su fila
    const c0 = M.cats[0], e0 = M.todas.find((r) => r.tipo === 'e');
    assert.equal(seleccion(M, {cats: [c0.ci], est: []}).rs[0], c0);
    assert.equal(seleccion(M, {cats: [], est: [e0.id]}).rs[0], e0);
    assert.deepEqual(sumaFilas([c0], P), c0.v);
    // alertas completas
    for (const ms of [[P - 1], rango(P - 3, P - 1)]) {
      alertas(D, M, {meses: ms, cats: [], est: []}).lista.forEach((a) => assert.ok(a.nivel in NIVELES && a.r && isFinite(a.d)));
    }
    assert.ok(csv(D, I, M, {cats: [], est: []}, [P - 1], 'x').split('\r\n').length > M.cats.length);
  }
}
// Las cifras oficiales son las de la copia fija del Excel (tests/fixtures, las exige pytest). Si el Excel de Inputs/ cambió
// esos meses (estudios nuevos, cifras corregidas), aquí solo se avisa: lo que sí debe cuadrar siempre es logica.js con el ETL.
const distintas = [];
for (const [id, seg, per, t, p] of D.oficial || []) {
  const I = D.indicadores.find((x) => x.id === id), i = D.periodos.indexOf(per), v = modelo(D, I, seg).total.v[i];
  if (!v || v[0] !== t || v[1] !== p) distintas.push(`${id} ${seg} ${per}: ${v ? v.join(' / ') : 'sin dato'} (copia fija ${t} / ${p})`);
}
if (distintas.length) console.log('aviso: el Excel de Inputs/ cambió frente a la copia fija de pruebas en ' + distintas.join(' · '));
assert.deepEqual(anterior([P - 1]), [P - 2]);
assert.equal(anterior([0, 2]), null);
const MC = modelo(D, D.indicadores[0], 'Compañía');
assert.ok(buscar(MC, 'whatsapp', [P - 1]).length >= 2, 'el buscador encuentra WhatsApp');
assert.ok(buscar(MC, 'atencion', [P - 1])[0].r.tipo === 'c', 'una categoría sale primero');
assert.equal(filasDe(tabla(MC, {cats: [], est: []}, [P - 1], {k: 'num', dir: 1}))[0].r, MC.total);
console.log(`logica OK: ${n} cifras por categoría cuadran con el ETL; ${(D.oficial || []).length - distintas.length} de ${(D.oficial || []).length} oficiales iguales a la copia fija; búsqueda, orden, filtros y alertas`);
