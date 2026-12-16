// tabla.jsx · detalle con volumetría y % ejecutado: Total arriba, categorías 01–07 con círculo +/− y sus tipos de estudio.
// Clic en una fila = foco (la tendencia y el anillo la muestran); clic en el encabezado = ordenar; el cursor sobre un % da el resumen
// (% del indicador, encuestas y respuestas positivas de ese mes o periodo).
import {Fragment} from 'react';
import {f0, fN, mesC, mesL, p1, pp} from './formato.js';
import {coincide, enMeses, tabla} from './logica.js';
import {Info, Marca, SegChips, Spark, Var, useTip} from './ui.jsx';

// tipo de nota del ETL → [clase, rótulo]; «corregido» (fix) y «cambia» (cc) no se muestran (pedido del usuario, 2026-12-16)
const NOTA = {inv: ['mal', 'dato inválido'], pmt: ['mal', 'revisar'], ns: ['gris', 'no suma'], cero: ['gris', '0 positivos']};
const OCULTAS = ['fix', 'cc'];

function Marcas({r, ms, per, varios}) {
  const vistas = {}, out = [];
  ms.forEach((pi) => r.notas(pi).forEach((n) => {
    const k = n.tipo;
    if (OCULTAS.indexOf(k) >= 0) return;
    (vistas[k] || (vistas[k] = [])).push((varios ? mesC(per[pi]) + ' · ' : '') + (r.segs.length > 1 ? n.s + ': ' : '') + n.texto);
  }));
  Object.keys(vistas).forEach((k) => {
    const def = NOTA[k] || ['gris', k];
    out.push(<Marca key={k} tipo={def[0]} tip={<><div className="t">{def[1]}</div>{vistas[k].map((t, j) => <div key={j}>{t}</div>)}</>}>{def[1]}</Marca>);
  });
  return out;
}

export function TablaDetalle({c}) {
  const {D, I, M, st, set, ms, orden, setOrden, abiertas, setAbiertas, q, per} = c;
  const tip = useTip(), T = tabla(M, st, ms, orden), unMes = ms.length === 1, nMin = D.umbrales.nMin;
  const prev = unMes ? [ms[0] - 2, ms[0] - 1].filter((i) => i >= 0) : [];
  const abierta = (g) => abiertas.indexOf(g.r.ci) >= 0 || (st.est.length > 0) || (q.trim() && g.est.some((e) => coincide(e.r, q)));
  const toggle = (ci) => setAbiertas(abiertas.indexOf(ci) >= 0 ? abiertas.filter((x) => x !== ci) : abiertas.concat([ci]));
  const etqAnt = T.ant ? (T.ant.length === 1 ? mesC(per[T.ant[0]]) : mesC(per[T.ant[0]]) + ' a ' + mesC(per[T.ant[T.ant.length - 1]])) : null;
  const ordBtn = (k, t, title) => {
    const on = orden.k === k;
    return (
      <button type="button" className={'ord' + (on ? ' on' : '')} title={title} onClick={() => setOrden({k, dir: on ? -orden.dir : 1})}>
        {t}<i aria-hidden="true">{on ? (orden.dir > 0 ? (k === 'num' ? '↑' : '↓') : (k === 'num' ? '↓' : '↑')) : '↕'}</i>
      </button>
    );
  };
  // resumen al pasar el cursor por un %: lo primero son las tres cifras (%, encuestas y positivos)
  const cifras = (a, cuando) => (a ? (
    <dl className="tip-cifras">
      <div><dt>{I.nombre}{cuando ? ' · ' + cuando : ''}</dt><dd>{p1(a.pct)}</dd></div>
      <div><dt>Encuestas</dt><dd>{f0(a.t)}</dd></div>
      <div><dt>{I.positivo}</dt><dd>{f0(a.p)}</dd></div>
    </dl>
  ) : <>Sin encuestas{cuando ? ' en ' + cuando : ''}.<br /></>);
  const resumenMes = (r, i) => (
    <>
      <div className="t">{r.tipo === 'c' ? r.num + ' · ' : ''}{r.nombre}</div>
      {cifras(enMeses(r.v, [i]), mesL(per[i]))}
    </>
  );
  const resumen = (r, x) => (
    <>
      <div className="t">{r.tipo === 'c' ? r.num + ' · ' : ''}{r.nombre}</div>
      {cifras(x.a, unMes ? mesL(per[ms[0]]) : 'periodo')}
      {x.b && <>{etqAnt}: {p1(x.b.pct)} ({f0(x.b.t)} enc.) · variación <b>{pp(x.d)}</b><br /></>}
      {r.segs.length > 1 && <span className="nota">Suma de {r.segs.join(' y ')}<br /></span>}
      {r.largo && r.largo.length > 0 && <span className="nota">En el Excel: «{r.largo.join(' / ')}»<br /></span>}
      {r.fuente && r.fuente.length > 0 && <span className="nota">Origen: {r.fuente.join(', ')}<br /></span>}
      <span className="nota">Celda: {r.celdas.join(' · ')}</span>
    </>
  );
  const fila = (f, peso, g) => {
    const r = f.r, a = f.x.a, sel = st.foco === r.id, hit = q.trim() && r.tipo !== 't' && coincide(r, q), abre = g && abierta(g);
    const pts = per.map((_, i) => (r.v[i] ? {i, v: (r.v[i][1] / r.v[i][0]) * 100} : null)).filter(Boolean);
    const cls = 'tj-' + r.tipo + (sel ? ' sel' : '') + (hit ? ' hit' : '') + (a ? '' : ' vacia');
    return (
      <tr key={r.id} id={'fila-' + r.id} className={cls} onClick={() => set({foco: sel ? null : r.id})} aria-selected={sel}>
        <th scope="row" className="tj-nom">
          <span className="tj-in">
            {r.tipo === 'c' && (
              <button type="button" className="mm" aria-expanded={abre} aria-label={(abre ? 'Contraer ' : 'Abrir ') + r.nombre}
                onClick={(e) => { e.stopPropagation(); toggle(r.ci); }}><svg viewBox="0 0 12 12" aria-hidden="true"><path d={abre ? 'M2.5 6h7' : 'M2.5 6h7M6 2.5v7'} /></svg></button>
            )}
            {r.tipo === 'c' && <span className="tj-num">{r.num}</span>}
            <span className="tj-tx" title={r.nombre}>{r.nombre}</span>
            {M.seg === 'Compañía' && r.tipo === 'e' && <SegChips segs={r.segs} />}
            {r.tipo === 'c' && r.est.length > 0 && <small className="tj-n">{r.est.length}</small>}
            {a && a.t < nMin && <Marca tipo="ojo" tip={<>Menos de {nMin} encuestas: el % se mueve mucho por pocas respuestas.</>}>base baja</Marca>}
            <Marcas r={r} ms={ms} per={per} varios={!unMes} />
          </span>
        </th>
        {prev.map((i) => { const x = enMeses(r.v, [i]); return <td key={i} className="num tj-prev" {...(x ? tip(resumenMes(r, i)) : {})}>{x ? p1(x.pct) : '—'}</td>; })}
        <td className="num tj-pct" tabIndex={-1} {...tip(resumen(r, f.x))}><b>{a ? p1(a.pct) : <span className="sinm">sin medición</span>}</b></td>
        <td className="num tj-d"><Var d={f.x.d} umbral={D.umbrales.pp} /></td>
        <td className="tj-peso">{peso != null ? <><span className="ap-b"><i style={{width: Math.min(100, peso * 100) + '%'}} /></span>{peso > 0 && peso < 0.1 ? fN(peso * 100, 1) : fN(peso * 100, 0)} %</> : <span className="nota">—</span>}</td>
        <td className="tj-spk"><Spark pts={pts} n={per.length} sel={ms} alto={26} color={r.tipo === 't' ? 'var(--rojo)' : 'var(--ink-3)'} /></td>
      </tr>
    );
  };
  const nCols = 5 + prev.length;
  return (
    <div className="tw tj-w">
      <table className="tabla tj">
        <caption className="sr">Detalle de {I.nombre} por categoría y tipo de estudio, {M.seg}</caption>
        <thead>
          <tr>
            <th scope="col" className="tj-nom">{ordBtn('num', 'Categoría y tipo de estudio', 'Orden del Excel (numeración 01–07)')}</th>
            {prev.map((i) => <th key={i} scope="col" className="num tj-prev">% {mesC(per[i])}</th>)}
            <th scope="col" className="num tj-pct">{ordBtn('pct', '% ' + (unMes ? mesC(per[ms[0]]) : 'periodo'), 'Ordenar por % ' + I.corto)}</th>
            <th scope="col" className="num tj-d">{ordBtn('delta', 'Variación', 'Ordenar por variación frente a ' + (etqAnt || 'el periodo anterior'))}</th>
            <th scope="col" className="tj-peso">Peso <Info>Parte de las encuestas del nivel de arriba: una categoría frente al total; un tipo de estudio frente a su categoría.</Info></th>
            <th scope="col" className="tj-spk">Mes a mes</th>
          </tr>
        </thead>
        <tbody>
          {fila(T.total, null)}
          {T.grupos.map((g) => (
            <Fragment key={g.r.id}>
              {fila(g, g.peso, g)}
              {abierta(g) && g.est.map((e) => fila(e, e.peso))}
              {abierta(g) && !g.est.length && <tr className="tj-e vacia"><td colSpan={nCols} className="nota">Sin tipos de estudio en {M.seg}: la categoría no se mide en este segmento.</td></tr>}
            </Fragment>
          ))}
          {!T.grupos.length && <tr><td colSpan={nCols} className="vacio">Ninguna categoría coincide con los filtros en {M.seg}.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
export const pieTabla = (I, etqAnt, nMin) => (
  <>% = {I.positivo.toLowerCase()} ÷ encuestas · pasa el cursor por un % para ver sus encuestas · variación en puntos porcentuales (pp) frente a {etqAnt || 'el periodo anterior'} · base baja = menos de {nMin} encuestas</>
);
export {mesL};
