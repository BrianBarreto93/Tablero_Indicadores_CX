"""Lector genérico del consolidado de Facilidad y Satisfacción.

Nada está fijo por celda. En cada hoja de detalle:
- el encabezado es la fila que tiene la celda «Estudio»; «Nombre» y «Fuente» son opcionales;
- los meses son las fechas de las filas de arriba (también texto tipo «ene-26»); cada mes se ata a su trío
  «# Total | # <positivo> | %» leyendo los rótulos, así que da igual en qué columna empiece el bloque;
- una fila numerada («03. Visita») es categoría; las filas que siguen son sus estudios; el total es la fila que suma
  categorías (o, si no hay fórmula, la que se llama «Total» o como la hoja);
- regla decidida el 2026-12-15 («seguir fórmulas, corregir lo roto»): cada categoría, cada mes, suma los estudios que su
  fórmula incluye; si la celda es un número escrito, apunta a otra hoja u otra columna, o no es una suma simple, se suman
  sus propios estudios y se avisa. El total sigue la misma regla sobre las categorías.
Compañía no se lee: es UMM + UMC. La hoja Compañía solo se lee para conciliar.
"""
import hashlib
import re
import warnings
import zipfile
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter as letra

from etl import config
from etl.calidad import ErrorCalidad, Registro, conciliar, revisar
from etl.util import con_tildes, limpio, mes_c, n0, norm, par, rango, rango_meses, slug

warnings.filterwarnings("ignore", category=UserWarning, module="openpyxl")

RE_CAT = re.compile(r"^\s*(\d{1,3})\s*[.)\-–]\s*(.*\S)\s*$")
RE_REF = re.compile(r"(?<![A-Za-z0-9_.])(?:(?:'(?P<hq>(?:[^']|'')+)'|(?P<h>[A-Za-z_][\w.]*))!)?"
                    r"\$?(?P<c1>[A-Z]{1,3})\$?(?P<r1>\d+)(?::\$?(?P<c2>[A-Z]{1,3})\$?(?P<r2>\d+))?(?![\w(])")
RE_SIGLA = re.compile(r"\(\s*([A-ZÁÉÍÓÚÑ]{2,8})\s*\)")
FILAS_ENCABEZADO = 30          # el encabezado («Estudio») se busca en las primeras filas
FILAS_MESES = 4                # los meses se buscan hasta 4 filas arriba del encabezado

MOTIVO = {
    "fijo": "es un número escrito, no una fórmula",
    "externa": "apunta a otra hoja",
    "otra_columna": "toma una columna de otro mes",
    "compleja": "no es una suma simple de filas",
    "distintas": "suma filas distintas en encuestas y en positivos",
    "fuera": "suma filas que no son de su bloque",
    "vacia": "está vacía",
}


# ------------------------------------------------------------------ modelo
@dataclass
class Fila:
    fila: int
    tipo: str                    # 'c' categoría · 'e' estudio · 't' total
    texto: str                   # texto de la celda Estudio, sin espacios de más
    nombre: str                  # para mostrar
    clave: str                   # para unir entre segmentos (sin tildes ni mayúsculas)
    celda: str                   # «Hoja!C8»
    num: str = None              # número del Excel (categorías)
    largo: str = ""
    fuente: str = ""
    cat: int = None              # fila de su categoría (estudios)
    val: dict = field(default_factory=dict)      # periodo → (encuestas, positivos) | None
    excel: dict = field(default_factory=dict)    # periodo → lo que guarda el Excel (categorías y total)
    comp: dict = field(default_factory=dict)     # periodo → filas que suma (categorías y total)
    no_suma: set = field(default_factory=set)    # periodos en que no suma a su categoría / al total
    notas: dict = field(default_factory=dict)    # periodo → [(tipo, texto)] para la tabla


@dataclass
class Hoja:
    nombre: str
    seg: str
    titulo: str
    positivo: str
    meses: dict                  # periodo → (columna encuestas, columna positivos)
    filas: list
    con_datos: set


# ------------------------------------------------------------------ utilidades de lectura
def elegir_excel(ruta=None) -> Path:
    """El .xlsx indicado, o el más reciente de Inputs/ (o de la raíz). Ignora los temporales «~$» de Excel abierto."""
    if ruta:
        p = Path(ruta)
        if not p.exists():
            raise ErrorCalidad(f"No existe el archivo {p}.")
        return p
    for carpeta in (config.INPUTS, config.RAIZ):
        xs = [p for p in carpeta.glob("*.xlsx") if not p.name.startswith(("~$", "."))]
        if xs:
            return max(xs, key=lambda p: (p.stat().st_mtime, p.name))
    raise ErrorCalidad(f"No hay ningún .xlsx en {config.INPUTS}: deja ahí el consolidado del mes.")


def abrir(ruta: Path):
    try:
        wv = load_workbook(ruta, read_only=True, data_only=True, keep_links=False)
        wf = load_workbook(ruta, read_only=True, data_only=False, keep_links=False)
    except PermissionError as e:
        raise ErrorCalidad(f"No se pudo abrir «{ruta.name}»: está bloqueado (¿abierto en Excel?). {e}") from e
    except (zipfile.BadZipFile, KeyError, OSError, ValueError) as e:
        raise ErrorCalidad(f"«{ruta.name}» no se puede leer como .xlsx (¿dañado o guardado en otro formato?): {e}") from e
    return wv, wf


def grilla(ws) -> list:
    return [list(r) for r in ws.iter_rows(values_only=True)]


def cel(g, r, c):
    """Valor de la fila r y columna c (desde 1) o None fuera de la grilla."""
    if r < 1 or c < 1 or r > len(g):
        return None
    fila = g[r - 1]
    return fila[c - 1] if c <= len(fila) else None


def ref(hoja: str, c: int, r: int) -> str:
    return f"{hoja.strip()}!{letra(c)}{r}"


def a_periodo(v):
    """Fecha o texto de mes → 'AAAAMM'; lo demás → None."""
    if isinstance(v, (datetime, date)):
        return f"{v.year}{v.month:02d}"
    if not isinstance(v, str):
        return None
    s = norm(v)
    m = re.fullmatch(r"(\d{4}) (\d{1,2})(?: \d{1,2})?", s) or re.fullmatch(r"(?:\d{1,2} )?(\d{1,2}) (\d{4})", s)
    if m:
        a, b = m.groups()
        y, mm = (int(a), int(b)) if len(a) == 4 else (int(b), int(a))
        return f"{y}{mm:02d}" if 1 <= mm <= 12 else None
    from etl.util import MESES
    t = s.split()
    if len(t) == 2 and t[0][:3] in MESES and t[1].isdigit() and len(t[1]) in (2, 4):
        y = int(t[1]) + (2000 if len(t[1]) == 2 else 0)
        return f"{y}{MESES.index(t[0][:3]) + 1:02d}"
    return None


def numero(v):
    """→ (entero | None, motivo | None). (None, None) = celda vacía; (None, motivo) = dato inválido."""
    if v is None:
        return None, None
    if isinstance(v, bool):
        return None, f"valor lógico ({v})"
    if isinstance(v, (datetime, date)):
        return None, "una fecha"
    if isinstance(v, str):
        s = v.strip()
        if s in ("", "-", "—", "–"):
            return None, None
        if s.startswith("#"):
            return None, f"error de Excel {s}"
        return None, f"texto «{s[:30]}»"
    if isinstance(v, (int, float)):
        if v != v or v in (float("inf"), float("-inf")):
            return None, "no es un número"
        if v < 0:
            return None, f"negativo ({v:g})".replace(".", ",")
        if abs(v - round(v)) > 1e-6:
            return None, f"decimal ({v:.4g})".replace(".", ",")
        return int(round(v)), None
    return None, f"tipo {type(v).__name__}"


def analizar(f, hoja: str, col: str):
    """Qué hace la fórmula de una celda de categoría o total.

    → (tipo, filas): tipo ∈ ok · fijo · vacia · externa · otra_columna · compleja; filas = filas de la misma hoja que suma.
    """
    f = getattr(f, "text", f)                 # fórmulas matriciales
    if f is None or (isinstance(f, str) and not f.strip()):
        return "vacia", set()
    if not isinstance(f, str) or not f.startswith("="):
        return "fijo", set()
    if "[" in f:                              # otro libro
        return "externa", set()
    refs = list(RE_REF.finditer(f))
    if not refs:
        return "fijo", set()                  # =750+0
    filas, otra = set(), False
    for m in refs:
        h = (m["hq"] or "").replace("''", "'") or m["h"]
        if h and norm(h) != norm(hoja):
            return "externa", set()
        if m["c1"] != col or (m["c2"] or m["c1"]) != col:
            otra = True
        r1, r2 = int(m["r1"]), int(m["r2"] or m["r1"])
        filas.update(range(min(r1, r2), max(r1, r2) + 1))
    if otra:
        return "otra_columna", filas
    resto = RE_REF.sub("", f[1:]).upper().replace("SUMA", "").replace("SUM", "")
    if set(resto) - set("+(),; "):
        return "compleja", filas
    return "ok", filas


def suma(vals):
    vs = [v for v in vals if v]
    return (sum(v[0] for v in vs), sum(v[1] for v in vs)) if vs else None


def nota(f: Fila, p: str, tipo: str, texto: str):
    f.notas.setdefault(p, []).append((tipo, texto))


# ------------------------------------------------------------------ hoja de detalle
def leer_detalle(wv, wf, hoja: str, seg: str, ind: str, reg: Registro) -> Hoja:
    gv, gf = grilla(wv[hoja]), grilla(wf[hoja])
    h = hoja.strip()

    # encabezado
    enc = col_est = None
    for r in range(1, min(FILAS_ENCABEZADO, len(gv)) + 1):
        for c, v in enumerate(gv[r - 1], 1):
            if norm(v) == "estudio":
                enc, col_est = r, c
                break
        if enc:
            break
    if not enc:
        raise ErrorCalidad(f"La hoja «{h}» no tiene la celda «Estudio» en sus primeras {FILAS_ENCABEZADO} filas: "
                           "no se reconoce el encabezado de la tabla.")
    cab = gv[enc - 1]
    col_nom = next((c for c, v in enumerate(cab, 1) if norm(v) == "nombre"), None)
    col_fue = next((c for c, v in enumerate(cab, 1) if norm(v) == "fuente"), None)
    titulo = next((limpio(v) for fila in gv[:enc - 1] for v in fila if isinstance(v, str) and limpio(v)), h)

    # meses → trío de columnas
    meses, origen, positivos = {}, {}, set()
    for r in range(max(1, enc - FILAS_MESES), enc):
        for c, v in enumerate(gv[r - 1], 1):
            p = a_periodo(v)
            if not p:
                continue
            ct = next((x for x in range(c, c + 3) if norm(cel(gv, enc, x)).split()[:1] == ["total"]), None)
            if ct is None:
                reg.add("info", ("fecha_suelta", r, c), (f"«{h}»: la fecha de {ref(hoja, c, r)} no tiene columnas "
                        "«# Total | # positivos» debajo", "Esa columna no se lee."), ind=ind, seg=seg, celda=ref(hoja, c, r))
                continue
            rotulo = limpio(cel(gv, enc, ct + 1)).lstrip("#").strip()
            if not rotulo or norm(rotulo) in ("total", "") or rotulo == "%":
                raise ErrorCalidad(f"«{h}»: el mes {mes_c(p)} ({ref(hoja, c, r)}) no tiene la columna de positivos "
                                   f"junto a «# Total» ({ref(hoja, ct + 1, enc)}).")
            if p in meses:
                raise ErrorCalidad(f"«{h}»: el mes {mes_c(p)} está dos veces ({origen[p]} y {ref(hoja, c, r)}). "
                                   "Corrige la fila de meses y vuelve a correr.")
            meses[p], origen[p] = (ct, ct + 1), ref(hoja, c, r)
            positivos.add(rotulo)
    if not meses:
        raise ErrorCalidad(f"«{h}»: no se encontraron meses (fechas) en las {FILAS_MESES} filas arriba de «Estudio» "
                           f"({ref(hoja, col_est, enc)}).")
    if len(positivos) > 1:
        reg.add("info", ("rotulos",), (f"«{h}»: la columna de positivos cambia de nombre entre meses",
                f"Rótulos: {', '.join(sorted(positivos))}. Se leen todos como positivos."), ind=ind, seg=seg)
    positivo = sorted(positivos)[0]

    def con_datos_en(r):
        return any((numero(cel(gv, r, ct))[0] or 0) > 0 for ct, _ in meses.values())

    # clasificar filas
    crudas = []                                   # (fila, texto, es_categoría)
    for r in range(enc + 1, len(gv) + 1):
        t = limpio(cel(gv, r, col_est))
        if t:
            crudas.append((r, t, bool(RE_CAT.match(t))))
        elif con_datos_en(r):
            crudas.append((r, f"(fila {r} sin nombre)", False))
            reg.add("aviso", ("sin_nombre", r), (f"«{h}»: la fila {r} tiene datos pero no tiene nombre de estudio",
                    "Se lee como un estudio «sin nombre». Escríbele el nombre en la columna Estudio."),
                    ind=ind, seg=seg, celda=ref(hoja, col_est, r))
    cats = [r for r, _, es in crudas if es]
    if not cats:
        raise ErrorCalidad(f"«{h}»: no hay categorías numeradas («01. Venta») debajo de {ref(hoja, col_est, enc)}.")

    total = None
    for r, t, es in crudas:                       # la primera fila (no categoría) que suma 2 o más categorías
        if es or r < cats[0]:
            continue
        for ct, cp in meses.values():
            tipo, fs = analizar(cel(gf, r, ct), hoja, letra(ct))
            if tipo == "ok" and len(fs & set(cats)) >= 2:
                total = r
                break
        if total:
            break
    if total is None:                             # sin fórmula: por nombre
        base = {norm(hoja), " ".join(w for w in norm(hoja).split() if w not in config.PALABRAS_SOBRANTES)}
        total = next((r for r, t, es in reversed(crudas) if not es and r > cats[-1]
                      and (norm(t) in base or norm(t).startswith("total"))), None)
    if total is None:
        raise ErrorCalidad(f"«{h}»: no se encontró la fila del total. Se busca una fila debajo de las categorías que las "
                           f"sume (=SUM(G7,G11,…)) o que se llame «Total» o «{limpio(hoja)}».")
    cats = [r for r in cats if r < total]
    debajo = [r for r, _, _ in crudas if r > total and con_datos_en(r)]
    if debajo:
        reg.add("info", ("debajo",), (f"«{h}»: {len(debajo)} fila(s) con datos debajo del total no se leen",
                f"Desde la fila {debajo[0]}. Si son estudios, súbelos a su categoría."), ind=ind, seg=seg,
                celda=ref(hoja, col_est, debajo[0]))

    filas, actual = [], None
    for r, t, es in crudas:
        if r > total:
            break
        if r == total:
            filas.append(Fila(r, "t", t, f"Total {seg}", "total", ref(hoja, col_est, r)))
        elif es:
            m = RE_CAT.match(t)
            actual = r
            filas.append(Fila(r, "c", t, con_tildes(m.group(2)), norm(m.group(2)), ref(hoja, col_est, r),
                              num=m.group(1).zfill(2)))
        elif actual is None:
            reg.add("aviso", ("antes", r), (f"«{h}»: «{t}» está antes de la primera categoría y no se usa",
                    "Muévelo debajo de su categoría numerada."), ind=ind, seg=seg, celda=ref(hoja, col_est, r))
        else:
            filas.append(Fila(r, "e", t, t, norm(t), ref(hoja, col_est, r),
                              largo=limpio(cel(gv, r, col_nom)) if col_nom else "",
                              fuente=limpio(cel(gv, r, col_fue)) if col_fue else "", cat=actual))
    # claves de estudio únicas dentro de su categoría
    vistas = {}
    for f in filas:
        if f.tipo == "e":
            k = (f.cat, f.clave)
            if k in vistas:
                reg.add("info", ("repetido", f.fila), (f"«{h}»: «{f.texto}» está dos veces en la misma categoría",
                        f"Filas {vistas[k]} y {f.fila}: se muestran por separado."), ind=ind, seg=seg, celda=f.celda)
                f.clave = f"{f.clave} {f.fila}"
            vistas[k] = f.fila

    # valores de los estudios
    for f in (x for x in filas if x.tipo == "e"):
        for p, (ct, cp) in meses.items():
            (t, mt), (q, mq) = numero(cel(gv, f.fila, ct)), numero(cel(gv, f.fila, cp))
            malo = [f"{ref(hoja, ct, f.fila)} {mt}" if mt else None, f"{ref(hoja, cp, f.fila)} {mq}" if mq else None]
            if t is None and q and not mt:
                malo.append(f"{ref(hoja, cp, f.fila)} tiene {n0(q)} positivos sin encuestas")
            if t == 0 and q:
                malo.append(f"{ref(hoja, cp, f.fila)} tiene {n0(q)} positivos con 0 encuestas")
            malo = [x for x in malo if x]
            if malo:
                reg.add("aviso", ("invalido", f.fila), lambda ms, ds, f=f: (
                    f"«{f.nombre}»: dato inválido en {rango_meses(ms)}",
                    "; ".join(f"{mes_c(m)}: {d}" for m, d in ds.items()) + ". Ese mes el estudio no se cuenta."),
                    ind=ind, seg=seg, celda=f.celda, mes=p, dato=", ".join(malo))
                nota(f, p, "inv", "Dato inválido: " + ", ".join(malo) + ". No se cuenta.")
                f.val[p] = None
                continue
            if t and q is None:
                reg.add("aviso", ("sin_positivos", f.fila), lambda ms, ds, f=f: (
                    f"«{f.nombre}»: encuestas sin positivos en {rango_meses(ms)}",
                    "; ".join(f"{mes_c(m)}: {d}" for m, d in ds.items()) + ". Se toma 0 positivos."),
                    ind=ind, seg=seg, celda=f.celda, mes=p, dato=f"{ref(hoja, cp, f.fila)} vacía con {n0(t)} encuestas")
                nota(f, p, "cero", f"La celda de positivos ({ref(hoja, cp, f.fila)}) está vacía: se toma 0.")
                q = 0
            if not t:
                f.val[p] = None                        # 0 / 0 o vacío = sin medición
                continue
            if q > t:
                reg.add("aviso", ("mas_positivos", f.fila), lambda ms, ds, f=f, pos=positivo: (
                    f"«{f.nombre}»: más «{pos}» que encuestas en {rango_meses(ms)}",
                    "; ".join(f"{mes_c(m)}: {d}" for m, d in ds.items())
                    + ". Se deja como viene (así suma el Excel); el % de ese mes pasa de 100 %."),
                    ind=ind, seg=seg, celda=f.celda, mes=p,
                    dato=f"{n0(q)} de {n0(t)} encuestas ({ref(hoja, cp, f.fila)})")
                nota(f, p, "pmt", f"{n0(q)} {positivo.lower()} de {n0(t)} encuestas ({ref(hoja, cp, f.fila)}): "
                                  "se deja como viene.")
            f.val[p] = (t, q)

    resolver(filas, meses, hoja, seg, ind, gv, gf, reg)
    con_datos = {p for p in meses if any(f.val.get(p) for f in filas if f.tipo == "e")}
    return Hoja(hoja, seg, titulo, positivo, meses, filas, con_datos)


def resolver(filas, meses, hoja, seg, ind, gv, gf, reg):
    """Valor de cada categoría y del total, mes a mes, con la regla «seguir fórmulas, corregir lo roto»."""
    h = hoja.strip()
    por_fila = {f.fila: f for f in filas}
    cats = [f for f in filas if f.tipo == "c"]
    tot = next(f for f in filas if f.tipo == "t")
    grupos = []
    for i, c in enumerate(cats):
        fin = cats[i + 1].fila if i + 1 < len(cats) else tot.fila
        grupos.append((c, set(range(c.fila + 1, fin)), [f.fila for f in filas if f.tipo == "e" and f.cat == c.fila]))
    grupos.append((tot, {c.fila for c in cats}, [c.fila for c in cats]))
    corregidas = {}                               # periodo → categorías que cambiaron frente al Excel

    for f, bloque, propias in grupos:
        es_total = f.tipo == "t"
        for p, (ct, cp) in meses.items():
            kt, ft = analizar(cel(gf, f.fila, ct), hoja, letra(ct))
            kq, fq = analizar(cel(gf, f.fila, cp), hoja, letra(cp))
            (et, _), (eq, _) = numero(cel(gv, f.fila, ct)), numero(cel(gv, f.fila, cp))
            f.excel[p] = (et, eq or 0) if et else None
            if kt == kq == "ok" and ft == fq and ft <= bloque:
                incl, motivo = [r for r in propias if r in ft], None
            elif kt == kq == "vacia":
                incl, motivo = list(propias), "vacia"
            else:
                motivo = next((k for k in (kt, kq) if k != "ok"), None) or ("distintas" if ft != fq else "fuera")
                incl = list(propias)
            v = suma(por_fila[r].val.get(p) for r in incl)
            f.val[p], f.comp[p] = v, tuple(incl)
            formula = cel(gf, f.fila, ct)
            formula = formula if isinstance(formula, str) else n0(formula) if isinstance(formula, (int, float)) else ""
            cual = f"«{f.texto}»" if not es_total else f"El total de {seg}"
            if motivo and motivo != "vacia" and v != f.excel[p]:
                reg.add("aviso", ("arreglo", f.fila), lambda ms, ds, cual=cual, es_total=es_total: (
                    f"{cual}: se {'suman sus categorías' if es_total else 'suman sus estudios'} en {rango_meses(ms)}",
                    " ".join(ds[m] for m in ms)),
                    ind=ind, seg=seg, celda=ref(hoja, ct, f.fila), mes=p,
                    dato=f"{mes_c(p)}: la celda {ref(hoja, ct, f.fila)} {MOTIVO[motivo]} ({formula}); "
                         f"Excel {par(f.excel[p])} → tablero {par(v)}.")
                nota(f, p, "fix", f"El Excel trae {par(f.excel[p])} porque la celda {MOTIVO[motivo]} ({formula}); "
                                  f"el tablero suma {'sus categorías' if es_total else 'sus estudios'}: {par(v)}.")
                if not es_total:
                    corregidas.setdefault(p, []).append(f.texto)
            elif motivo and motivo != "vacia":
                reg.add("info", ("fragil", f.fila), lambda ms, ds, cual=cual: (
                    f"{cual}: la celda no suma sola en {rango_meses(ms)}",
                    " ".join(ds[m] for m in ms) + " Hoy cuadra; conviene dejar la fórmula =SUM(…) para que no se desajuste."),
                    ind=ind, seg=seg, celda=ref(hoja, ct, f.fila), mes=p,
                    dato=f"{mes_c(p)}: {ref(hoja, ct, f.fila)} {MOTIVO[motivo]} ({formula}).")
            elif motivo is None and f.excel[p] is not None and v != f.excel[p]:   # sin valor guardado: no se compara
                razon = (f" Cambia porque se corrigió {', '.join('«' + x + '»' for x in corregidas[p])}."
                         if es_total and p in corregidas else " La cifra guardada en el Excel puede estar sin recalcular.")
                reg.add("aviso", ("descuadre", f.fila), lambda ms, ds, cual=cual: (
                    f"{cual}: el tablero no coincide con el Excel en {rango_meses(ms)}",
                    " ".join(ds[m] for m in ms)),
                    ind=ind, seg=seg, celda=ref(hoja, ct, f.fila), mes=p,
                    dato=f"{mes_c(p)}: Excel {par(f.excel[p])} → tablero {par(v)}.{razon}")
                nota(f, p, "fix", f"El Excel trae {par(f.excel[p])}; el tablero {par(v)}.{razon}")
            # lo que la fórmula deja fuera
            for r in propias:
                if r not in incl and por_fila[r].val.get(p):
                    x = por_fila[r]
                    x.no_suma.add(p)
                    destino = "al total" if es_total else f"a «{f.texto}»"
                    reg.add("aviso", ("no_suma", r), lambda ms, ds, x=x, destino=destino: (
                        f"«{x.nombre}» no suma {destino} en {rango_meses(ms)}",
                        f"La fórmula del Excel no lo incluye ({ds[ms[0]][1]} en {mes_c(ms[0])}); el tablero sigue la "
                        "fórmula y lo muestra aparte, marcado «no suma». Encuestas que quedan fuera: "
                        + " · ".join(f"{mes_c(m)} {n0(d[0])}" for m, d in ds.items()) + "."),
                        ind=ind, seg=seg, celda=x.celda, mes=p, dato=(x.val[p][0], f"{ref(hoja, ct, f.fila)} {formula}"))
                    nota(x, p, "ns", f"No suma {destino} este mes: la fórmula del Excel ({formula}) no lo incluye.")


# ------------------------------------------------------------------ hoja Compañía (solo para conciliar)
def leer_compania(wv, wf, hoja: str) -> dict:
    """{periodo: (encuestas, positivos, origen)} leyendo las filas por su rótulo («Total Respuestas», «Total …»)."""
    gv, gf = grilla(wv[hoja]), grilla(wf[hoja])
    cab = next((r for r in range(1, len(gv) + 1) if sum(1 for v in gv[r - 1] if a_periodo(v)) >= 2), None)
    if not cab:
        return {}
    fila_t = fila_p = None
    for r in range(cab + 1, len(gv) + 1):
        rot = next((norm(v) for v in gv[r - 1] if isinstance(v, str) and norm(v)), "")
        if rot.startswith("total respuesta") or rot in ("total encuestas", "total"):
            fila_t = fila_t or r
        elif rot.startswith("total"):
            fila_p = fila_p or r
    if not (fila_t and fila_p):
        return {}
    out = {}
    for c, v in enumerate(gv[cab - 1], 1):
        p = a_periodo(v)
        if not p:
            continue
        t, q = numero(cel(gv, fila_t, c))[0], numero(cel(gv, fila_p, c))[0]
        if t is None and q is None:
            continue
        escritas = [ref(hoja, c, r) for r in (fila_t, fila_p) if not str(cel(gf, r, c) or "").startswith("=")]
        out[p] = (t or 0, q or 0, "número escrito en " + " y ".join(escritas) if escritas else "fórmula")
    return out


# ------------------------------------------------------------------ indicadores
def buscar_hoja(wv, nombre):
    if not nombre:
        return None
    return next((n for n in wv.sheetnames if norm(n) == norm(nombre)), None)


def descubrir(wv, wf, visibles: dict, usadas: set, reg: Registro) -> list:
    """Pares de hojas visibles «<X> UMM» / «<X> UMC» que no están configurados → indicador nuevo."""
    segs = {s.lower(): s for s in config.SEGMENTOS}
    grupos = {}
    for k, nombre in visibles.items():
        toks = k.split()
        en = [segs[t] for t in toks if t in segs]
        if k in usadas or len(en) != 1:
            continue
        resto = [w for w in limpio(nombre).split() if norm(w) not in segs and norm(w) not in config.PALABRAS_SOBRANTES]
        grupos.setdefault(norm(" ".join(resto)), {"nombre": " ".join(resto), "hojas": {}})["hojas"][en[0]] = nombre
    nuevos = []
    ids = {i["id"] for i in config.INDICADORES}
    for base, g in grupos.items():
        if not base:
            continue
        ind = {"id": slug(base), "nombre": con_tildes(g["nombre"]), "sigla": "", "positivo": "", "corto": "",
               "definicion": "", "hojas": {s: g["hojas"][s] for s in config.SEGMENTOS if s in g["hojas"]},
               "compania": next((n for k, n in visibles.items() if k.startswith(base) and "compania" in k), None),
               "_nuevo": True}
        if ind["id"] in ids:
            ind["id"] += "_2"
        nuevos.append(ind)
    return nuevos


def unir_orden(listas) -> list:
    """Une listas ordenadas conservando el orden de cada una (una categoría nueva entra después de su anterior)."""
    out = []
    for lista in listas:
        for i, k in enumerate(lista):
            if k in out:
                continue
            prev = next((lista[j] for j in range(i - 1, -1, -1) if lista[j] in out), None)
            if prev is not None:
                out.insert(out.index(prev) + 1, k)
            else:
                sig = next((lista[j] for j in range(i + 1, len(lista)) if lista[j] in out), None)
                out.insert(out.index(sig) if sig is not None else len(out), k)
    return out


def leer(ruta=None) -> dict:
    """Lee el consolidado completo. ErrorCalidad si no se puede; el resto de problemas queda en el registro."""
    ruta = elegir_excel(ruta)
    reg = Registro()
    wv, wf = abrir(ruta)
    visibles = {norm(n): n for n in wv.sheetnames if wv[n].sheet_state == "visible"}
    usadas, inds = set(), []

    for cfg in config.INDICADORES:
        ind = {**cfg, "hojas": dict(cfg["hojas"]), "_hojas": {}}
        for seg, nombre in cfg["hojas"].items():
            real = buscar_hoja(wv, nombre)
            if real is None:
                raise ErrorCalidad(f"No está la hoja «{nombre}» ({cfg['nombre']} {seg}). Hojas visibles del archivo: "
                                   + ", ".join(f"«{n.strip()}»" for n in visibles.values()) + ". Si cambió de nombre, "
                                   "corrígelo en etl/config.py (INDICADORES).")
            ind["hojas"][seg] = real
            usadas.add(norm(real))
            ind["_hojas"][seg] = leer_detalle(wv, wf, real, seg, cfg["id"], reg)
        inds.append(ind)

    if config.DESCUBRIR:
        for ind in descubrir(wv, wf, visibles, usadas, reg):
            try:
                ind["_hojas"] = {s: leer_detalle(wv, wf, n, s, ind["id"], reg) for s, n in ind["hojas"].items()}
            except ErrorCalidad as e:
                reg.add("info", ("no_leido", ind["id"]), (f"Las hojas de «{ind['nombre']}» parecen un indicador nuevo, "
                        "pero no se pudieron leer", str(e)), celda=next(iter(ind["hojas"].values())))
                continue
            h0 = next(iter(ind["_hojas"].values()))
            s = RE_SIGLA.search(h0.titulo)
            ind["sigla"] = s.group(1) if s else ind["nombre"][:3].upper()
            ind["positivo"], ind["corto"] = h0.positivo, h0.positivo.lower()
            ind["definicion"] = f"Encuestas con respuesta «{h0.positivo}» ÷ total de respuestas válidas."
            usadas.update(norm(n) for n in ind["hojas"].values())
            reg.add("info", ("indicador_nuevo", ind["id"]), (f"Indicador nuevo leído: {ind['nombre']}",
                    "Hojas: " + ", ".join(f"«{n.strip()}»" for n in ind["hojas"].values())
                    + ". Para darle nombre, sigla o rótulo propios agrégalo en etl/config.py (INDICADORES)."),
                    ind=ind["id"])
            inds.append(ind)

    for ind in inds:
        comp = buscar_hoja(wv, ind.get("compania"))
        ind["compania"] = comp
        ind["_compania"] = leer_compania(wv, wf, comp) if comp else {}
        if comp:
            usadas.add(norm(comp))
        if not ind["_compania"]:
            reg.add("info", ("sin_compania",), (f"{ind['nombre']}: no hay hoja Compañía para conciliar",
                    "El tablero calcula Compañía = UMM + UMC igual; solo falta el cruce contra la hoja."), ind=ind["id"])
    for k, n in visibles.items():
        if k not in usadas:
            reg.add("info", ("sin_usar", k), (f"La hoja visible «{n.strip()}» no se usa",
                    "No tiene la forma de una hoja de detalle (Estudio | # Total | # positivos) ni de Compañía."), celda=n)

    # meses del tablero: del primero al último con encuestas en algún estudio
    con = set().union(*(h.con_datos for i in inds for h in i["_hojas"].values()))
    if not con:
        raise ErrorCalidad("Ningún estudio tiene encuestas en ningún mes: revisa que el archivo sea el consolidado.")
    periodos = rango(min(con), max(con))

    # categorías canónicas: unidas por nombre sin número, numeradas 01–NN por orden
    claves = unir_orden([[f.clave for f in h.filas if f.tipo == "c"] for i in inds for h in i["_hojas"].values()])
    nombres = {}
    for i in inds:
        for h in i["_hojas"].values():
            for f in h.filas:
                if f.tipo == "c":
                    nombres.setdefault(f.clave, f.nombre)
    cats = [(k, f"{n:02d}", nombres[k]) for n, k in enumerate(claves, 1)]
    canon = {k: num for k, num, _ in cats}
    for i in inds:
        for seg, h in i["_hojas"].items():
            cs = [f for f in h.filas if f.tipo == "c"]
            nums = [f.num for f in cs]
            rep = sorted({n for n in nums if nums.count(n) > 1})
            dif = [f for f in cs if f.num != canon[f.clave]]
            if rep or dif:
                partes = []
                for n in rep:
                    partes.append(f"repite el «{n}» (" + " y ".join(f"«{f.nombre}»" for f in cs if f.num == n) + ")")
                if dif:
                    partes.append("en el tablero " + ", ".join(f"«{f.num}. {f.nombre}» pasa a {canon[f.clave]}" for f in dif))
                texto = "; ".join(partes)
                reg.add("aviso", ("numeracion",), (f"«{h.nombre.strip()}» tiene otra numeración de categorías",
                        texto[:1].upper() + texto[1:] + ". El tablero usa una sola numeración 01–"
                        f"{len(cats):02d} por orden para todos los segmentos."), ind=i["id"], seg=seg, celda=h.nombre.strip())

    for i in inds:
        revisar(i, periodos, reg)
        i["_conc"] = conciliar(i, periodos, i["_compania"], totales_compania(i), reg)
    for (ind_id, seg), (n, ms) in reg.fuera(periodos).items():
        i = next((x for x in inds if x["id"] == ind_id), None)
        hoja = i["hojas"].get(seg, "") if i else ""
        reg.add("info", ("fuera", ind_id, seg), (
            f"«{hoja.strip() or ind_id}»: {n} hallazgo(s) en meses sin encuestas no se muestran",
            f"Tocan {rango_meses(ms)}: esos meses no entran al tablero porque ningún estudio tiene encuestas "
            "(p. ej. columnas de 2027 con #REF! o números sueltos). Cuando se llenen, aparecerán aquí."),
            ind=ind_id, seg=seg, celda=hoja.strip() or None)

    est = ruta.stat()
    return {
        "ruta": ruta,
        "fuente": {"archivo": ruta.name, "modificado": datetime.fromtimestamp(est.st_mtime).strftime("%Y-%m-%d %H:%M"),
                   "sha": hashlib.sha256(ruta.read_bytes()).hexdigest()[:12],
                   "hojas": [[i["id"], s, n.strip()] for i in inds for s, n in i["hojas"].items()]
                   + [[i["id"], "Compañía", i["compania"].strip()] for i in inds if i["compania"]]},
        "periodos": periodos, "cats": cats, "indicadores": inds, "reg": reg,
    }


# ------------------------------------------------------------------ Compañía = UMM + UMC
def totales_compania(ind) -> dict:
    """{periodo: (encuestas, positivos)} del total de Compañía."""
    tot = {}
    for h in ind["_hojas"].values():
        t = next(f for f in h.filas if f.tipo == "t")
        for p, v in t.val.items():
            tot[p] = suma([tot.get(p), v])
    return {p: v for p, v in tot.items() if v}


def compania(ind, cats) -> list:
    """Filas de Compañía como las arma el tablero: total, categorías canónicas y estudios unidos por clave.

    → [{tipo, cat, clave, nombre, val: {periodo: (t, p) | None}, segs, filas}]
    """
    out, hojas = [], ind["_hojas"]
    tot = [next(f for f in h.filas if f.tipo == "t") for h in hojas.values()]
    out.append({"tipo": "t", "cat": None, "clave": "total", "nombre": "Total Compañía", "val": sumar_val(tot),
                "segs": list(hojas), "filas": tot})
    for k, _, nombre in cats:
        cs = [(s, f) for s, h in hojas.items() for f in h.filas if f.tipo == "c" and f.clave == k]
        if not cs:
            continue
        out.append({"tipo": "c", "cat": k, "clave": k, "nombre": nombre, "val": sumar_val([f for _, f in cs]),
                    "segs": [s for s, _ in cs], "filas": [f for _, f in cs]})
        estudios = {}
        for s, c in cs:
            for f in hojas[s].filas:
                if f.tipo == "e" and f.cat == c.fila:
                    estudios.setdefault(f.clave, []).append((s, f))
        for ke, fs in estudios.items():
            out.append({"tipo": "e", "cat": k, "clave": ke, "nombre": fs[0][1].nombre, "val": sumar_val([f for _, f in fs]),
                        "segs": [s for s, _ in fs], "filas": [f for _, f in fs]})
    return out


def sumar_val(filas) -> dict:
    ps = set().union(*(f.val.keys() for f in filas)) if filas else set()
    return {p: suma(f.val.get(p) for f in filas) for p in sorted(ps)}
