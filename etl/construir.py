"""Construye el tablero: Excel → tablero/datos.js → HTML autocontenido (+ CSV largo para Power BI / Excel).

No necesita Node: la plantilla React ya está compilada en tablero_react/compilado/ y aquí solo se le pegan los datos
(patrón embeber_react() de claro_gestion_cobranza). Si el Excel tiene un error de calidad no se escribe nada.

Uso: .venv/bin/python -m etl.construir [ruta.xlsx]
"""
import csv
import io
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

from etl import config
from etl.calidad import ErrorCalidad
from etl.leer_excel import compania, leer, totales_compania
from etl.util import mes_c, n0, norm, pct, rango_meses

ETIQUETA = '<script src="datos.js"></script>'


def log(*a):
    print(*a, file=sys.stderr)


# ------------------------------------------------------------------ escritura segura
def escribir(ruta: Path, texto: str, bom=False):
    """Escribe en un temporal y lo renombra: un corte a mitad de camino nunca deja un archivo a medias."""
    ruta.parent.mkdir(parents=True, exist_ok=True)
    tmp = ruta.with_name(f".{ruta.name}.tmp")
    tmp.write_text(texto, encoding="utf-8-sig" if bom else "utf-8", newline="")
    os.replace(tmp, ruta)


def a_js(datos: dict) -> str:
    js = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    return "window.DATOS=" + js.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") + ";\n"


def embeber_react(plantilla: Path = config.REACT_PLANTILLA, js_ruta: Path = config.SALIDA_JS,
                  salida: Path = config.SALIDA_HTML) -> bool:
    """Plantilla compilada + datos → un solo HTML sin archivos externos."""
    if not plantilla.exists():
        log(f"(sin plantilla {plantilla}: corre `npm run build` en tablero_react una vez)")
        return False
    html = plantilla.read_text(encoding="utf-8")
    if html.count(ETIQUETA) != 1:
        raise ErrorCalidad(f"La plantilla {plantilla.name} debe traer {ETIQUETA} una sola vez.")
    js = js_ruta.read_text(encoding="utf-8")
    datos = json.loads(js[js.index("window.DATOS=") + len("window.DATOS="):].rstrip().rstrip(";"))
    js = a_js(publico(datos)).replace("<", "\\u003c")
    escribir(salida, html.replace(ETIQUETA, "<script>" + js + "</script>"))
    return True


# Lo que sale en el HTML no deja ver el archivo de origen (pedido del usuario, 2026-12-16): ni hojas, ni celdas, ni fórmulas,
# ni la conciliación, ni el bloque de calidad. tablero/datos.js sí guarda todo (lo usan `npm run check` y etl.publicar).
_FUERA = ("fuente", "calidad", "novedades", "oficial")
_FUERA_IND = ("hojas", "control", "controlCat", "conc")
_FUERA_FILA = ("x", "f")
_NOTA_GENERICA = {"inv": "Dato inválido en este mes.", "pmt": "Más respuestas positivas que encuestas: se deja como viene.",
                  "ns": "No suma a su categoría este mes.", "cero": "Sin respuestas positivas este mes."}


def texto_publico(tipo: str, texto: str) -> str:
    """Nota sin referencias al origen; si algo queda dudoso, el texto genérico de su tipo."""
    if tipo in ("fix", "cc"):                        # no se muestran en el tablero (solo el tipo cuenta para las alertas)
        return ""
    t = re.sub(r":\s*la fórmula del Excel.*?no lo incluye", "", texto)
    t = re.sub(r"\s*\([^()]*[!=][^()]*\)", "", t)
    if re.search(r"excel|hoja|celda|f[óo]rmula|![A-Z]+\d|=", t, re.I):
        t = _NOTA_GENERICA.get(tipo, "")
    return t.strip()


def publico(datos: dict) -> dict:
    d = {k: v for k, v in datos.items() if k not in _FUERA}
    d["indicadores"] = [{
        **{k: v for k, v in i.items() if k not in _FUERA_IND},
        "filas": [{k: v for k, v in f.items() if k not in _FUERA_FILA} for f in i["filas"]],
        "notas": [[a, b, t, texto_publico(t, x)] for a, b, t, x in i["notas"]],
    } for i in datos["indicadores"]]
    return d


# ------------------------------------------------------------------ datos.js
def fuente_corta(texto: str) -> str:
    """Origen del dato para el tablero (el texto completo puede traer nombres de personas: queda solo en el Excel/CSV)."""
    n, partes = norm(texto), []
    if "qualtrics" in n:
        partes.append("Qualtrics")
    if "telefonic" in n:
        partes.append("Telefónico")
    if "tablero" in n:
        partes.append("Tablero interno")
    return " / ".join(partes)


def bloque(ind: dict, P: list, cats: list) -> dict:
    ci = {k: i for i, (k, _, _) in enumerate(cats)}
    filas, v, notas = [], [], []
    for seg, h in ind["_hojas"].items():
        clave_cat = {f.fila: f.clave for f in h.filas if f.tipo == "c"}
        for f in h.filas:
            d = {"s": seg, "t": f.tipo, "n": f.nombre, "x": f.celda}
            if f.tipo == "c":
                d.update(c=ci[f.clave], k=f.clave, num=f.num)
            elif f.tipo == "e":
                d.update(c=ci[clave_cat[f.cat]], k=f.clave)
                if f.largo:
                    d["l"] = f.largo
                if fuente_corta(f.fuente):
                    d["f"] = fuente_corta(f.fuente)
            else:
                d["k"] = "total"
            for pi, p in enumerate(P):
                for tipo, texto in f.notas.get(p, []):
                    notas.append([len(filas), pi, tipo, texto])
            filas.append(d)
            v.append([list(f.val[p]) if f.val.get(p) else 0 for p in P])

    def serie(val):
        return [list(val[p]) if val.get(p) else 0 for p in P]

    control, control_cat = {}, {}
    for seg, h in ind["_hojas"].items():
        control[seg] = serie(next(f for f in h.filas if f.tipo == "t").val)
        control_cat[seg] = [serie(next((f.val for f in h.filas if f.tipo == "c" and f.clave == k), {})) for k, _, _ in cats]
    control["Compañía"] = serie(totales_compania(ind))
    comp = {(r["tipo"], r["cat"]): r for r in compania(ind, cats) if r["tipo"] in "tc"}
    control_cat["Compañía"] = [serie(comp[("c", k)]["val"]) if ("c", k) in comp else [0] * len(P) for k, _, _ in cats]
    return {
        "id": ind["id"], "nombre": ind["nombre"], "sigla": ind["sigla"], "positivo": ind["positivo"],
        "corto": ind["corto"], "resto": "Otras respuestas", "definicion": ind["definicion"],
        "segs": list(ind["_hojas"]), "nuevo": bool(ind.get("_nuevo")),
        "hojas": {s: n.strip() for s, n in ind["hojas"].items()},
        "filas": filas, "v": v, "notas": notas, "control": control, "controlCat": control_cat,
        "conc": ind["_conc"],
    }


def armar(L: dict, novedades=None, generado=None) -> dict:
    P = L["periodos"]
    return {
        "version": 1,
        "generado": generado or datetime.now().strftime("%Y-%m-%d %H:%M"),
        "fuente": L["fuente"],
        "periodos": P,
        "segmentos": [[s, n] for s, n in config.SEGMENTOS.items()],
        "umbrales": {"nMin": config.N_MIN, "pp": config.UMBRAL_PP, **config.ALERTAS},
        "cats": [list(c) for c in L["cats"]],
        "indicadores": [bloque(i, P, L["cats"]) for i in L["indicadores"]],
        "calidad": L["reg"].avisos(P),
        "novedades": novedades,
        "oficial": [[i, s, p, t, q] for (i, s, p), (t, q) in config.OFICIAL.items() if p in P],
    }


# ------------------------------------------------------------------ CSV largo
def tabla_csv(L: dict) -> str:
    P, cats = L["periodos"], L["cats"]
    num = {k: n for k, n, _ in cats}
    nom = {k: x for k, _, x in cats}
    out = io.StringIO()
    w = csv.writer(out, delimiter=";", lineterminator="\r\n")
    w.writerow(["indicador", "segmento", "numero", "categoria", "tipo_fila", "estudio", "nombre_indicador", "fuente",
                "mes", "encuestas", "positivos", "porcentaje", "suma_al_indicador"])
    tipo = {"t": "Total", "c": "Categoría", "e": "Estudio"}

    def fila(ind, seg, t, cat, estudio, largo, fuente, val, no_suma):
        for p in P:
            v = val.get(p)
            if not v:
                continue
            w.writerow([ind["nombre"], seg, num.get(cat, ""), nom.get(cat, ""), tipo[t], estudio, largo, fuente,
                        f"{p[:4]}-{p[4:]}-01", v[0], v[1], f"{v[1] / v[0] * 100:.2f}".replace(".", ","),
                        ("No" if p in no_suma else "Sí") if t == "e" else ""])

    for ind in L["indicadores"]:
        for seg, h in ind["_hojas"].items():
            clave_cat = {f.fila: f.clave for f in h.filas if f.tipo == "c"}
            for f in h.filas:
                cat = f.clave if f.tipo == "c" else clave_cat.get(f.cat)
                fila(ind, seg, f.tipo, cat, f.nombre if f.tipo == "e" else "", f.largo, f.fuente, f.val, f.no_suma)
        for r in compania(ind, cats):
            fs = r["filas"]
            fila(ind, "Compañía", r["tipo"], r["cat"], r["nombre"] if r["tipo"] == "e" else "",
                 " | ".join(dict.fromkeys(f.largo for f in fs if f.largo)),
                 " | ".join(dict.fromkeys(f.fuente for f in fs if f.fuente)),
                 r["val"], set().union(*(f.no_suma for f in fs)) if fs else set())
    return out.getvalue()


# ------------------------------------------------------------------ novedades frente a la corrida anterior
def estructura(L: dict) -> dict:
    nom = {k: x for k, _, x in L["cats"]}
    est = {}
    for i in L["indicadores"]:
        for seg, h in i["_hojas"].items():
            cc = {f.fila: f.clave for f in h.filas if f.tipo == "c"}
            for f in h.filas:
                if f.tipo == "e":
                    est[f"{i['id']}|{seg}|{cc[f.cat]}|{f.clave}"] = f"{i['nombre']} {seg} · {nom[cc[f.cat]]}: «{f.nombre}»"
    return {"indicadores": {i["id"]: i["nombre"] for i in L["indicadores"]}, "cats": nom, "estudios": est,
            "periodos": L["periodos"]}


def novedades(antes, ahora) -> dict:
    if not antes:
        return {"base": None, "items": []}
    items = []
    items += [f"Indicador nuevo: {n}" for k, n in ahora["indicadores"].items() if k not in antes["indicadores"]]
    items += [f"Categoría nueva: {n}" for k, n in ahora["cats"].items() if k not in antes["cats"]]
    items += [f"Estudio nuevo en {n}" for k, n in ahora["estudios"].items() if k not in antes["estudios"]]
    items += [f"Ya no está: {n}" for k, n in antes["estudios"].items() if k not in ahora["estudios"]]
    nuevos = [p for p in ahora["periodos"] if p not in antes.get("periodos", [])]
    if nuevos:
        items.append(f"Mes nuevo: {rango_meses(nuevos)}")
    return {"base": antes.get("generado"), "items": items}


# ------------------------------------------------------------------ orquestación
def construir(ruta=None, salida_js=config.SALIDA_JS, salida_html=config.SALIDA_HTML, salida_csv=config.SALIDA_CSV,
              ruta_estructura=config.ESTRUCTURA, plantilla=config.REACT_PLANTILLA) -> dict:
    L = leer(ruta)                                   # ErrorCalidad → no se escribe nada
    ahora = estructura(L)
    antes = None
    if ruta_estructura and Path(ruta_estructura).exists():
        try:
            antes = json.loads(Path(ruta_estructura).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            antes = None
    nov = novedades(antes, ahora)
    datos = armar(L, nov)
    escribir(salida_js, a_js(datos))
    html = embeber_react(plantilla, salida_js, salida_html)
    escribir(salida_csv, tabla_csv(L), bom=True)
    if ruta_estructura:
        escribir(Path(ruta_estructura), json.dumps({**ahora, "generado": datos["generado"]}, ensure_ascii=False, indent=1))
    return {"datos": datos, "html": salida_html if html else None, "csv": salida_csv, "L": L}


def resumen(r: dict) -> str:
    d = r["datos"]
    P = d["periodos"]
    ult, ant = P[-1], P[-2] if len(P) > 1 else None
    lineas = [f"{d['fuente']['archivo']} (sha {d['fuente']['sha']}) · {rango_meses(P)} ({len(P)} meses)"]
    for ind in d["indicadores"]:
        c = ind["control"]["Compañía"]
        a, b = c[-1], c[-2] if ant else 0
        delta = f" · {(a[1] / a[0] - b[1] / b[0]) * 100:+.1f} pp vs {mes_c(ant)}".replace(".", ",") if a and b else ""
        lineas.append(f"  {ind['nombre']:<13} Compañía {mes_c(ult)}: {pct(a[1], a[0]) if a else 'sin dato'} "
                      f"({n0(a[1]) if a else '—'} / {n0(a[0]) if a else '—'}){delta}")
    cal = d["calidad"]
    lineas.append(f"  Calidad: {sum(a['n'] == 'aviso' for a in cal)} avisos · {sum(a['n'] == 'info' for a in cal)} info")
    nov = d["novedades"]
    if nov["base"] is None:
        lineas.append("  Novedades: primera corrida (no hay con qué comparar)")
    else:
        lineas.append(f"  Novedades desde {nov['base']}: " + ("; ".join(nov["items"]) if nov["items"] else "ninguna"))
    if r["html"]:
        lineas.append(f"  → {r['html'].relative_to(config.RAIZ)} ({r['html'].stat().st_size / 1024:.0f} KB)")
    lineas.append(f"  → {r['csv'].relative_to(config.RAIZ)}")
    return "\n".join(lineas)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    try:
        r = construir(argv[0] if argv else None)
    except ErrorCalidad as e:
        log(f"ERROR de calidad: {e}\nNo se escribió nada.")
        return 2
    print(resumen(r))
    return 0


if __name__ == "__main__":
    sys.exit(main())
