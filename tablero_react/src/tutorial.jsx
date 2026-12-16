// tutorial.jsx · recorrido guiado que se abre cada vez que se entra: bienvenida, un paso por pieza (con foco sobre la pieza
// real del tablero) y cierre. Siguiente / Anterior / Saltar, ← → Esc, casilla «No mostrar al entrar» (se guarda en este
// equipo) y el botón ? de la barra (o la tecla ?) para volver a verlo. En celular la tarjeta va arriba o abajo, lejos del foco.
// La pieza enfocada y la tarjeta llevan una línea que les da la vuelta cambiando de rojo a negro (centra la atención, 2026-12-16).
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';

export const CLAVE_GUIA = 'facilidad-sat-guia';
export function mostrarAlEntrar() {
  try { return localStorage.getItem(CLAVE_GUIA) !== 'no'; } catch (e) { return true; }
}

const pasos = (D) => {
  const noms = D.indicadores.map((I) => (I.sigla ? I.nombre + ' (' + I.sigla + ')' : I.nombre)), nV = D.indicadores.length;
  const lista = noms.length > 1 ? noms.slice(0, -1).join(', ') + ' y ' + noms[noms.length - 1] : noms[0];
  return [
    {k: 'vistas', t: 'Una vista por indicador',
      x: <>{lista} tienen su propia vista. Pasa el cursor por el menú para ver los nombres; las teclas <kbd>1</kbd> a <kbd>{nV}</kbd> también cambian de vista.</>},
    {k: 'mes', t: 'Elige los meses',
      x: <>Clic en un mes para verlo solo. <b>Ctrl + clic</b> suma meses y <b>Mayús + clic</b> elige un rango. Con varios meses se suman las encuestas y la variación compara contra el periodo anterior del mismo largo.</>},
    {k: 'segmento', t: 'Compañía, Masivo o Corporativo',
      x: <><b>Compañía</b> suma UMM (Masivo) y UMC (Corporativo). Elige un segmento para ver solo sus estudios; la elección se mantiene al pasar de un indicador a otro.</>},
    {k: 'buscar', t: 'Encuentra cualquier indicador',
      x: <>Escribe una palabra, como <i>whatsapp</i>, <i>factura</i> o <i>visita</i>, y elige una sugerencia: todo el tablero se filtra a ese estudio y la tabla abre su fila. Con las cápsulas <b>Categoría</b> y <b>Tipo de estudio</b> marcas varios a la vez. Atajo: <kbd>Ctrl</kbd> <kbd>K</kbd>.</>},
    {k: 'kpis', t: 'Las cifras del corte',
      x: <>Encuestas (volumetría) y respuestas positivas, cada una con su variación: <span className="var sube">▲ sube</span> <span className="var baja">▼ baja</span> <span className="var estable">■ estable</span>. La tarjeta <b>Alertas</b> late cuando algo cae más allá del margen de error; ábrela para ver qué estudio se movió y saltar a su fila.</>},
    {k: 'graficos', t: 'Tendencia y anillo',
      x: <>La línea muestra el % de cada mes y las barras de abajo, las encuestas; clic en un mes para elegirlo. El anillo da el % de lo que tengas elegido: los filtros o la fila que marques en la tabla.</>},
    {k: 'tabla', t: 'El detalle, en orden',
      x: <>Arriba el total y luego las categorías 01 a 07. El círculo <b className="mm-demo">+</b> abre sus tipos de estudio y <b>Expandir todo</b> las abre todas. Pasa el cursor por un % para ver sus encuestas y respuestas positivas. Clic en una fila para verla en la tendencia y el anillo; clic en un encabezado para ordenar.</>},
  ];
};

// ------------------------------------------------------------ línea que recorre el borde de su caja (la mide: sigue al hueco mientras se
// mueve). Un tramo de ~30 % del perímetro da la vuelta sin parar y pasa de rojo a negro (CSS); debajo, el aro fino en el color contrario.
// Halo blanco para que el negro se vea también en el tema oscuro. Con «reducir movimiento» queda el aro rojo quieto.
function Recorre({radio}) {
  const ref = useRef(null), [tam, setTam] = useState(null), quieto = useReducedMotion();
  useLayoutEffect(() => {
    const caja = ref.current && ref.current.parentNode;
    if (!caja) return undefined;
    // por dentro del borde (clientWidth): con offsetWidth la línea quedaba 2 px más grande y abría barras de desplazamiento
    const medir = () => { const w = caja.clientWidth, h = caja.clientHeight; setTam((t) => (t && t[0] === w && t[1] === h ? t : [w, h])); };
    medir();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(medir);
    ro.observe(caja);
    return () => ro.disconnect();
  }, []);
  if (!tam || tam[0] < 8 || tam[1] < 8) return <svg ref={ref} className="recorre" aria-hidden="true" />;
  const g = 1.5, w = tam[0] - 2 * g, h = tam[1] - 2 * g, r = Math.max(0, Math.min(radio - g, w / 2, h / 2));
  const L = 2 * (w + h) - 8 * r + 2 * Math.PI * r, tramo = L * 0.3;
  const caja = {x: g, y: g, width: w, height: h, rx: r, ry: r};
  return (
    <svg ref={ref} className="recorre" width={tam[0]} height={tam[1]} aria-hidden="true">
      <rect className="rc-aro" {...caja} />
      {!quieto && (
        <motion.rect className="rc-linea" {...caja} strokeDasharray={tramo.toFixed(1) + ' ' + (L - tramo).toFixed(1)}
          initial={{strokeDashoffset: 0}} animate={{strokeDashoffset: -L}} transition={{duration: 3.2, ease: 'linear', repeat: Infinity}} />
      )}
    </svg>
  );
}

const entre = (v, a, b) => Math.max(a, Math.min(b, v));
const resorte = {type: 'spring', stiffness: 260, damping: 30};

export function Tutorial({D, abierto, cerrar, preparar}) {
  const P = pasos(D), N = P.length;
  const [i, setI] = useState(0);                      // 0 = bienvenida · 1..N = pasos · N + 1 = cierre
  const [r, setR] = useState(null);                   // caja de la pieza enfocada (null = tarjeta al centro)
  const [no, setNo] = useState(() => !mostrarAlEntrar());
  const [alto, setAlto] = useState(260);
  const [vp, setVp] = useState({w: innerWidth, h: innerHeight});
  const carta = useRef(null), boton = useRef(null);
  const paso = i >= 1 && i <= N ? P[i - 1] : null;

  useEffect(() => { if (abierto) { setI(0); setR(null); if (preparar) preparar(); } }, [abierto]);

  // Trae la pieza a la vista (debajo de la barra pegajosa) y sigue el desplazamiento y el tamaño de la ventana
  useLayoutEffect(() => {
    if (!abierto || !paso) { setR(null); return undefined; }
    let vivo = true, intentos = 0, el = null, raf = 0;
    const medir = () => {
      if (!vivo || !el) return;
      const b = el.getBoundingClientRect();
      setR({x: b.left, y: b.top, w: b.width, h: b.height});
      setVp({w: innerWidth, h: innerHeight});
    };
    const pedir = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(medir); };
    const buscar = () => {
      if (!vivo) return;
      el = document.querySelector('[data-tour="' + paso.k + '"]');
      if (!el || !el.getBoundingClientRect().width) {
        el = null;
        if (intentos++ < 45) raf = requestAnimationFrame(buscar); else setR(null);
        return;
      }
      const barra = el.closest('.barra'), pegada = barra && getComputedStyle(barra).position === 'sticky';
      if (!el.closest('.dock') && !pegada) {
        const b = el.getBoundingClientRect(), bp = document.querySelector('.barra');
        const tope = bp && getComputedStyle(bp).position === 'sticky' ? bp.getBoundingClientRect().bottom : 0;
        if (b.top < tope + 8 || b.top > innerHeight * 0.45) window.scrollTo(0, Math.max(0, window.pageYOffset + b.top - tope - 16));
      }
      pedir();
    };
    buscar();
    addEventListener('scroll', pedir, true);
    addEventListener('resize', pedir);
    return () => { vivo = false; cancelAnimationFrame(raf); removeEventListener('scroll', pedir, true); removeEventListener('resize', pedir); };
  }, [abierto, i]);

  // la altura real de la tarjeta (cambia con cada texto) para ubicarla sin tapar la pieza
  useLayoutEffect(() => {
    if (carta.current) { const h = carta.current.offsetHeight; if (Math.abs(h - alto) > 2) setAlto(h); }
  });
  useEffect(() => { if (abierto && boton.current) boton.current.focus({preventScroll: true}); }, [abierto, i]);

  const sig = () => (i > N ? cerrar() : setI(i + 1));
  const ant = () => setI(Math.max(0, i - 1));
  useEffect(() => {
    if (!abierto) return undefined;
    const f = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); sig(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ant(); }
    };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  });
  const guardar = (v) => { setNo(v); try { localStorage.setItem(CLAVE_GUIA, v ? 'no' : 'si'); } catch (e) { /* sin almacenamiento */ } };

  // dónde va el hueco y dónde la tarjeta
  const W = vp.w, H = vp.h, movil = W < 760, cw = Math.min(movil ? W - 24 : 400, W - 24), pad = 8;
  let hueco = null, pos;
  if (r && paso) {                                    // r puede venir del paso anterior un instante: sin paso no hay hueco
    const hx = Math.max(4, r.x - pad), hy = Math.max(4, r.y - pad);
    const hw = Math.min(W - 4, r.x + r.w + pad) - hx, hb = Math.min(H - 4, r.y + Math.min(r.h, 330) + pad);
    hueco = {left: hx, top: hy, width: hw, height: Math.max(24, hb - hy)};
    const der = W - (hx + hw), izq = hx;
    if (movil) pos = {left: 12, top: (hy + hb) / 2 > H / 2 ? 12 : Math.max(12, H - alto - 12)};
    else if (paso.k === 'vistas' && der >= cw + 28) pos = {left: hx + hw + 18, top: entre(hy + hueco.height / 2 - alto / 2, 12, H - alto - 12)};
    else if (H - hb >= alto + 28) pos = {left: entre(hx, 12, W - cw - 12), top: hb + 16};
    else if (hy >= alto + 28) pos = {left: entre(hx, 12, W - cw - 12), top: hy - alto - 16};
    else if (der >= cw + 28) pos = {left: hx + hw + 18, top: entre(hy, 12, H - alto - 12)};
    else if (izq >= cw + 28) pos = {left: hx - cw - 18, top: entre(hy, 12, H - alto - 12)};
    else pos = {left: (W - cw) / 2, top: Math.max(12, H - alto - 16)};
  } else pos = {left: (W - cw) / 2, top: Math.max(12, (H - alto) / 2)};

  const cuerpo = i === 0 ? (
    <>
      <span className="tour-et">Recorrido guiado · menos de un minuto</span>
      <h3 id="tour-t">Así se usa este tablero</h3>
      <p id="tour-x">{N} pasos cortos para elegir meses y segmento, encontrar cualquier indicador y leer sus cifras. Puedes saltarlo cuando quieras.</p>
      <ol className="tour-mapa">{P.map((p, k) => <li key={p.k}><b>{k + 1}</b><span>{p.t}</span></li>)}</ol>
    </>
  ) : paso ? (
    <>
      <span className="tour-et">Paso {i} de {N}</span>
      <h3 id="tour-t">{paso.t}</h3>
      <p id="tour-x">{paso.x}</p>
    </>
  ) : (
    <>
      <span className="tour-et">Listo</span>
      <h3 id="tour-t">Ya puedes explorar</h3>
      <p id="tour-x">Para repetir el recorrido usa el botón <b className="q-demo">?</b> de la barra o la tecla <kbd>?</kbd>. Cada <b className="q-demo">?</b> junto a una cifra explica cómo se calcula.</p>
    </>
  );

  return createPortal(
    <AnimatePresence>
      {abierto && (
        <motion.div className="tour" key="tour" initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} transition={{duration: 0.2}}>
          <div className="tour-capa" />
          {hueco ? <motion.div className="tour-hueco" initial={false} animate={hueco} transition={resorte}><Recorre radio={18} /></motion.div> : <div className="tour-velo" />}
          <motion.div ref={carta} className={'tour-carta' + (hueco ? '' : ' centro')} role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-x"
            style={{width: cw}} initial={false} animate={pos} transition={resorte}>
            <Recorre radio={23} />
            <button type="button" className="tour-x" onClick={cerrar}>Saltar</button>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={i} initial={{opacity: 0, x: 14}} animate={{opacity: 1, x: 0}} exit={{opacity: 0, x: -14}} transition={{duration: 0.16}}>{cuerpo}</motion.div>
            </AnimatePresence>
            <div className="tour-pie">
              {i >= 1 && i <= N ? (
                <span className="tour-pts" role="group" aria-label="Pasos">
                  {P.map((p, k) => <button type="button" key={p.k} className={k + 1 === i ? 'on' : ''} aria-label={'Paso ' + (k + 1) + ': ' + p.t} aria-current={k + 1 === i ? 'step' : undefined} onClick={() => setI(k + 1)} />)}
                </span>
              ) : <span className="tour-pts" />}
              {i > 0 && <button type="button" className="tour-btn sec" onClick={ant}>Anterior</button>}
              <button type="button" ref={boton} className="tour-btn prim" onClick={sig}>
                {i === 0 ? 'Empezar el recorrido' : i <= N ? 'Siguiente' : 'Empezar a usar el tablero'}
              </button>
            </div>
            <label className="tour-no"><input type="checkbox" checked={no} onChange={(e) => guardar(e.target.checked)} />No mostrar al entrar</label>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
