"""Contrato de calidad del tablero.

- ErrorCalidad: problema que impide construir (hoja que no está, encabezado o total que no se encuentra, mes duplicado,
  archivo bloqueado). No se escribe nada y no se publica; el mensaje dice la hoja y la celda.
- Registro: hallazgos que no impiden construir. Se agrupan (una línea por fila y tipo, con todos sus meses) y salen en la
  vista «Calidad de datos» con su celda. Niveles: «aviso» (cambia o puede cambiar una cifra) e «info» (para revisar).
Los chequeos de abajo corren sobre el libro ya leído (etl.leer_excel).
"""
from dataclasses import dataclass, field
from typing import Callable

from etl import config
from etl.util import mes_c, n0, pct, rango_meses

ORDEN = {"error": 0, "aviso": 1, "info": 2}


class ErrorCalidad(Exception):
    """El Excel no se puede leer como se espera: no se construye ni se publica."""


@dataclass
class Hallazgo:
    nivel: str
    fmt: Callable                     # (meses, datos) → (título, detalle)
    ind: str = None
    seg: str = None
    celda: str = None
    meses: list = field(default_factory=list)
    datos: dict = field(default_factory=dict)


class Registro:
    """Junta los hallazgos. Los que llevan la misma clave se vuelven uno solo con todos sus meses."""

    def __init__(self):
        self._h, self._idx = [], {}

    def add(self, nivel, clave, fmt, *, ind=None, seg=None, celda=None, mes=None, dato=None):
        k = (nivel, ind, seg, clave)
        h = self._idx.get(k)
        if h is None:
            if isinstance(fmt, tuple):            # texto fijo
                fijo = fmt
                fmt = lambda ms, ds: fijo         # noqa: E731
            h = self._idx[k] = Hallazgo(nivel, fmt, ind, seg, celda)
            self._h.append(h)
        if mes is not None and mes not in h.datos:
            h.meses.append(mes)
            h.datos[mes] = dato
        return h

    def avisos(self, periodos=None) -> list:
        """Lista para el tablero. Con periodos, lo que solo toca meses fuera del tablero se descarta."""
        out = []
        for h in self._h:
            ms = sorted(m for m in h.meses if periodos is None or m in periodos)
            if h.meses and not ms:
                continue
            titulo, detalle = h.fmt(ms, {m: h.datos[m] for m in ms})
            out.append({"n": h.nivel, "i": h.ind, "s": h.seg, "m": ms, "t": titulo, "d": detalle, "x": h.celda})
        return sorted(out, key=lambda a: (ORDEN[a["n"]], a["i"] or "", a["s"] or "", a["t"]))

    def fuera(self, periodos) -> dict:
        """{(indicador, segmento): (cuántos, meses)} de hallazgos que solo tocan meses que no entran al tablero."""
        out = {}
        for h in self._h:
            if h.meses and not any(m in periodos for m in h.meses):
                n, ms = out.get((h.ind, h.seg), (0, set()))
                out[(h.ind, h.seg)] = (n + 1, ms | set(h.meses))
        return out

    def cuantos(self, nivel, periodos=None) -> int:
        return sum(1 for a in self.avisos(periodos) if a["n"] == nivel)


# ------------------------------------------------------------------ chequeos sobre el libro leído
def revisar(ind: dict, periodos: list, reg: Registro):
    """Estudios que dejan de medirse, saltos de volumen, cambios de composición y meses con un solo segmento."""
    nom = ind["nombre"]
    for seg, h in ind["_hojas"].items():
        por_fila = {f.fila: f for f in h.filas}
        for f in h.filas:
            if f.tipo != "e":
                continue
            for a, b in zip(periodos, periodos[1:]):
                va, vb = f.val.get(a), f.val.get(b)
                ta, tb = (va[0] if va else 0), (vb[0] if vb else 0)
                if ta > 0 and tb == 0 and b in h.con_datos:
                    reg.add("aviso", ("sin_dato", f.fila), lambda ms, ds, f=f: (
                        f"«{f.nombre}» sin medición en {rango_meses(ms)}",
                        "El mes anterior sí tenía encuestas (" + "; ".join(f"{mes_c(d[0])}: {n0(d[1])}" for d in ds.values())
                        + "). Si falta cargarlo, el total del segmento queda corto."),
                        ind=ind["id"], seg=seg, celda=f.celda, mes=b, dato=(a, ta))
                elif ta >= config.N_MIN and tb >= config.N_MIN and abs(tb / ta - 1) > config.SALTO_VOLUMEN:
                    reg.add("info", ("volumen", f.fila), lambda ms, ds, f=f: (
                        f"«{f.nombre}»: el volumen de encuestas cambia más de {config.SALTO_VOLUMEN * 100:.0f} % en "
                        f"{rango_meses(ms)}",
                        "; ".join(f"{mes_c(m)}: {n0(d[0])} → {n0(d[1])}" for m, d in ds.items())
                        + ". Revisa que la carga esté completa."),
                        ind=ind["id"], seg=seg, celda=f.celda, mes=b, dato=(ta, tb))
        # categorías (y total) que cambian lo que suman de un mes al siguiente: la variación no compara lo mismo
        for f in h.filas:
            if f.tipo == "e":
                continue
            for a, b in zip(periodos, periodos[1:]):
                ca, cb = set(f.comp.get(a) or ()), set(f.comp.get(b) or ())
                con = lambda r: por_fila[r].val.get(a) or por_fila[r].val.get(b)   # noqa: E731
                entra = [por_fila[r].nombre for r in sorted(cb - ca) if con(r)]
                sale = [por_fila[r].nombre for r in sorted(ca - cb) if con(r)]
                if not (entra or sale) or not f.val.get(a) or not f.val.get(b):
                    continue
                txt = (f"{mes_c(b)}:" + (" entra " + ", ".join(f"«{x}»" for x in entra) if entra else "")
                       + (";" if entra and sale else "") + (" sale " + ", ".join(f"«{x}»" for x in sale) if sale else "") + ".")
                f.notas.setdefault(b, []).append(("cc", "Cambia lo que suma frente al mes anterior —" + txt[txt.index(":") + 1:]
                                                  + " La variación no compara lo mismo."))
                cual = f"«{f.texto}»" if f.tipo == "c" else f"El total de {seg}"
                reg.add("aviso", ("composicion", f.fila), lambda ms, ds, cual=cual: (
                    f"{cual} cambia de composición en {rango_meses(ms)}",
                    " ".join(ds[m] for m in ms) + " Su variación frente al mes anterior no compara lo mismo: "
                    "las alertas la dejan «en seguimiento»."),
                    ind=ind["id"], seg=seg, celda=f.celda, mes=b, dato=txt)
    # meses en que un segmento tiene datos y el otro no
    hojas = ind["_hojas"]
    for p in periodos:
        con = [s for s, h in hojas.items() if p in h.con_datos]
        for s, h in hojas.items():
            if con and s not in con and h.con_datos:
                reg.add("aviso", ("parcial", s), lambda ms, ds, s=s: (
                    f"{nom}: {s} sin datos en {rango_meses(ms)}",
                    "Esos meses Compañía = solo " + ", ".join(sorted({x for d in ds.values() for x in d})) + "."),
                    ind=ind["id"], seg=s, mes=p, dato=con)


def conciliar(ind: dict, periodos: list, compania: dict, calc: dict, reg: Registro) -> list:
    """Hoja Compañía frente a UMM + UMC. → filas [periodo, hoja_t, hoja_p, calc_t, calc_p, origen] de la conciliación."""
    filas = []

    def dif(x):
        _, ht, hp, ct, cp, _ = x
        return abs((hp / ht if ht else 0) - (cp / ct if ct else 0))

    def fmt(ms, ds):
        p, ht, hp, ct, cp, origen = max(ds.values(), key=dif)
        return (f"La hoja «{ind['compania'].strip()}» no cuadra con UMM + UMC en {rango_meses(ms)}",
                f"El tablero muestra Compañía = UMM + UMC. La mayor diferencia es {mes_c(p)}: hoja {n0(hp)} / {n0(ht)} "
                f"({pct(hp, ht)}, {origen}) frente a {n0(cp)} / {n0(ct)} ({pct(cp, ct)}). "
                "El detalle mes a mes está en la conciliación de abajo.")

    for p in periodos:
        if p not in compania:
            continue
        ht, hp, origen = compania[p]
        ct, cp = calc.get(p) or (0, 0)
        x = [p, ht, hp, ct, cp, origen]
        filas.append(x)
        if (ht, hp) != (ct, cp):
            reg.add("aviso", ("conciliacion",), fmt, ind=ind["id"], seg="Compañía", celda=ind["compania"].strip(),
                    mes=p, dato=x)
    return filas
