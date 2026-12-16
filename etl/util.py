"""Ayudas de texto, números y meses compartidas por el ETL (formato es-CO, igual que el tablero)."""
import re
import unicodedata

MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
           "noviembre", "diciembre"]


def norm(s) -> str:
    """Clave de comparación: sin tildes, en minúsculas, solo letras y números separados por un espacio."""
    s = unicodedata.normalize("NFKD", str(s if s is not None else "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def limpio(s) -> str:
    """Texto de una celda sin saltos de línea ni espacios repetidos."""
    return re.sub(r"\s+", " ", str(s if s is not None else "")).strip()


def slug(s) -> str:
    return norm(s).replace(" ", "_") or "indicador"


def mes_c(p: str) -> str:
    return f"{MESES[int(p[4:]) - 1]}-{p[2:4]}"


def mes_l(p: str) -> str:
    return f"{MESES_L[int(p[4:]) - 1]} {p[:4]}"


def siguiente(p: str) -> str:
    y, m = int(p[:4]), int(p[4:])
    return f"{y + m // 12}{m % 12 + 1:02d}"


def rango(a: str, b: str) -> list:
    """Meses AAAAMM de a hasta b, ambos incluidos."""
    r, p = [], a
    while p <= b:
        r.append(p)
        p = siguiente(p)
    return r


def rango_meses(ps) -> str:
    """['202601', …, '202610'] → «ene-26 a oct-26»; sueltos → «ene-26, mar-26 y jun-26»."""
    ps = sorted(set(ps))
    if not ps:
        return ""
    tramos, ini, ant = [], ps[0], ps[0]
    for p in ps[1:]:
        if p == siguiente(ant):
            ant = p
            continue
        tramos.append((ini, ant))
        ini = ant = p
    tramos.append((ini, ant))
    partes = [mes_c(a) if a == b else f"{mes_c(a)} a {mes_c(b)}" for a, b in tramos]
    return partes[0] if len(partes) == 1 else ", ".join(partes[:-1]) + " y " + partes[-1]


def n0(x) -> str:
    return "—" if x is None else f"{x:,.0f}".replace(",", ".")


def pct(p, t, d=1) -> str:
    return "—" if not t else f"{p / t * 100:.{d}f} %".replace(".", ",")


def par(v) -> str:
    """(total, positivos) → «18.720 / 13.906 (74,3 %)»."""
    if v is None:
        return "sin dato"
    return f"{n0(v[0])} / {n0(v[1])} ({pct(v[1], v[0])})"


def con_tildes(texto: str) -> str:
    """Nombre para mostrar: frase en mayúscula inicial (las siglas se respetan) y tildes de TILDES donde falten."""
    from etl.config import TILDES
    pal = limpio(texto).split(" ")
    out = []
    for i, w in enumerate(pal):
        base = w if (len(w) > 1 and w.isupper()) else w.lower()   # «IVR» se queda; «Pago» → «pago»
        clave = norm(w)
        if clave in TILDES and norm(base) == base.lower() and base.isascii():
            base = TILDES[clave]
        out.append(base)
    s = " ".join(out)
    return s[:1].upper() + s[1:]
