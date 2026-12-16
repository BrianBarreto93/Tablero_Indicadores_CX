// ui.jsx · piezas visuales: tooltip único, cifra que cuenta, variación en píldora, sparkline, tendencia (líneas con curva
// suave, área en degradado, cometa, cifra final en píldora y halo), anillo con líquido (del CR UMM), pesas y selector.
// Copia propia de este tablero (base FWA / cobranza; anillo y píldoras del CR). Nada compartido entre tableros.
import {createContext, useContext, useEffect, useId, useRef, useState} from 'react';
import {animate, motion} from 'motion/react';
import {f0, fN, mesC, mesL, p1, pp, sgn} from './formato.js';

// ------------------------------------------------------------ tooltip único (sigue al cursor; con teclado se ancla al elemento)
const TipCtx = createContext(() => ({}));
export function TipProvider({children}) {
  const [t, setT] = useState(null), ref = useRef(null);
  const props = (contenido) => ({
    onMouseMove: (e) => setT({c: contenido, x: e.clientX, y: e.clientY}),
    onMouseLeave: () => setT(null),
    onFocus: (e) => { const b = e.currentTarget.getBoundingClientRect(); setT({c: contenido, x: b.left, y: b.bottom}); },
    onBlur: () => setT(null),
  });
  let st = {opacity: 0};
  if (t && ref.current) {
    const w = ref.current.offsetWidth, h = ref.current.offsetHeight;
    st = {left: Math.min(innerWidth - w - 8, Math.max(8, t.x + 14)), top: t.y + h + 18 > innerHeight ? Math.max(8, t.y - h - 12) : t.y + 14, opacity: 1};
  }
  return (
    <TipCtx.Provider value={props}>
      {children}
      <div className="tip" role="tooltip" ref={ref} style={st}>{t && t.c}</div>
    </TipCtx.Provider>
  );
}
export const useTip = () => useContext(TipCtx);
export function Info({children, etq = 'Cómo se calcula'}) {
  const tip = useTip();
  return <span className="info" tabIndex={0} role="note" aria-label={etq} {...tip(children)}>?</span>;
}

// ------------------------------------------------------------ cifra que cuenta hasta su valor
export function Cuenta({v, d = 0, suf}) {
  const ref = useRef(null), prev = useRef(0);
  useEffect(() => {
    if (v == null || !ref.current) return undefined;
    const c = animate(prev.current, v, {duration: 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: (x) => { if (ref.current) ref.current.textContent = fN(x, d); }});
    prev.current = v;
    return () => c.stop();
  }, [v, d]);
  if (v == null) return <span className="cuenta">—</span>;
  return <span className="cuenta"><span ref={ref}>{fN(v, d)}</span>{suf && <small>{suf}</small>}</span>;
}
function CuentaSvg({v, d = 1, suf = ' %', ...props}) {
  const ref = useRef(null), prev = useRef(v);
  useEffect(() => {
    if (!ref.current) return undefined;
    const c = animate(prev.current, v, {duration: 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: (x) => { if (ref.current) ref.current.textContent = fN(x, d) + suf; }});
    prev.current = v;
    return () => c.stop();
  }, [v, d, suf]);
  return <text ref={ref} {...props}>{fN(v, d) + suf}</text>;
}

// ------------------------------------------------------------ variación en píldora (estilo CR). sube = 'bien' | 'neutro'
// d = diferencia ya calculada; umbral = |d| menor que esto = estable; sig = false → «dentro del margen» (gris)
export function Var({d, unidad = 'pp', dec = 1, sube = 'bien', umbral = 0, sig = true, corto}) {
  if (d == null || !isFinite(d)) return <span className="var nada">—</span>;
  const igual = Math.abs(d) < Math.max(umbral, Math.pow(10, -dec) / 2);
  const c = sube === 'neutro' ? 'neutro' : igual || !sig ? 'estable' : d > 0 ? 'sube' : 'baja';
  const flecha = igual ? '■' : d > 0 ? '▲' : '▼';
  return (
    <span className={'var ' + c}>
      {flecha} {sgn(d, dec)}{corto ? '' : ' ' + unidad}
      <span className="sr"> {c === 'sube' ? 'mejora' : c === 'baja' ? 'empeora' : c === 'estable' ? 'estable' : ''}</span>
    </span>
  );
}

// ------------------------------------------------------------ sparkline (todos los meses; los elegidos con punto; primero rojo, último en tinta)
// Se dibuja al tamaño real que le da el CSS (sin estirar): con preserveAspectRatio="none" + vector-effect el trazo animado con
// pathLength quedaba cortado a la mitad y el punto final salía ovalado (corregido 2026-12-16).
export function Spark({pts, n, sel = [], alto = 40, color = 'var(--rojo)', fin = 'var(--ink)'}) {
  const ref = useRef(null), [tam, setTam] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const medir = () => { const r = el.getBoundingClientRect(); if (r.width > 0) setTam([Math.round(r.width), Math.round(r.height) || alto]); };
    medir();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [alto]);
  if (pts.length < 2 || !tam) return <svg ref={ref} className="spark" aria-hidden="true" />;
  const W = tam[0], H = tam[1], vs = pts.map((p) => p.v), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs), r = mx - mn || 1;
  const X = (i) => (n > 1 ? (i / (n - 1)) * (W - 10) + 5 : W / 2), Y = (v) => H - 6 - ((v - mn) / r) * (H - 13);
  const d = pts.map((p, k) => (k ? 'L' : 'M') + X(p.i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
  const u = pts[pts.length - 1];
  return (
    <svg ref={ref} className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <motion.path d={`${d} L${X(u.i).toFixed(1)} ${H} L${X(pts[0].i).toFixed(1)} ${H} Z`} fill={color} initial={{opacity: 0}} animate={{opacity: 0.1}} transition={{duration: 1}} />
      <motion.path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
        initial={{pathLength: 0}} animate={{pathLength: 1}} transition={{duration: 1.1, ease: 'easeOut'}} />
      {pts.filter((p) => sel.indexOf(p.i) >= 0 && p !== u).map((p) => <circle key={p.i} cx={X(p.i)} cy={Y(p.v)} r="3.2" fill={color} stroke="var(--panel)" strokeWidth="1.5" />)}
      <circle cx={X(u.i)} cy={Y(u.v)} r="3.8" fill={fin} stroke="var(--panel)" strokeWidth="1.5" />
    </svg>
  );
}

export const Leyenda = ({items}) => (
  <div className="leyenda">{items.map(([c, t]) => <span key={t}><i style={{background: c}} />{t}</span>)}</div>
);

// ------------------------------------------------------------ chips de segmento y marcas con explicación
export const COL_SEG = {'Compañía': 'var(--rojo)', UMM: 'var(--s-umm)', UMC: 'var(--s-umc)'};
export const SegChips = ({segs}) => (
  <span className="segchips">{segs.map((s) => <i key={s} className={'sc ' + s} title={s === 'UMM' ? 'Masivo' : 'Corporativo'}>{s}</i>)}</span>
);
export function Marca({tipo, children, tip: contenido}) {
  const tip = useTip();
  return <span className={'marca ' + tipo} tabIndex={0} {...tip(contenido)}>{children}</span>;
}

// ------------------------------------------------------------ selector con píldora deslizante (ops = [[valor, texto, título?]])
// colores = {valor: color}: la píldora toma el color de lo elegido y el texto va en blanco (segmento)
export function Selector({ops, val, set, id, aria, colores}) {
  return (
    <div className={'seg' + (colores ? ' seg-col' : '')} role="group" aria-label={aria}>
      {ops.map(([v, t, title]) => {
        const on = val === v;
        return (
          <button type="button" key={v} aria-pressed={on} onClick={() => set(v)} title={title}>
            {on && <motion.span className="seg-on" layoutId={id} transition={{type: 'spring', stiffness: 420, damping: 34}}
              style={colores && colores[v] ? {background: colores[v], boxShadow: '0 6px 16px -8px ' + colores[v]} : undefined} />}
            <span>{t}</span>
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------ ancho del contenedor (para dibujar a la medida)
function useAncho(ref, inicial) {
  const [W, setW] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(Math.max(200, el.clientWidth || inicial));
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver((es) => setW(Math.max(200, es[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, inicial]);
  return W;
}

// ------------------------------------------------------------ curva suave que no se pasa de los puntos (monótona en x)
function curva(q) {
  const n = q.length, f = (v) => v.toFixed(1);
  if (n < 2) return '';
  if (n === 2) return 'M' + f(q[0][0]) + ',' + f(q[0][1]) + 'L' + f(q[1][0]) + ',' + f(q[1][1]);
  const h = [], s = [], t = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = q[i + 1][0] - q[i][0]; s[i] = (q[i + 1][1] - q[i][1]) / h[i]; }
  for (let i = 1; i < n - 1; i++) {
    const p = (s[i - 1] * h[i] + s[i] * h[i - 1]) / (h[i - 1] + h[i]);
    t[i] = (Math.sign(s[i - 1]) + Math.sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(p)) || 0;
  }
  t[0] = (3 * s[0] - t[1]) / 2;
  t[n - 1] = (3 * s[n - 2] - t[n - 2]) / 2;
  let d = 'M' + f(q[0][0]) + ',' + f(q[0][1]);
  for (let i = 0; i < n - 1; i++) {
    const dx = h[i] / 3;
    d += 'C' + f(q[i][0] + dx) + ',' + f(q[i][1] + dx * t[i]) + ' ' + f(q[i + 1][0] - dx) + ',' + f(q[i + 1][1] - dx * t[i + 1]) + ' ' + f(q[i + 1][0]) + ',' + f(q[i + 1][1]);
  }
  return d;
}
const tramos = (pts) => {                                     // meses seguidos con dato (un hueco corta la línea)
  const out = [];
  pts.forEach((p, k) => { if (!k || p.i !== pts[k - 1].i + 1) out.push([]); out[out.length - 1].push(p); });
  return out;
};

// ------------------------------------------------------------ tendencia mensual del %: líneas + franja de encuestas (otro gráfico, mismo eje x)
// series = [{k, nombre, color, pts: [{i, v, t, p}]}] · vol = encuestas por mes de la primera serie · clic en un mes = solo ese; Ctrl/Mayús = lo suma
export function Tendencia({series, vol, per, sel, onMes, nmin = 30, alto = 220, corto, version}) {
  const tip = useTip(), ref = useRef(null), W = useAncho(ref, 640), [fuera, setFuera] = useState([]), uid = 'tg' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const vis = series.filter((s) => fuera.indexOf(s.k) < 0 && s.pts.length);
  const vs = [];
  vis.forEach((s) => s.pts.forEach((p) => vs.push(p.v)));
  if (!vs.length) return <div className="tend" ref={ref}><p className="vacio">Sin encuestas para este corte en ningún mes.</p></div>;
  let lo = Math.max(0, Math.floor((Math.min.apply(null, vs) - 3) / 5) * 5), hi = Math.ceil((Math.max.apply(null, vs) + 3) / 5) * 5;
  hi = Math.max(Math.min(hi, Math.max(100, Math.ceil(Math.max.apply(null, vs)))), lo + 10);
  const paso = hi - lo > 40 ? 10 : 5, ticks = [];
  for (let t = Math.ceil(lo / paso) * paso; t <= hi; t += paso) ticks.push(t);
  const n = per.length, ang = W < 520, pl = 44, ix = 18, pr = ang ? 64 : 98, pt = 18, hV = vol ? 40 : 0;
  const yV0 = pt + alto + 16, yV1 = yV0 + hV, H = (vol ? yV1 : pt + alto) + 26, ancho = W - pl - ix - pr;
  const X = (i) => pl + ix + (n > 1 ? (i * ancho) / (n - 1) : ancho / 2), Y = (v) => pt + ((hi - v) / (hi - lo)) * alto;
  const col = n > 1 ? ancho / (n - 1) : ancho, mxV = vol ? Math.max.apply(null, vol.concat([1])) : 1;
  // meses de 3 letras si «ene-26» no cabe (enero lleva el año); con muchos meses, uno sí y otro no (el último siempre)
  const tres = corto || col < 52, salto = col < 24 ? 2 : 1;
  const etqMes = (p, i) => ((n - 1 - i) % salto ? '' : !tres ? mesC(p) : p.slice(4) === '01' && i > 0 ? 'ene ' + p.slice(2, 4) : mesC(p).slice(0, 3));
  const fin = vis.map((s) => { const u = s.pts[s.pts.length - 1]; return {s, u, y: Y(u.v)}; }).sort((a, b) => a.y - b.y);
  fin.forEach((e, j) => { if (j && e.y - fin[j - 1].y < 24) e.y = fin[j - 1].y + 24; });
  const etqSel = sel.length <= 6;
  // etiqueta de datos en cada punto de la línea principal (uno sí y otro no si las columnas son angostas; el último lleva la píldora)
  const saltoE = col < 18 ? 3 : col < 34 ? 2 : 1, conEtq = (s, j, p, u) => !u && (j === 0 ? (n - 1 - p.i) % saltoE === 0 : sel.indexOf(p.i) >= 0 && etqSel);
  const tipMes = (i) => (
    <>
      <div className="t">{mesL(per[i])}</div>
      {series.map((s) => {
        const q = s.pts.find((x) => x.i === i), a = s.pts.find((x) => x.i === i - 1);
        return q ? <div key={s.k}><i className="tip-c" style={{background: s.color}} />{s.nombre}: <b>{p1(q.v)}</b> · {f0(q.p)} de {f0(q.t)}{a ? <> · {pp(q.v - a.v)}</> : null}{q.t < nmin ? ' · base baja' : ''}</div>
          : <div key={s.k}><i className="tip-c" style={{background: s.color}} />{s.nombre}: sin encuestas</div>;
      })}
      <span className="nota">Clic: ver solo este mes · Ctrl o Mayús + clic: sumarlo</span>
    </>
  );
  return (
    <div className="tend" ref={ref}>
      {series.length > 1 && (
        <div className="leyenda tend-ley" role="group" aria-label="Series">
          {series.map((s) => {
            const on = fuera.indexOf(s.k) < 0;
            return (
              <button type="button" key={s.k} aria-pressed={on} disabled={!s.pts.length} onClick={() => setFuera(on ? fuera.concat([s.k]) : fuera.filter((x) => x !== s.k))}>
                <i style={{background: s.color}} />{s.nombre}
              </button>
            );
          })}
        </div>
      )}
      <svg width={W} height={H} role="img" aria-label={'Evolución mensual: ' + vis.map((s) => s.nombre + ' ' + s.pts.map((p) => mesC(per[p.i]) + ' ' + p1(p.v)).join(', ')).join('; ')}>
        <defs>
          {vis.map((s) => (
            <linearGradient key={s.k} id={uid + s.k.replace(/[^a-zA-Z0-9]/g, '')} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.22" /><stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {per.map((p, i) => {
          const on = sel.indexOf(i) >= 0;
          return (
            <g key={p} className={'tm' + (on ? ' on' : '')} onClick={(e) => onMes(i, e.ctrlKey || e.metaKey || e.shiftKey)} {...tip(tipMes(i))}>
              <rect x={X(i) - col / 2} y={pt - 12} width={col} height={(vol ? yV1 : pt + alto) - pt + 16} rx="10" />
              <text x={X(i)} y={H - 7} textAnchor="middle">{etqMes(p, i)}</text>
            </g>
          );
        })}
        <g className="tm-ejes">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pl - 6} x2={W - pr + 8} y1={Y(t)} y2={Y(t)} />
              <text x={pl - 10} y={Y(t) + 4} textAnchor="end">{t} %</text>
            </g>
          ))}
        </g>
        {vol && (
          <g className="tm-vol">
            <text x={pl - 10} y={yV0 + 10} textAnchor="end">Enc.</text>
            <line x1={pl - 6} x2={W - pr + 8} y1={yV1} y2={yV1} />
            {vol.map((v, i) => v > 0 && (
              <motion.rect key={per[i]} className={sel.indexOf(i) >= 0 ? 'on' : ''} x={X(i) - Math.min(14, col * 0.28)} width={Math.min(28, col * 0.56)} rx="3"
                initial={{y: yV1, height: 0}} animate={{y: yV1 - (v / mxV) * hV, height: (v / mxV) * hV}} transition={{duration: 0.7, delay: i * 0.03, ease: [0.2, 0.8, 0.2, 1]}} />
            ))}
          </g>
        )}
        {vis.map((s, j) => {
          const principal = j === 0, ts = tramos(s.pts);
          return (
            <g key={s.k + version} className="tm-s">
              {principal && ts.map((tr, q) => tr.length > 1 && (
                <motion.path key={'a' + q} d={curva(tr.map((p) => [X(p.i), Y(p.v)])) + 'L' + X(tr[tr.length - 1].i).toFixed(1) + ',' + (pt + alto) + 'L' + X(tr[0].i).toFixed(1) + ',' + (pt + alto) + 'Z'}
                  fill={`url(#${uid + s.k.replace(/[^a-zA-Z0-9]/g, '')})`} initial={{opacity: 0}} animate={{opacity: 1}} transition={{duration: 0.9, delay: 0.3}} />
              ))}
              {ts.map((tr, q) => tr.length > 1 && (
                <motion.path key={'l' + q} d={curva(tr.map((p) => [X(p.i), Y(p.v)]))} fill="none" stroke={s.color} strokeWidth={principal ? 2.8 : 2.2} strokeLinecap="round"
                  initial={{pathLength: 0}} animate={{pathLength: 1}} transition={{duration: 1, delay: j * 0.12, ease: 'easeOut'}} />
              ))}
              {principal && ts.map((tr, q) => tr.length > 1 && (
                <motion.path key={'c' + q} className="cometa" d={curva(tr.map((p) => [X(p.i), Y(p.v)]))} fill="none" stroke={s.color} strokeWidth="5" strokeLinecap="round"
                  initial={{pathLength: 0.04, pathOffset: 0, opacity: 0.9}} animate={{pathOffset: 0.96, opacity: [0.9, 0.9, 0]}} transition={{duration: 1.3, ease: 'easeInOut', delay: 0.15}} />
              ))}
              {s.pts.map((p, k) => {
                const on = sel.indexOf(p.i) >= 0, u = k === s.pts.length - 1;
                return (
                  <g key={p.i}>
                    {u && principal && <circle className="tm-halo" cx={X(p.i)} cy={Y(p.v)} r="9" fill={s.color} />}
                    <motion.circle cx={X(p.i)} cy={Y(p.v)} r={on || u ? 5 : 3.6} fill={p.t < nmin ? 'var(--panel)' : s.color} stroke={s.color} strokeWidth="2"
                      initial={{opacity: 0, scale: 0}} animate={{opacity: 1, scale: 1}} transition={{delay: 0.35 + j * 0.12 + k * 0.02}} />
                    {conEtq(s, j, p, u) && (
                      <motion.text className={'tm-v' + (on ? ' on' : '')} x={X(p.i)} y={Y(p.v) - 11} textAnchor="middle" style={on || !principal ? {fill: s.color} : undefined}
                        initial={{opacity: 0}} animate={{opacity: 1}} transition={{delay: 0.6 + k * 0.03}}>{fN(p.v, 1)}</motion.text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
        {fin.map(({s, u, y}) => {
          const w = ang ? 52 : 60;
          return (
            <g key={s.k} className="tm-fin">
              <rect x={X(u.i) + 12} y={y - 11} width={w} height="22" rx="11" fill={s.color} />
              <CuentaSvg v={u.v} x={X(u.i) + 12 + w / 2} y={y + 4} textAnchor="middle" style={s.txt ? {fill: s.txt} : undefined} />
            </g>
          );
        })}
      </svg>
      <p className="pista">Punto hueco = menos de {nmin} encuestas{series.length > 1 ? ' · clic en la leyenda para ocultar una serie' : ''}</p>
    </div>
  );
}

// ------------------------------------------------------------ anillo con líquido (del CR UMM): cada parte es un tubo de su color tenue
// lleno de líquido con oleaje; la superficie queda al 76 % del radio sobre el centro (arriba del aro queda aire). Partes: positivos
// (rojo) y el resto (gris), con 2 px de superficie entre ellas. Al cambiar la selección (version) el líquido se agita.
export function Dona({x, color = 'var(--rojo)', resto = 'var(--resto)', etq, version}) {
  const ref = useRef(null), W = useAncho(ref, 260), uid = 'lq' + useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!x) return <div className="dona" ref={ref}><p className="vacio">Sin encuestas para este corte.</p></div>;
  const R = Math.round(Math.max(62, Math.min(W / 2 - 10, 104))), r0 = R * 0.64, c = R + 6, rm = (R + r0) / 2, sw = R - r0, C = 2 * Math.PI * rm;
  const f = Math.max(0, Math.min(1, x.p / x.t));
  const partes = [{k: 'p', f, a: 0, col: color}, {k: 'r', f: 1 - f, a: f, col: resto}].filter((s) => s.f > 0.0005);
  // la ola no pasa del cuadro del anillo (2c × 2c, más un periodo a la derecha para el vaivén): antes medía 6c × 3c y en algunos
  // Chromium su borde inferior se pintaba fuera de la máscara como una línea roja que cruzaba las tarjetas (2026-12-16)
  const hueco = partes.length > 1 ? 2 : 0, P = c, A = Math.max(2, R * 0.05), x0 = -4;
  let ola = 'M' + x0 + ' ' + (c - R * 0.76).toFixed(1);
  for (let xx = x0; xx < 2 * c + P + 4; xx += P) ola += 'q' + (P / 4).toFixed(1) + ' ' + (-A).toFixed(1) + ' ' + (P / 2).toFixed(1) + ' 0t' + (P / 2).toFixed(1) + ' 0';
  ola += 'V' + (2 * c) + 'H' + x0 + 'Z';
  const trazo = {cx: c, cy: c, r: rm, fill: 'none', strokeWidth: sw, transform: `rotate(-90 ${c} ${c})`};
  const tr = {duration: 1.1, ease: [0.2, 0.8, 0.2, 1]}, cero = {strokeDasharray: '0 ' + C.toFixed(1), strokeDashoffset: 0};
  const arco = (s) => ({strokeDasharray: Math.max(0, s.f * C - hueco).toFixed(1) + ' ' + C.toFixed(1), strokeDashoffset: -(s.a * C + hueco / 2)});
  // órbita: aro tenue por fuera del anillo y un cometa que gira sin parar (cola transparente → cabeza en tinta)
  const ro = R + 3.5, pto = (g) => [c + ro * Math.cos((g * Math.PI) / 180), c + ro * Math.sin((g * Math.PI) / 180)];
  const cola = pto(-75), cabeza = pto(35);
  const cometa = 'M' + cola[0].toFixed(1) + ' ' + cola[1].toFixed(1) + 'A' + ro + ' ' + ro + ' 0 0 1 ' + cabeza[0].toFixed(1) + ' ' + cabeza[1].toFixed(1);
  return (
    <div className="dona" ref={ref}>
      <div className="dn-aro" style={{width: 2 * c, height: 2 * c}}>
        <svg width={2 * c} height={2 * c} viewBox={`0 0 ${2 * c} ${2 * c}`} aria-hidden="true">
          <circle className="dn-tubo" {...trazo} />
          {partes.map((s) => <motion.circle key={'t' + s.k} {...trazo} stroke={s.col} strokeOpacity={0.22} initial={cero} animate={arco(s)} transition={tr} />)}
          <defs>
            <clipPath id={uid + 'cl'}><circle cx={c} cy={c} r={R + 1} /></clipPath>
            <linearGradient id={uid + 'og'} gradientUnits="userSpaceOnUse" x1={cola[0]} y1={cola[1]} x2={cabeza[0]} y2={cabeza[1]}>
              <stop offset="0" stopColor="var(--ink)" stopOpacity="0" /><stop offset="1" stopColor="var(--ink)" stopOpacity="0.8" />
            </linearGradient>
            {partes.map((s) => (
              <mask key={s.k} id={uid + s.k} maskUnits="userSpaceOnUse" x="0" y="0" width={2 * c} height={2 * c}>
                <motion.circle {...trazo} stroke="#fff" initial={cero} animate={arco(s)} transition={tr} />
              </mask>
            ))}
          </defs>
          {partes.map((s) => (
            <g key={'l' + s.k} clipPath={`url(#${uid}cl)`} mask={`url(#${uid + s.k})`}>
              <g key={version} className="liquido agita"><path className="ola" d={ola} fill={s.col} style={{'--p': -P + 'px'}} /></g>
            </g>
          ))}
          <circle className="orb-aro" cx={c} cy={c} r={ro} fill="none" />
          <g className="orbita"><path d={cometa} fill="none" stroke={`url(#${uid}og)`} strokeWidth="3" strokeLinecap="round" /></g>
        </svg>
        <div className="dn-c"><Cuenta v={x.pct} d={1} suf="%" /><span>{etq}</span></div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ pesas (dumbbell): dos puntos por fila sobre la misma escala
// items = [{k, nombre, a, b, ta, tb, x, tip}] · esc = [mín, máx]
export function Pesas({items, esc, colA, colB, sel, onClick, vacio = 'Sin datos con estos filtros'}) {
  const tip = useTip(), lo = esc[0], hi = esc[1], X = (v) => ((v - lo) / (hi - lo || 1)) * 100;
  if (!items.length) return <p className="vacio">{vacio}</p>;
  return (
    <ol className={'pesas' + (sel != null ? ' con-sel' : '')}>
      {items.map((it, j) => {
        const on = sel === it.k, a = it.a, b = it.b, hayA = a != null, hayB = b != null;
        return (
          <motion.li key={it.k} className={on ? 'on' : ''} initial={{opacity: 0, y: 8}} animate={{opacity: 1, y: 0}} transition={{delay: j * 0.04}}>
            <button type="button" className="pz" aria-pressed={on} onClick={() => onClick && onClick(it.k)} {...(it.tip ? tip(it.tip) : {})}>
              <span className="pz-n">{it.num}</span>
              <span className="pz-et">{it.nombre}</span>
              <span className="pz-eje">
                {hayA && hayB && <motion.span className="pz-linea" initial={{left: X(lo) + '%', width: 0}} animate={{left: X(Math.min(a, b)) + '%', width: (X(Math.max(a, b)) - X(Math.min(a, b))) + '%'}} transition={{duration: 0.8, delay: 0.1 + j * 0.04}} />}
                {hayB && <motion.span className="pz-p b" style={{background: colB}} initial={{left: X(lo) + '%'}} animate={{left: X(b) + '%'}} transition={{duration: 0.8, delay: 0.1 + j * 0.04}}><em>{it.tb}</em></motion.span>}
                {hayA && <motion.span className="pz-p a" style={{background: colA}} initial={{left: X(lo) + '%'}} animate={{left: X(a) + '%'}} transition={{duration: 0.8, delay: 0.1 + j * 0.04}}><em>{it.ta}</em></motion.span>}
              </span>
              <span className="pz-x">{it.x}</span>
            </button>
          </motion.li>
        );
      })}
    </ol>
  );
}

// ------------------------------------------------------------ iconos de línea
const ICO = {
  facilidad: 'M6 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17.5h5.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H16',
  satisfaccion: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17M8.5 14c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.5v.5M15 9.5v.5',
  indicador: 'M5 19V11M10 19V6M15 19v-5M20 19V9M3.5 19.5h17',
  calidad: 'M12 3l8 3v6c0 4.4-3.4 8-8 9-4.6-1-8-4.6-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  guia: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17M9.8 9.5a2.3 2.3 0 1 1 3 2.2c-.5.2-.8.6-.8 1.1v.7M12 16.3v.2',
  sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  luna: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  ir: 'M5 12h14M13 6l6 6-6 6',
  bajar: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  cerrar: 'M6 6l12 12M18 6L6 18',
  buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14M20 20l-4-4',
  alerta: 'M12 4.5l8.5 14.5h-17zM12 10v4M12 16.6v.2',
  mes: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4',
  abrir: 'M8 10l4 4 4-4',
  copiar: 'M9 9h10v10H9zM5 15V5h10',
};
export const Ico = ({k}) => (
  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={ICO[k] || ICO.indicador} /></svg>
);
