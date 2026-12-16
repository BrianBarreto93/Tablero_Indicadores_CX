"""El lector con libros sintéticos: indicadores, categorías, estudios y meses nuevos, bloques corridos y errores."""
from datetime import datetime

import pytest
from openpyxl import Workbook
from openpyxl.utils import get_column_letter as letra

from etl.calidad import ErrorCalidad
from etl.construir import construir
from etl.leer_excel import leer, totales_compania

MESES = ["202601", "202602", "202603"]
BASE = [
    ("01. Venta", [("Compra fijo", [(100, 80), (120, 90), (110, 99)]), ("Streaming", [(50, 40), (60, 45), (55, 50)])]),
    ("02. Atencion Asistida", [("Call center", [(1000, 700), (900, 650), (950, 700)])]),
]
HOJAS = {"Facilidad Journeys UMM": ("Facilidad Journeys Críticos UMM (CES)", "Fácil"),
         "Facilidad Journeys UMC": ("Facilidad Journeys Críticos UMC (CES)", "Fácil"),
         "Satisfacción UMM": ("Satisfaccion UMM (SAT)", "Satisfecho"),
         "Satisfacción UMC": ("Satisfacción UMC (SAT)", "Satisfecho")}


def detalle(ws, titulo, positivo, cats=BASE, meses=MESES, col0=7, con_nombre=True, mes_texto=False):
    """Hoja con la forma del consolidado. → posiciones {fila de cada estudio/categoría, columna de cada mes}."""
    ws["B2"] = titulo
    ws.cell(5, 3, "Estudio")
    if con_nombre:
        ws.cell(5, 4, "Nombre")
    ws.cell(5, 5 if con_nombre else 4, "Fuente")
    col = {}
    for i, p in enumerate(meses):
        c = col0 + 3 * i
        col[p] = c
        ws.cell(4, c, f"{['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][int(p[4:]) - 1]}"
                      f"-{p[2:4]}" if mes_texto else datetime(int(p[:4]), int(p[4:]), 1))
        ws.cell(5, c, "# Total")
        ws.cell(5, c + 1, f"# {positivo}")
        ws.cell(5, c + 2, "%")
    pos, r, cat_filas = {}, 7, []
    for cat, estudios in cats:
        rc = r
        ws.cell(rc, 3, cat)
        pos[cat], r = rc, r + 1
        cat_filas.append(rc)
        primera = r
        for nombre, vals in estudios:
            ws.cell(r, 3, nombre)
            pos[nombre] = r
            for p, v in zip(meses, vals):
                if v:
                    ws.cell(r, col[p], v[0])
                    ws.cell(r, col[p] + 1, v[1])
            r += 1
        for p in meses:
            for c in (col[p], col[p] + 1):
                if estudios:
                    ws.cell(rc, c, f"=SUM({letra(c)}{primera}:{letra(c)}{r - 1})")
    ws.cell(r, 3, titulo.split("(")[0].replace("Journeys Críticos ", "").strip())
    pos["total"] = r
    for p in meses:
        for c in (col[p], col[p] + 1):
            ws.cell(r, c, "=+SUM(" + ",".join(f"{letra(c)}{x}" for x in cat_filas) + ")")
    return {"fila": pos, "col": col}


def libro(tmp_path, cambiar=None, faltan=(), nombre="libro.xlsx", **kw):
    wb = Workbook()
    wb.remove(wb.active)
    pos = {}
    for hoja, (titulo, positivo) in HOJAS.items():
        if hoja not in faltan:
            pos[hoja] = detalle(wb.create_sheet(hoja), titulo, positivo, **kw.get(hoja, kw.get("todas", {})))
    if cambiar:
        cambiar(wb, pos)
    ruta = tmp_path / nombre
    wb.save(ruta)
    return ruta


def ind(L, i):
    return next(x for x in L["indicadores"] if x["id"] == i)


def hoja(L, i, seg):
    return ind(L, i)["_hojas"][seg]


def fila(L, i, seg, texto):
    return next(f for f in hoja(L, i, seg).filas if f.texto.startswith(texto))


def titulos(L, nivel=None):
    return [a["t"] for a in L["reg"].avisos(L["periodos"]) if nivel is None or a["n"] == nivel]


def test_libro_base(tmp_path):
    L = leer(libro(tmp_path))
    assert L["periodos"] == MESES
    assert [n for _, _, n in L["cats"]] == ["Venta", "Atención asistida"]
    assert fila(L, "facilidad", "UMM", "Facilidad UMM").val["202601"] == (1150, 820)
    assert totales_compania(ind(L, "facilidad"))["202601"] == (2300, 1640)
    assert titulos(L, "aviso") == []


def test_estudio_nuevo_y_novedades(tmp_path):
    def sumar(wb, pos):
        ws = wb["Facilidad Journeys UMM"]
        ws.insert_rows(10)                      # debajo de Streaming, dentro de Venta
        ws.cell(10, 3, "Recarga prepago")
        for p, c in pos["Facilidad Journeys UMM"]["col"].items():
            ws.cell(10, c, 40)
            ws.cell(10, c + 1, 30)
            for cc in (c, c + 1):
                ws.cell(7, cc, f"=SUM({letra(cc)}8:{letra(cc)}10)")
                ws.cell(13, cc, f"=+SUM({letra(cc)}7,{letra(cc)}11)")
                ws.cell(11, cc, f"=SUM({letra(cc)}12:{letra(cc)}12)")
    salidas = dict(salida_js=tmp_path / "datos.js", salida_html=tmp_path / "t.html", salida_csv=tmp_path / "c.csv",
                   ruta_estructura=tmp_path / "estructura.json", plantilla=tmp_path / "no_hay.html")
    r1 = construir(libro(tmp_path), **salidas)
    assert r1["datos"]["novedades"]["base"] is None and r1["html"] is None
    r2 = construir(libro(tmp_path, sumar, nombre="libro2.xlsx"), **salidas)
    assert any("Recarga prepago" in x for x in r2["datos"]["novedades"]["items"])
    L = r2["L"]
    assert fila(L, "facilidad", "UMM", "01. Venta").val["202601"] == (190, 150)
    assert fila(L, "facilidad", "UMM", "Facilidad UMM").val["202601"] == (1190, 850)


def test_categoria_nueva_solo_en_un_segmento(tmp_path):
    cats = BASE + [("03. Soporte", [("Soporte hogar", [(10, 5), (20, 10), (30, 15)])])]
    L = leer(libro(tmp_path, **{"Facilidad Journeys UMM": {"cats": cats}}))
    assert [(n, x) for _, n, x in L["cats"]] == [("01", "Venta"), ("02", "Atención asistida"), ("03", "Soporte")]
    assert totales_compania(ind(L, "facilidad"))["202603"] == (2260, 1713)


def test_mes_nuevo_cruza_de_anio(tmp_path):
    meses = ["202611", "202612", "202701"]
    L = leer(libro(tmp_path, todas={"meses": meses}))
    assert L["periodos"] == meses


def test_meses_como_texto(tmp_path):
    L = leer(libro(tmp_path, todas={"mes_texto": True}))
    assert L["periodos"] == MESES


def test_bloques_corridos_y_sin_columna_nombre(tmp_path):
    L = leer(libro(tmp_path, **{"Satisfacción UMM": {"col0": 6, "con_nombre": False}}))
    assert fila(L, "satisfaccion", "UMM", "Satisfaccion UMM").val == fila(L, "satisfaccion", "UMC", "Satisfacción UMC").val


def test_texto_en_celda_y_positivos_mayores(tmp_path):
    def danar(wb, pos):
        p = pos["Facilidad Journeys UMM"]
        wb["Facilidad Journeys UMM"].cell(p["fila"]["Streaming"], p["col"]["202602"], "abc")
        wb["Facilidad Journeys UMM"].cell(p["fila"]["Compra fijo"], p["col"]["202603"] + 1, 999)
    L = leer(libro(tmp_path, danar))
    a = next(x for x in L["reg"].avisos(L["periodos"]) if "dato inválido" in x["t"])
    assert "Facilidad Journeys UMM!J9" in a["d"] and "texto «abc»" in a["d"]
    assert fila(L, "facilidad", "UMM", "Streaming").val["202602"] is None
    assert fila(L, "facilidad", "UMM", "01. Venta").val["202602"] == (120, 90)
    assert fila(L, "facilidad", "UMM", "Compra fijo").val["202603"] == (110, 999)
    assert any("más «Fácil» que encuestas" in t for t in titulos(L, "aviso"))


def test_categoria_escrita_y_formula_a_otra_hoja(tmp_path):
    def danar(wb, pos):
        p = pos["Facilidad Journeys UMC"]
        ws = wb["Facilidad Journeys UMC"]
        ws.cell(7, p["col"]["202601"], 500)
        ws.cell(7, p["col"]["202601"] + 1, 400)
        ws.cell(7, p["col"]["202602"], "='Facilidad Journeys UMM'!J7")
        ws.cell(7, p["col"]["202602"] + 1, "='Facilidad Journeys UMM'!K7")
    L = leer(libro(tmp_path, danar))
    venta = fila(L, "facilidad", "UMC", "01. Venta")
    assert venta.val["202601"] == (150, 120) and venta.val["202602"] == (180, 135)
    a = next(x for x in L["reg"].avisos(L["periodos"]) if "«01. Venta»: se suman sus estudios" in x["t"])
    assert "número escrito" in a["d"]                                  # ene trae valor guardado y difiere
    assert any("«01. Venta»: la celda no suma sola" in t or "se suman" in t for t in titulos(L))


def test_formula_que_deja_fuera_un_estudio(tmp_path):
    def excluir(wb, pos):
        p = pos["Satisfacción UMM"]
        for c in (p["col"]["202603"], p["col"]["202603"] + 1):
            wb["Satisfacción UMM"].cell(7, c, f"=SUM({letra(c)}8)")
    L = leer(libro(tmp_path, excluir))
    assert fila(L, "satisfaccion", "UMM", "01. Venta").val["202603"] == (110, 99)
    assert fila(L, "satisfaccion", "UMM", "Streaming").no_suma == {"202603"}
    assert any("«Streaming» no suma a «01. Venta»" in t for t in titulos(L, "aviso"))
    assert any("cambia de composición en mar-26" in t for t in titulos(L, "aviso"))


def test_total_sin_formula_se_encuentra_por_nombre(tmp_path):
    def escribir(wb, pos):
        p = pos["Facilidad Journeys UMC"]
        ws = wb["Facilidad Journeys UMC"]
        r = p["fila"]["total"]
        ws.cell(r, 3, "Total")
        for x, c in p["col"].items():
            ws.cell(r, c, 1)
            ws.cell(r, c + 1, 1)
    L = leer(libro(tmp_path, escribir))
    assert fila(L, "facilidad", "UMC", "Total").val["202601"] == (1150, 820)
    assert any("El total de UMC: se suman sus categorías" in t for t in titulos(L, "aviso"))


def test_fila_sin_nombre_con_datos(tmp_path):
    def sin_nombre(wb, pos):
        p = pos["Facilidad Journeys UMM"]
        ws = wb["Facilidad Journeys UMM"]
        ws.cell(p["fila"]["Streaming"], 3).value = None
    L = leer(libro(tmp_path, sin_nombre))
    assert any("tiene datos pero no tiene nombre" in t for t in titulos(L, "aviso"))
    assert fila(L, "facilidad", "UMM", "01. Venta").val["202601"] == (150, 120)


def test_par_de_hojas_nuevo_es_un_indicador_nuevo(tmp_path):
    def sumar(wb, pos):
        for seg in ("UMM", "UMC"):
            detalle(wb.create_sheet(f"Esfuerzo Journeys {seg}"), f"Esfuerzo {seg} (CEF)", "Bajo esfuerzo")
        wb.create_sheet("Notas sueltas")["A1"] = "hola"
    salidas = dict(salida_js=tmp_path / "datos.js", salida_html=tmp_path / "t.html", salida_csv=tmp_path / "c.csv",
                   ruta_estructura=None, plantilla=tmp_path / "no_hay.html")
    r = construir(libro(tmp_path, sumar), **salidas)
    nuevo = next(i for i in r["datos"]["indicadores"] if i["id"] == "esfuerzo")
    assert (nuevo["nombre"], nuevo["sigla"], nuevo["positivo"], nuevo["nuevo"]) == ("Esfuerzo", "CEF", "Bajo esfuerzo", True)
    assert nuevo["control"]["Compañía"][0] == [2300, 1640]
    assert any("Notas sueltas" in a["t"] for a in r["datos"]["calidad"])


def test_errores_que_detienen(tmp_path):
    with pytest.raises(ErrorCalidad, match="Satisfacción UMC"):
        leer(libro(tmp_path, faltan=("Satisfacción UMC",)))

    def sin_estudio(wb, pos):
        wb["Facilidad Journeys UMM"].cell(5, 3, "Journey")
    with pytest.raises(ErrorCalidad, match="Estudio"):
        leer(libro(tmp_path, sin_estudio, nombre="b.xlsx"))

    def mes_doble(wb, pos):
        ws = wb["Satisfacción UMC"]
        ws.cell(4, pos["Satisfacción UMC"]["col"]["202602"], datetime(2026, 1, 1))
    with pytest.raises(ErrorCalidad, match="dos veces"):
        leer(libro(tmp_path, mes_doble, nombre="c.xlsx"))

    with pytest.raises(ErrorCalidad, match="no se puede leer"):
        malo = tmp_path / "malo.xlsx"
        malo.write_text("no soy un excel")
        leer(malo)
