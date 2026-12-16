// vistas.jsx · una vista por indicador (se arma desde DATOS.indicadores: un indicador nuevo trae su vista).
import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence, motion} from 'motion/react';
import {etqCorta, etqMeses, f0, fN, mesC, mesL, p1, pp} from './formato.js';
import {NIVELES, alertas, anterior, enMeses, extremos, movimientos, nombreSel, prioritarias, seleccion, sumaFilas} from './logica.js';
import {COL_SEG, Cuenta, Dona, Ico, Info, Kpi, SegChips, Selector, Spark, Tendencia, Var} from './ui.jsx';
import {TablaDetalle, pieTabla} from './tabla.jsx';

const Em = ({children}) => <em className="em">{children}</em>;
function Hero({paso, titulo, children, extra}) {
  return (
    <section className="hero">
      <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
      <span className="paso">{paso}</span>
      <h2>{titulo}</h2>
      {children && <p className="lede">{children}</p>}
      {extra}
    </section>
  );
}
function Panel({titulo, sub, children, className = '', der, tour}) {
  return (
    <section className={'panel ' + className} data-tour={tour}>
      <header>
        <div><h3>{titulo}</h3>{sub && <p className="sub">{sub}</p>}</div>
        {der}
      </header>
      {children}
    </section>
  );
}
export const conSigla = (I) => (I.sigla ? I.nombre + ' (' + I.sigla + ')' : I.nombre);
export const NOM_SEG = {'Compañía': 'Compañía', UMM: 'UMM · Masivo', UMC: 'UMC · Corporativo'};
export const reglas = (D, i, j, per) => (
  <>
    Compara {i != null ? mesL(per[i]) : 'el último mes elegido'} con {j != null ? mesL(per[j]) : 'el mes anterior'} en cada fila de la tabla (total, categorías y tipos de estudio) con {D.umbrales.nMin} encuestas o más en los dos meses.<br />
    <b>Crítica</b>: baja {fN(D.umbrales.critica, 1)} pp o más y la caída es significativa (prueba z al 95 %).<br />
    <b>Alta</b>: baja {fN(D.umbrales.alta, 1)} pp o más, significativa.<br />
    <b>Mejora</b>: sube {fN(D.umbrales.mejora, 1)} pp o más, significativa.<br />
    <b>En seguimiento</b>: se mueve {fN(D.umbrales.seguimiento, 0)} pp o más sin ser significativa, las encuestas cambian {fN(D.umbrales.volumen * 100, 0)} % o más, o la categoría suma estudios distintos a los del mes anterior.
  </>
);

// ------------------------------------------------------------ vista de un indicador
export function VistaIndicador({c}) {
  const {D, I, M, st, set, ms, per, onMes, alertasAbiertas, setAlertas, otros, irA, verFila} = c;
  const P = per.length, U = D.umbrales, ant = anterior(ms), etqAnt = ant ? etqCorta(per, ant) : null;
  const sel = seleccion(M, st, false), v = sumaFilas(sel.rs, P), x = enMeses(v, ms), xb = ant ? enMeses(v, ant) : null;
  const selF = seleccion(M, st, true), vF = sumaFilas(selF.rs, P), xF = enMeses(vF, ms);
  const al = alertas(D, M, st), mov = movimientos(D, M, st, 3), ex = extremos(D, M, st, ms);
  const [modo, setModo] = useState('total');
  const nombre = nombreSel(sel), d = x && xb ? x.pct - xb.pct : null;
  const filtrado = sel.tipo !== 't';
  const serie = (vv) => per.map((_, i) => (vv[i] ? {i, v: (vv[i][1] / vv[i][0]) * 100, t: vv[i][0], p: vv[i][1]} : null)).filter(Boolean);
  // tendencia: lo elegido (o la fila en foco); en Compañía, «Por segmento» suma UMM y UMC del mismo corte
  const series = [{k: 'sel', nombre: selF.tipo === 't' ? 'Total ' + M.seg : nombreSel(selF), color: COL_SEG['Compañía'], pts: serie(vF)}];
  if (M.seg === 'Compañía' && modo === 'seg') {
    I.segs.forEach((s) => {
      const Ms = c.modeloDe(I, s), ids = selF.rs.map((r) => r.id), rs = ids.map((id) => Ms.porId[id]).filter(Boolean);
      series.push({k: s, nombre: NOM_SEG[s], color: COL_SEG[s], txt: s === 'UMC' ? '#1A1517' : null, pts: serie(sumaFilas(rs, P))});
    });
  }
  const vol = per.map((_, i) => (vF[i] ? vF[i][0] : 0));
  const version = st.foco + '|' + st.cats.join(',') + '|' + st.est.join(',') + '|' + ms.join(',') + '|' + M.seg;
  const alcance = (filtrado ? nombre + ' · ' : '') + NOM_SEG[M.seg];
  const enSeg = (s) => {
    const Ms = c.modeloDe(I, s), rs = sel.rs.map((r) => Ms.porId[r.id]).filter(Boolean);
    return rs.length ? enMeses(sumaFilas(rs, P), ms) : null;
  };
  const vecinos = (M.seg === 'Compañía' ? I.segs : I.segs.length > 1 ? ['Compañía'] : []).map((s) => ({s, x: enSeg(s)}));
  const segs = (campo) => vecinos.length > 0 && (
    <div className="kpi-segs">
      {vecinos.map((o) => (
        <span key={o.s} title={NOM_SEG[o.s]}><i style={{background: COL_SEG[o.s]}} />{o.s}<b>{o.x ? (campo === 't' ? f0(o.x.t) : p1(o.x.pct)) : '—'}</b></span>
      ))}
    </div>
  );

  return (
    <>
      <Hero paso={conSigla(I) + ' · ' + alcance + ' · ' + etqMeses(per, ms)}
        titulo={sel.vacio ? <>Sin encuestas para este corte en {M.seg}</> : x ? <Em>{p1(x.pct)}</Em> : <>Sin encuestas en {etqMeses(per, ms)}</>}
        extra={M.seg === 'Compañía' && <p className="hero-nota"><span className="nac" title="Compañía suma los estudios de UMM y UMC">Compañía = UMM + UMC</span></p>}>
        {x && (
          <>
            {d == null ? 'Sin un periodo anterior igual para comparar' : <>{Math.abs(d) < U.pp ? 'Se mantiene' : d > 0 ? 'Sube' : 'Baja'} <b>{pp(d)}</b> frente a {etqAnt} ({p1(xb.pct)})</>}
            {', con '}<b>{f0(x.t)}</b> encuestas{filtrado ? ' en ' + nombre : ''}.
            {ex.alza && <> Lo que más subió: <b>{ex.alza.r.nombre}</b> ({pp(ex.alza.d)}).</>}
            {ex.caida && <> Lo que más bajó: <b>{ex.caida.r.nombre}</b> ({pp(ex.caida.d)}).</>}
          </>
        )}
      </Hero>

      <div className="kpis k3" data-tour="kpis">
        <Kpi i={0} version={version}>
          <span className="et">Encuestas<Info>Volumetría: respuestas válidas de {nombre.toLowerCase()} en {M.seg}, {etqMeses(per, ms)}.</Info></span>
          <span className="v"><Cuenta v={x ? x.t : null} /></span>
          <Spark pts={per.map((_, i) => (v[i] ? {i, v: v[i][0]} : null)).filter(Boolean)} n={P} sel={ms} halo />
          {segs('t')}
          <span className="pie">{x && xb ? <><Var d={(x.t / xb.t - 1) * 100} unidad="%" sube="neutro" /> vs {etqAnt}</> : 'sin periodo anterior para comparar'}</span>
        </Kpi>
        <Kpi i={1} version={version} className="k-rojo">
          <span className="et">{I.positivo}<Info>{I.definicion} Más alto = mejor.</Info></span>
          <span className="v"><Cuenta v={x ? x.p : null} /></span>
          <Spark pts={serie(v).map((p) => ({i: p.i, v: p.v}))} n={P} sel={ms} color="#fff" fin="#1A1517" halo />
          {segs('p')}
          <span className="pie">{x ? <><b className="kpi-pct">{p1(x.pct)}</b> de las encuestas · <Var d={d} umbral={U.pp} /> {etqAnt ? 'vs ' + etqAnt : ''}</> : 'sin encuestas'}</span>
        </Kpi>
        <KpiAlertas D={D} al={al} mov={mov} per={per} abierto={alertasAbiertas} abrir={() => setAlertas(true)} version={version} />
      </div>

      <div className="g g-2-1" data-tour="graficos">
        <Panel titulo="Tendencia mensual" className="p-tend"
          sub={<>% {I.positivo.toLowerCase()} de {selF.tipo === 'foco' ? <b>{nombreSel(selF)}</b> : nombre.toLowerCase()} · {NOM_SEG[M.seg]} · clic en un mes para verlo</>}
          der={M.seg === 'Compañía' && I.segs.length > 1 && <Selector id="modo-tend" aria="Líneas" val={modo} set={setModo} ops={[['total', 'Total'], ['seg', 'Por segmento']]} />}>
          <Tendencia series={series} vol={series.length === 1 ? vol : null} per={per} sel={ms} onMes={onMes} nmin={U.nMin} version={version} alto={250} />
        </Panel>
        <Panel titulo={I.nombre + ' de la selección'} className="p-dona"
          sub={<>{selF.tipo === 'foco' ? 'Fila elegida en la tabla' : filtrado ? 'Filtros activos' : 'Total ' + M.seg} · {etqMeses(per, ms)}</>}>
          {selF.tipo === 'foco' && (
            <button type="button" className="chip-foco" onClick={() => set({foco: null})} title="Quitar la fila elegida">
              Mostrando: <b>{nombreSel(selF)}</b><Ico k="cerrar" />
            </button>
          )}
          <Dona x={xF} etq={I.corto} version={version} />
          {xF && (
            <ul className="dn-ley">
              <li><i style={{background: 'var(--rojo)'}} /><span>{I.positivo}</span><b>{p1(xF.pct)}</b><small>{f0(xF.p)} encuestas</small></li>
              <li><i className="resto" /><span>{I.resto}</span><b>{p1(100 - xF.pct)}</b><small>{f0(Math.max(0, xF.t - xF.p))} encuestas</small></li>
            </ul>
          )}
          {xF && <p className="nota dn-n">de {f0(xF.t)} encuestas{xF.t < U.nMin ? ' · base baja' : ''}</p>}
          {otros.map((o) => o.x && (
            <button type="button" key={o.I.id} className="chip-ir" onClick={() => irA(o.I.id)}>En {o.I.nombre}: <b>{p1(o.x.pct)}</b><Ico k="ir" /></button>
          ))}
        </Panel>
      </div>

      <Panel titulo="Detalle por categoría y tipo de estudio" tour="tabla" className="p-tabla"
        sub={pieTabla(I, etqAnt, U.nMin)}
        der={
          <div className="tj-acc">
            <button type="button" className="btn-s" onClick={() => c.setAbiertas(M.cats.map((x) => x.ci))}>Expandir todo</button>
            <button type="button" className="btn-s" onClick={() => c.setAbiertas([])}>Contraer todo</button>
            <span className="semaforo"><span className="var sube">Sube</span><span className="var estable">Estable ±{fN(U.pp, 0)} pp</span><span className="var baja">Baja</span></span>
          </div>
        }>
        <TablaDetalle c={c} />
      </Panel>

      {createPortal(
        <AnimatePresence>
          {alertasAbiertas && <CajonAlertas D={D} I={I} M={M} al={al} per={per} cerrar={() => setAlertas(false)} verFila={verFila} />}
        </AnimatePresence>, document.body)}
    </>
  );
}

// ------------------------------------------------------------ tarjeta de alertas (late con críticas o altas; abre el cajón)
function KpiAlertas({D, al, mov, per, abierto, abrir, version}) {
  const pr = prioritarias(al), cnt = Object.keys(NIVELES).map((k) => [k, al.lista.filter((a) => a.nivel === k).length]).filter((x) => x[1]);
  const top = al.lista.length ? al.lista[0].nivel : 'ok';
  return (
    <Kpi i={2} version={version} className={'kpi-al ' + top} role="button" tabIndex={0} aria-haspopup="dialog" aria-expanded={abierto} data-tour="alertas"
      onClick={abrir} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } }}>
      <span className="et"><Ico k="alerta" />Alertas<Info>{reglas(D, al.i, al.j, per)}</Info></span>
      <span className="v"><Cuenta v={pr.length} /><small>{pr.length === 1 ? 'prioritaria' : 'prioritarias'}</small></span>
      <span className="niveles">{cnt.length ? cnt.map(([k, n]) => <i key={k} className={k}>{n} {n === 1 ? NIVELES[k].nom.toLowerCase() : NIVELES[k].pl}</i>) : <i className="ok">sin alertas</i>}</span>
      {mov.length > 0 && (
        <ol className="kal-top" aria-label="Lo que más se movió">
          {mov.map((m) => <li key={m.r.id}><span>{m.r.nombre}</span><Var d={m.d} sig={m.sig} umbral={D.umbrales.pp} /></li>)}
        </ol>
      )}
      <span className="pie">{al.j != null ? mesC(per[al.i]) + ' frente a ' + mesC(per[al.j]) : 'Sin mes anterior para comparar'} · <b>Ver todas</b></span>
    </Kpi>
  );
}

function CajonAlertas({D, I, M, al, per, cerrar, verFila}) {
  const [tab, setTab] = useState('pri'), ref = useRef(null);
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') cerrar(); };
    addEventListener('keydown', f);
    if (ref.current) ref.current.focus();
    return () => removeEventListener('keydown', f);
  }, []);
  const grupos = {pri: al.lista.filter((a) => a.nivel === 'critica' || a.nivel === 'alta'), mej: al.lista.filter((a) => a.nivel === 'mejora'),
    seg: al.lista.filter((a) => a.nivel === 'seguimiento'), todas: al.lista};
  const lista = grupos[tab];
  return (
    <>
      <motion.div className="velo" onClick={cerrar} initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} />
      <motion.aside className="cajon" role="dialog" aria-modal="true" aria-label={'Alertas de ' + I.nombre}
        initial={{x: '100%'}} animate={{x: 0}} exit={{x: '100%'}} transition={{type: 'spring', stiffness: 320, damping: 34}}>
        <header>
          <div>
            <span className="paso">Alertas · {I.nombre} · {NOM_SEG[M.seg]}</span>
            <h3>{al.j != null ? <>{mesL(per[al.i])} frente a {mesL(per[al.j])}</> : 'Sin mes anterior para comparar'}</h3>
          </div>
          <button type="button" className="x" ref={ref} onClick={cerrar} aria-label="Cerrar alertas"><Ico k="cerrar" /></button>
        </header>
        <Selector id="al-tab" aria="Tipo de alerta" val={tab} set={setTab}
          ops={[['pri', 'Prioritarias ' + grupos.pri.length], ['mej', 'Mejoras ' + grupos.mej.length], ['seg', 'Seguimiento ' + grupos.seg.length], ['todas', 'Todas ' + grupos.todas.length]]} />
        {lista.length ? (
          <ol className="al-lista">
            {lista.map((a, k) => (
              <motion.li key={a.r.id} className={'al ' + a.nivel} initial={{opacity: 0, x: 14}} animate={{opacity: 1, x: 0}} transition={{delay: 0.03 * k}}>
                <i className="al-p" aria-hidden="true" />
                <div className="al-x">
                  <div className="al-t">{a.r.tipo === 'c' ? a.r.num + ' · ' : ''}{a.r.nombre} {M.seg === 'Compañía' && a.r.tipo === 'e' && <SegChips segs={a.r.segs} />}</div>
                  <p>{a.r.tipo === 'e' ? a.r.cat.num + ' · ' + a.r.cat.nombre + ' · ' : ''}{p1((a.b[1] / a.b[0]) * 100)} → <b>{p1((a.a[1] / a.a[0]) * 100)}</b> · {f0(a.b[0])} → {f0(a.a[0])} enc.</p>
                  {a.motivo && <p className="al-m">{a.motivo}</p>}
                </div>
                <div className="al-d"><Var d={a.d} sig={a.sig} umbral={D.umbrales.pp} />
                  <Spark pts={per.map((_, i) => (a.r.v[i] ? {i, v: (a.r.v[i][1] / a.r.v[i][0]) * 100} : null)).filter(Boolean)} n={per.length} sel={[al.i]} alto={24} color="var(--ink-3)" />
                </div>
                <button type="button" className="al-f" onClick={() => { cerrar(); verFila(a.r); }}>Ver en la tabla</button>
              </motion.li>
            ))}
          </ol>
        ) : <p className="al-ok"><b>Nada en esta pestaña.</b> {tab === 'pri' ? 'Ninguna fila cae fuera del margen de error.' : ''}</p>}
        <footer className="al-pie">
          <p className="nota">{reglas(D, al.i, al.j, per)}</p>
        </footer>
      </motion.aside>
    </>
  );
}

