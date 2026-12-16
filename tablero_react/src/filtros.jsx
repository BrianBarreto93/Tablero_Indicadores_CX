// filtros.jsx · barra de vidrio: selector de mes (como el de Recurrencia: un año con flechas, Ctrl suma, Mayús rango, atajos),
// cápsulas de lista con buscador y conteos, y el buscador de categorías y estudios.
import {useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {MESES_CORTOS, anio, cap, f0, mesL, mesN, mesNum, p1} from './formato.js';
import {buscar} from './logica.js';
import {Ico, SegChips} from './ui.jsx';

// cierra un desplegable al hacer clic fuera o con Esc
function useFuera(abierto, ref, cerrar) {
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) cerrar(); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(true); } };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);
}
const pop = {initial: {opacity: 0, y: -6, scale: 0.98}, animate: {opacity: 1, y: 0, scale: 1}, exit: {opacity: 0, y: -6, scale: 0.98}, transition: {duration: 0.16}};
// un desplegable nunca se sale por la derecha (cápsulas de la segunda fila, celular): se corre a la izquierda lo que haga falta
function encaja(el) {
  if (!el) return;
  el.style.left = '';
  const r = el.getBoundingClientRect(), d = r.right - (document.documentElement.clientWidth - 8);
  if (d > 0) el.style.left = -Math.max(0, Math.min(d, r.left - 8)) + 'px';
}

// ------------------------------------------------------------ mes, compacto como el del tablero de Recurrencia: rótulo arriba y caja con
// flecha; un año a la vista con flechas ‹ ›, rejilla de 12 meses, atajos (Último, Últimos 3, el año a la vista, Todo).
// Clic = solo ese mes, Ctrl = suma o quita, Mayús = rango
export function etiquetaMeses(per, ms) {
  const a = per[ms[0]], b = per[ms[ms.length - 1]], c = (p) => cap(MESES_CORTOS[mesNum(p) - 1]);
  if (ms.length === 1) return cap(mesL(a));
  if (ms[ms.length - 1] - ms[0] === ms.length - 1) return anio(a) === anio(b) ? c(a) + ' – ' + c(b) + ' ' + anio(a) : c(a) + ' ' + anio(a) + ' – ' + c(b) + ' ' + anio(b);
  if (ms.length <= 3 && anio(a) === anio(b)) return ms.map((i) => c(per[i])).join(', ') + ' ' + anio(a);
  return ms.length + ' meses · ' + (anio(a) === anio(b) ? anio(a) : anio(a) + '–' + anio(b));
}
export function MesPicker({per, ms, onMeses}) {
  const [abierto, setAbierto] = useState(false), [y, setY] = useState(null), ancla = useRef(null), ref = useRef(null), btn = useRef(null);
  const ANIOS = useMemo(() => per.reduce((a, p) => (a.indexOf(anio(p)) < 0 ? a.concat([anio(p)]) : a), []), [per]);
  const idx = useMemo(() => { const m = {}; per.forEach((p, i) => { m[p] = i; }); return m; }, [per]);
  const cerrar = (foco) => { setAbierto(false); if (foco && btn.current) btn.current.focus(); };
  useFuera(abierto, ref, cerrar);
  const todos = per.map((_, i) => i), ult = per.length - 1;
  const elegir = (l) => { const s = l.filter((x, k) => l.indexOf(x) === k).sort((x, z) => x - z); if (s.length) onMeses(s); };
  const abrir = () => { setY(anio(per[ms[ms.length - 1]])); setAbierto(true); };
  const clicMes = (e, i) => {
    const suma = e.ctrlKey || e.metaKey;
    if (e.shiftKey && ancla.current != null) {
      const r = todos.filter((j) => j >= Math.min(ancla.current, i) && j <= Math.max(ancla.current, i));
      elegir(suma ? ms.concat(r) : r);
    } else if (suma) elegir(ms.indexOf(i) >= 0 ? ms.filter((x) => x !== i) : ms.concat([i]));
    else elegir([i]);
    ancla.current = i;
  };
  const k = ANIOS.indexOf(y), fuera = ms.filter((i) => anio(per[i]) !== y).length;
  const atajos = [['Último', [ult]], ['Últimos 3', todos.slice(-3)], [String(y), todos.filter((i) => anio(per[i]) === y)], ['Todo', todos]];
  const def = ms.length === 1 && ms[0] === ult;
  return (
    <div className="f-mes" ref={ref} data-tour="mes">
      <span className="f-mes-et" id="f-mes-et">Mes</span>
      <button type="button" ref={btn} className={'sel-mes' + (def ? '' : ' activo')} aria-haspopup="dialog" aria-expanded={abierto} aria-labelledby="f-mes-et f-mes-v"
        onClick={() => (abierto ? cerrar() : abrir())} title={ms.map((i) => cap(mesL(per[i]))).join(' · ')}>
        <span className="txt" id="f-mes-v">{etiquetaMeses(per, ms)}</span>{ms.length > 1 && <span className="cuenta-m">{ms.length}</span>}
      </button>
      <AnimatePresence>
        {abierto && (
          <motion.div className="pop pop-mes" ref={encaja} role="dialog" aria-label="Elegir meses" {...pop}>
            <div className="pm-cab">
              <button type="button" className="pm-flecha" aria-label="Año anterior" disabled={k <= 0} onClick={() => setY(ANIOS[k - 1])}>‹</button>
              <b>{y}</b>
              <button type="button" className="pm-flecha" aria-label="Año siguiente" disabled={k >= ANIOS.length - 1} onClick={() => setY(ANIOS[k + 1])}>›</button>
            </div>
            <div className="pm-meses" role="group" aria-label={'Meses de ' + y}>
              {MESES_CORTOS.map((nom, m) => {
                const p = y + String(m + 1).padStart(2, '0'), i = idx[p], ok = i != null;
                return (
                  <button type="button" key={nom} className="pm-mes" disabled={!ok} aria-pressed={ok && ms.indexOf(i) >= 0}
                    title={ok ? cap(mesN(p)) + ' ' + y : 'Sin datos'} onClick={(e) => ok && clicMes(e, i)}>{cap(nom)}</button>
                );
              })}
            </div>
            <div className="pm-atajos" role="group" aria-label="Atajos">
              {atajos.map(([t, l]) => <button type="button" key={t} onClick={() => elegir(l)}>{t}</button>)}
              {fuera > 0 && <span className="pm-fuera">+{fuera} de otro año</span>}
            </div>
            <small className="pm-ayuda">Clic: un mes · Ctrl + clic: sumar · Mayús + clic: rango</small>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------ cápsula de lista: casillas, buscador y encuestas de cada opción
// ops = [{v, etq, sub?, segs?, n}] · sel = valores elegidos · nombre en el borde (toma color cuando filtra)
export function Lista({nombre, ops, sel, onSel, buscador, nota, tour}) {
  const [abierto, setAbierto] = useState(false), [q, setQ] = useState(''), ref = useRef(null), btn = useRef(null);
  useFuera(abierto, ref, (foco) => { setAbierto(false); if (foco && btn.current) btn.current.focus(); });
  const n = sel.length, qn = q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const lista = ops.filter((o) => !qn || (o.etq + ' ' + (o.sub || '')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').indexOf(qn) >= 0);
  const una = n === 1 ? ops.find((o) => o.v === sel[0]) : null;
  return (
    <div className={'pill' + (n ? ' filtra' : '')} ref={ref} data-tour={tour} style={{'--et': nombre.length}}>
      <span className="pill-et">{nombre}</span>
      <button type="button" ref={btn} className={n ? 'activo' : ''} aria-haspopup="true" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <span className="txt">{n === 0 ? 'Todas' : una ? una.etq : n + ' elegidas'}</span><Ico k="abrir" />
      </button>
      <AnimatePresence>
        {abierto && (
          <motion.div className="pop" ref={encaja} role="group" aria-label={nombre} {...pop}>
            {nota && <p className="nota">{nota}</p>}
            {buscador && <label className="buscar"><Ico k="buscar" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={'Buscar ' + nombre.toLowerCase()} /></label>}
            <div className="ops">
              {lista.map((o) => (
                <label key={o.v} className={'op' + (o.n ? '' : ' sin')}>
                  <input type="checkbox" checked={sel.indexOf(o.v) >= 0} onChange={(e) => onSel(e.target.checked ? sel.concat([o.v]) : sel.filter((x) => x !== o.v))} />
                  <span className="op-t">{o.etq}{o.sub && <small>{o.sub}</small>}</span>
                  <span className="op-n">{o.segs && <SegChips segs={o.segs} />}<small>{o.n ? f0(o.n) : 'sin enc.'}</small></span>
                </label>
              ))}
              {!lista.length && <p className="nota">Nada coincide con «{q}».</p>}
            </div>
            {n > 0 && <button type="button" className="pop-limpiar" onClick={() => onSel([])}>Quitar {nombre.toLowerCase()}</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------ buscador: sin tildes; Enter o clic aplica el filtro y lleva a la fila
export function Buscador({MC, ms, q, setQ, onElegir, entrada}) {
  const [abierto, setAbierto] = useState(false), [act, setAct] = useState(0), ref = useRef(null);
  useFuera(abierto, ref, () => setAbierto(false));
  const res = useMemo(() => buscar(MC, q, ms, 8), [MC, q, ms]);
  useEffect(() => { setAct(0); }, [q]);
  const elegir = (x) => { onElegir(x.r); setAbierto(false); };
  return (
    <div className="bus" ref={ref} data-tour="buscar">
      <label className="bus-caja">
        <Ico k="buscar" />
        <input ref={entrada} type="search" value={q} placeholder="Buscar categoría o estudio" aria-label="Buscar categoría o estudio" role="combobox"
          aria-expanded={abierto && q.trim().length > 0} aria-controls="bus-res" aria-autocomplete="list" aria-activedescendant={res[act] ? 'bus-' + act : undefined}
          onChange={(e) => { setQ(e.target.value); setAbierto(true); }} onFocus={() => setAbierto(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAct(Math.min(res.length - 1, act + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(Math.max(0, act - 1)); }
            else if (e.key === 'Enter' && res[act]) { e.preventDefault(); elegir(res[act]); }
            else if (e.key === 'Escape') { setQ(''); setAbierto(false); }
          }} />
        {q ? <button type="button" className="bus-x" aria-label="Borrar la búsqueda" onClick={() => { setQ(''); if (entrada && entrada.current) entrada.current.focus(); }}><Ico k="cerrar" /></button>
          : <kbd aria-hidden="true">Ctrl K</kbd>}
      </label>
      <AnimatePresence>
        {abierto && q.trim() && (
          <motion.ul className="pop bus-res" ref={encaja} id="bus-res" role="listbox" {...pop}>
            {res.map((x, k) => (
              <li key={x.r.id} id={'bus-' + k} role="option" aria-selected={k === act} className={k === act ? 'act' : ''}
                onMouseEnter={() => setAct(k)} onMouseDown={(e) => { e.preventDefault(); elegir(x); }}>
                <span className={'br-tipo ' + x.r.tipo}>{x.r.tipo === 'c' ? x.r.num : 'E'}</span>
                <span className="br-t"><b>{x.r.nombre}</b><small>{x.r.tipo === 'c' ? 'Categoría' : x.r.cat.num + ' · ' + x.r.cat.nombre}</small></span>
                <SegChips segs={x.r.segs} />
                <span className="br-v">{x.x ? <><b>{p1(x.x.pct)}</b><small>{f0(x.x.t)} enc.</small></> : <small>sin enc.</small>}</span>
              </li>
            ))}
            {!res.length && <li className="br-nada">Nada coincide con «{q}». Prueba con una palabra: factura, WhatsApp, visita.</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
