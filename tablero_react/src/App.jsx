// App.jsx · esqueleto: banner, dock de vistas (una por cada indicador que traiga el Excel), barra de filtros de vidrio,
// enrutado por #vista, teclado (1–N, Ctrl K, /, ?, Esc), tema guardado y recorrido guiado al entrar.
import {Component, useEffect, useRef, useState} from 'react';
import {AnimatePresence, LayoutGroup, MotionConfig, motion} from 'motion/react';
import {enMeses, modelo, opcionesCat, opcionesEst, seleccion, sumaFilas} from './logica.js';
import {mesC} from './formato.js';
import {COL_SEG, Ico, Selector, TipProvider} from './ui.jsx';
import {Buscador, Lista, MesPicker} from './filtros.jsx';
import {NOM_SEG, VistaIndicador, conSigla} from './vistas.jsx';
import {Tutorial, mostrarAlEntrar} from './tutorial.jsx';
import banner from '../../tablero/banner.webp';   // Vite lo mete en el HTML

const D = window.DATOS;
const CLAVE_TEMA = 'facilidad-sat-tema';
const segsDe = (I) => (I.segs.length > 1 ? ['Compañía'].concat(I.segs) : I.segs.slice());
const reducido = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

export default function App() {
  const ok = D && D.indicadores && D.indicadores.length && D.periodos && D.periodos.length;
  return (
    <MotionConfig reducedMotion="user">
      <TipProvider>
        <Escudo>{ok ? <Tablero /> : <SinDatos />}</Escudo>
      </TipProvider>
    </MotionConfig>
  );
}

// ------------------------------------------------------------ si una vista falla, el resto sigue y el mensaje dice qué hacer
class Escudo extends Component {
  constructor(p) { super(p); this.state = {error: null}; }
  static getDerivedStateFromError(error) { return {error}; }
  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    return (
      <div className="caida" role="alert">
        <h2>Esta vista no se pudo dibujar</h2>
        <p>Las demás vistas siguen disponibles en el menú. Vuelve a cargar la página; si se repite, comparte este detalle con quien mantiene el tablero:</p>
        <code>{String((e && e.message) || e)}</code>
        <button type="button" className="tour-btn prim" onClick={() => location.reload()}>Volver a cargar</button>
      </div>
    );
  }
}
function SinDatos() {
  return (
    <div className="caida" role="alert">
      <h2>Faltan los datos del tablero</h2>
      <p>Este archivo es la plantilla sin cifras. El tablero completo es <code>tablero/Facilidad_Satisfaccion.html</code> y se arma con <code>.venv/bin/python -m etl.actualizar</code>.</p>
    </div>
  );
}

function Tablero() {
  const PER = D.periodos, P = PER.length, IND = D.indicadores;
  const TABS = IND.map((I) => ({k: I.id, nom: I.nombre, I}));
  const deHash = () => {
    let h = location.hash.slice(1);
    try { h = decodeURIComponent(h); } catch (e) { /* hash raro: vista por defecto */ }
    return TABS.some((t) => t.k === h) ? h : TABS[0].k;
  };
  const [tab, setTab] = useState(deHash);
  const [st, setSt] = useState({meses: [P - 1], seg: 'Compañía', cats: [], est: [], foco: null});
  const [tema, setTema] = useState(() => document.documentElement.dataset.theme || 'light');
  const [orden, setOrden] = useState({k: 'num', dir: 1});
  const [abiertas, setAbiertas] = useState([]);
  const [q, setQ] = useState('');
  const [alertasAbiertas, setAlertas] = useState(false);
  const [tour, setTour] = useState(mostrarAlEntrar);
  const entrada = useRef(null), cache = useRef({});
  const modeloDe = (I, s) => cache.current[I.id + '|' + s] || (cache.current[I.id + '|' + s] = modelo(D, I, s));
  const set = (o) => setSt((s) => Object.assign({}, s, o));

  const T = TABS.find((t) => t.k === tab) || TABS[0], I = T.I;
  const segOk = I ? (segsDe(I).indexOf(st.seg) >= 0 ? st.seg : segsDe(I)[0]) : st.seg;
  const sto = Object.assign({}, st, {seg: segOk}), ms = st.meses;
  const M = I ? modeloDe(I, segOk) : null, MC = I ? modeloDe(I, 'Compañía') : null;

  // cambiar de vista conserva meses, segmento y categorías; quita los estudios que el otro indicador no tiene
  const ir = (k) => {
    const T2 = TABS.find((t) => t.k === k);
    if (!T2) return;
    if (T2.I) {
      const s2 = segsDe(T2.I).indexOf(st.seg) >= 0 ? st.seg : segsDe(T2.I)[0], M2 = modeloDe(T2.I, s2);
      set({seg: s2, est: st.est.filter((id) => M2.porId[id]), foco: st.foco && M2.porId[st.foco] ? st.foco : null});
    }
    setTab(k);
    setAlertas(false);
    if (location.hash.slice(1) !== k) history.replaceState(null, '', '#' + k);
    window.scrollTo({top: 0, behavior: reducido() ? 'auto' : 'smooth'});
  };
  useEffect(() => { const f = () => setTab(deHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { document.documentElement.dataset.theme = tema; try { localStorage.setItem(CLAVE_TEMA, tema); } catch (e) { /* sin almacenamiento */ } }, [tema]);
  useEffect(() => { document.title = conSigla(I) + ' · Facilidad y Satisfacción · Claro'; }, [tab]);

  const enfocarBuscador = () => {
    if (entrada.current) { entrada.current.focus(); entrada.current.select(); }
  };
  // Teclas: 1–N vistas · Ctrl K o / buscador · ? recorrido · Esc suelta la fila elegida (nada de esto mientras se escribe)
  useEffect(() => {
    const f = (e) => {
      if (tour) return;
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enfocarBuscador(); return; }
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      if (e.key === '/') { e.preventDefault(); enfocarBuscador(); return; }
      if (e.key === '?') { setTour(true); return; }
      if (e.key === 'Escape' && st.foco && !alertasAbiertas) { set({foco: null}); return; }
      const n = +e.key;
      if (n >= 1 && n <= TABS.length && !e.ctrlKey && !e.metaKey && !e.altKey) ir(TABS[n - 1].k);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });

  // Clic en un mes de la tendencia: solo ese; con Ctrl/Mayús lo suma o lo quita (siempre queda al menos uno)
  const onMes = (i, sumar) => {
    let m = sumar ? (ms.indexOf(i) >= 0 ? ms.filter((x) => x !== i) : ms.concat([i])) : [i];
    if (!m.length) m = [i];
    set({meses: m.sort((a, b) => a - b)});
  };
  const resaltar = (id, mover) => setTimeout(() => {
    const el = document.getElementById('fila-' + id);
    if (!el) return;
    if (mover) el.scrollIntoView({block: 'center', behavior: reducido() ? 'auto' : 'smooth'});
    el.classList.remove('brilla');
    void el.offsetWidth;
    el.classList.add('brilla');
    setTimeout(() => el.classList.remove('brilla'), 2600);
  }, 160);
  // Buscador: filtra el tablero a la categoría o al estudio, abre su categoría y resalta su fila
  const elegir = (r) => {
    const seg = segOk === 'Compañía' || r.segs.indexOf(segOk) >= 0 ? segOk : r.segs.length === 1 ? r.segs[0] : 'Compañía';
    set(r.tipo === 'c' ? {cats: [r.ci], est: [], foco: null, seg} : {cats: [], est: [r.id], foco: null, seg});
    setAbiertas((a) => (a.indexOf(r.ci) >= 0 ? a : a.concat([r.ci])));
    setQ('');
    if (entrada.current) entrada.current.blur();
    resaltar(r.id, false);
  };
  // «Ver en la tabla» (alertas): abre la categoría, enfoca la fila y la trae a la vista
  const verFila = (r) => {
    if (r.tipo === 'e') setAbiertas((a) => (a.indexOf(r.ci) >= 0 ? a : a.concat([r.ci])));
    set({foco: r.tipo === 't' ? null : r.id});
    resaltar(r.id, true);
  };

  const hayFiltro = I && (st.cats.length > 0 || st.est.length > 0 || st.foco || segOk !== segsDe(I)[0]);
  const limpiar = () => { set({cats: [], est: [], foco: null, seg: 'Compañía'}); setQ(''); };

  // el mismo corte en los demás indicadores (para saltar de Facilidad a Satisfacción y al revés)
  const otros = I ? IND.filter((I2) => I2.id !== I.id).map((I2) => {
    const s2 = segsDe(I2).indexOf(segOk) >= 0 ? segOk : segsDe(I2)[0], sel2 = seleccion(modeloDe(I2, s2), sto, true);
    return {I: I2, x: sel2.vacio ? null : enMeses(sumaFilas(sel2.rs, P), ms)};
  }) : [];
  const c = {D, I, M, MC, st: sto, set, ms, per: PER, onMes, orden, setOrden, abiertas, setAbiertas, q, alertasAbiertas, setAlertas,
    otros, irA: ir, verFila, modeloDe, verGuia: () => setTour(true)};
  const fecha = String(D.generado).slice(0, 10).split('-').reverse().join('/');

  return (
    <div className="app">
      {/* Banner de marca completo (logo y personas): el título va entre el logo y las personas */}
      <header className="cab">
        <img className="cab-img" src={banner} width="3840" height="269" alt="Claro" />
        <div className="cab-t">
          <h1>Facilidad y Satisfacción</h1>
          <p>Seguimiento mensual de Facilidad y SAT por categoría y tipo de estudio</p>
        </div>
        <div className="sello"><span>Actualizado</span><b>{fecha}</b><small>{mesC(PER[0])} a {mesC(PER[P - 1])} · {P} meses</small></div>
      </header>

      <Dock TABS={TABS} tab={tab} ir={ir} />

      <div className="barra">
        {I && (
          <>
            <MesPicker per={PER} ms={ms} onMeses={(m) => set({meses: m})} />
            <div className="f-seg" data-tour="segmento">
              <Selector id="seg-on" aria="Segmento" val={segOk} set={(v) => set({seg: v, foco: null})} colores={COL_SEG}
                ops={segsDe(I).map((s) => [s, s === 'Compañía' ? 'Compañía' : <>{s}<small> · {s === 'UMM' ? 'Masivo' : 'Corporativo'}</small></>, NOM_SEG[s]])} />
            </div>
            <Lista nombre="Categoría" ops={opcionesCat(M, ms)} sel={st.cats}
              onSel={(v) => set({cats: v, est: st.est.filter((id) => { const r = M.porId[id]; return r && (!v.length || v.indexOf(r.ci) >= 0); }), foco: null})} />
            <Lista nombre="Tipo de estudio" ops={opcionesEst(M, sto, ms)} sel={st.est} onSel={(v) => set({est: v, foco: null})} buscador
              nota={st.cats.length ? (st.cats.length === 1 ? 'Solo los de la categoría elegida.' : 'Solo los de las categorías elegidas.') : null} />
            <Buscador MC={MC} ms={ms} q={q} setQ={setQ} onElegir={elegir} entrada={entrada} />
            <AnimatePresence>
              {hayFiltro && (
                <motion.button type="button" className="limpiar" initial={{opacity: 0, scale: 0.8}} animate={{opacity: 1, scale: 1}} exit={{opacity: 0, scale: 0.8}} onClick={limpiar}>
                  Limpiar filtros
                </motion.button>
              )}
            </AnimatePresence>
          </>
        )}
        <div className="barra-der">
          <button type="button" className="btn-tema btn-guia" onClick={() => setTour(true)} aria-label="Ver el recorrido guiado" title="Recorrido guiado (tecla ?)">
            <span aria-hidden="true">?</span>
          </button>
          <button type="button" className="btn-tema" onClick={() => setTema(tema === 'dark' ? 'light' : 'dark')} aria-label={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
            <Ico k={tema === 'dark' ? 'sol' : 'luna'} />
          </button>
        </div>
      </div>

      <main className="escena">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} role="tabpanel" id={'p-' + tab} aria-labelledby={'t-' + tab} className="vista"
            initial={{opacity: 0, y: 12}} animate={{opacity: 1, y: 0}} exit={{opacity: 0, y: -8}} transition={{duration: 0.24}}>
            <Escudo key={tab}><VistaIndicador c={c} /></Escudo>
          </motion.div>
        </AnimatePresence>
      </main>

      <Tutorial D={D} abierto={tour} cerrar={() => setTour(false)}
        preparar={() => { setAlertas(false); window.scrollTo(0, 0); }} />
    </div>
  );
}

// ------------------------------------------------------------ menú de vistas: dock a la izquierda que se abre al pasar (abajo en celular)
function Dock({TABS, tab, ir}) {
  return (
    <nav className="dock" aria-label="Vistas" data-tour="vistas">
      <LayoutGroup id="dock">
        <div role="tablist" aria-orientation="vertical">
          {TABS.map((t, i) => {
            const on = tab === t.k;
            return (
              <button type="button" key={t.k} role="tab" id={'t-' + t.k} aria-controls={'p-' + t.k} aria-selected={on} tabIndex={on ? 0 : -1}
                onClick={() => ir(t.k)} title={conSigla(t.I) + ' · tecla ' + (i + 1)}
                onKeyDown={(e) => {
                  const j = ['ArrowDown', 'ArrowRight'].indexOf(e.key) >= 0 ? (i + 1) % TABS.length : ['ArrowUp', 'ArrowLeft'].indexOf(e.key) >= 0 ? (i - 1 + TABS.length) % TABS.length : -1;
                  if (j >= 0) { e.preventDefault(); ir(TABS[j].k); document.getElementById('t-' + TABS[j].k).focus(); }
                }}>
                {on && <motion.span className="dock-on" layoutId="dock-on" transition={{type: 'spring', stiffness: 420, damping: 34}} />}
                <Ico k={t.k} />
                <span className="dock-t">{t.nom}{t.I.sigla && <small>{t.I.sigla}</small>}</span>
                {t.I.nuevo && <span className="badge nuevo" aria-label="Indicador nuevo">+</span>}
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </nav>
  );
}
