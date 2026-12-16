// Formato es-CO (copia propia de este tablero: nada compartido entre tableros)
const nfs = {};
// nunca más de dos decimales; % y pp van siempre con dos (pedido del usuario, 2026-12-16)
export const fN = (x, d = 0) => { d = Math.min(2, d); if (!nfs[d]) nfs[d] = new Intl.NumberFormat('es-CO', {minimumFractionDigits: d, maximumFractionDigits: d}); return nfs[d].format(x).replace('-', '−'); };
export const f0 = (x) => (x == null ? '—' : fN(x, 0));
export const sgn = (x, d) => (x > 0 ? '+' : '') + fN(x, d);
export const p1 = (v, d = 2) => (v == null ? '—' : fN(v, d) + ' %');
export const pp = (v, d = 2) => (v == null ? '—' : sgn(v, d) + ' pp');
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const mesC = (p) => MES[+p.slice(4) - 1] + '-' + p.slice(2, 4);
export const mesL = (p) => MESL[+p.slice(4) - 1] + ' ' + p.slice(0, 4);
export const mesN = (p) => MESL[+p.slice(4) - 1];
export const anio = (p) => +p.slice(0, 4);
export const mesNum = (p) => +p.slice(4);
export const MESES_CORTOS = MES;
// «noviembre 2026» · «sep-26 a nov-26» · «ene-26, mar-26 y jun-26»
export function etqMeses(per, ms) {
  if (!ms || !ms.length) return '';
  if (ms.length === 1) return mesL(per[ms[0]]);
  if (ms[ms.length - 1] - ms[0] === ms.length - 1) return mesC(per[ms[0]]) + ' a ' + mesC(per[ms[ms.length - 1]]);
  const t = ms.map((i) => mesC(per[i]));
  return t.length <= 4 ? t.slice(0, -1).join(', ') + ' y ' + t[t.length - 1] : ms.length + ' meses';
}
// Corta, para chips y ejes: «nov-26» · «sep–nov 26»
export function etqCorta(per, ms) {
  if (!ms || !ms.length) return '';
  if (ms.length === 1) return mesC(per[ms[0]]);
  if (ms[ms.length - 1] - ms[0] === ms.length - 1) return mesC(per[ms[0]]) + ' a ' + mesC(per[ms[ms.length - 1]]);
  return ms.length + ' meses';
}
