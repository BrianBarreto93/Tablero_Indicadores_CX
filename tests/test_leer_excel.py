"""Regresión contra una copia fija del consolidado (corte nov-26): cifras, reglas de suma y avisos esperados.

Se usa tests/fixtures/ y no Inputs/ para que la corrida de cada mes no rompa estas cifras.
"""
from pathlib import Path

import pytest

from etl import config
from etl.construir import armar, tabla_csv
from etl.leer_excel import compania, leer, totales_compania

FIJO = Path(__file__).parent / "fixtures" / "consolidado_nov26.xlsx"


@pytest.fixture(scope="module")
def L():
    return leer(FIJO)


def ind(L, i):
    return next(x for x in L["indicadores"] if x["id"] == i)


def total(L, i, seg):
    return next(f for f in ind(L, i)["_hojas"][seg].filas if f.tipo == "t").val


def fila(L, i, seg, texto):
    return next(f for f in ind(L, i)["_hojas"][seg].filas if f.texto.startswith(texto))


def avisos(L, i, seg=None):
    return [a for a in L["reg"].avisos(L["periodos"]) if a["i"] == i and (seg is None or a["s"] == seg)]


def busca(L, i, seg, titulo, celda=None, nivel="aviso"):
    hs = [a for a in avisos(L, i, seg) if titulo in a["t"] and a["n"] == nivel and (celda is None or celda in (a["x"] or ""))]
    assert hs, f"falta el aviso «{titulo}» ({i} {seg} {celda})"
    return hs[0]


@pytest.mark.parametrize("clave,esperado", list(config.OFICIAL.items()))
def test_cifras_oficiales(L, clave, esperado):
    i, seg, p = clave
    got = totales_compania(ind(L, i)).get(p) if seg == "Compañía" else total(L, i, seg).get(p)
    assert tuple(got) == esperado


def test_meses_y_categorias(L):
    assert L["periodos"] == [f"2026{m:02d}" for m in range(1, 12)]
    assert [(n, x) for _, n, x in L["cats"]] == [("01", "Venta"), ("02", "Migración"), ("03", "Visita"), ("04", "Soporte"),
                                                 ("05", "Factura y pago"), ("06", "Atención asistida"),
                                                 ("07", "Atención digital")]


def test_compania_es_umm_mas_umc(L):
    for i in L["indicadores"]:
        tc = totales_compania(i)
        for p in L["periodos"]:
            a, b = total(L, i["id"], "UMM").get(p), total(L, i["id"], "UMC").get(p)
            assert tc[p] == (a[0] + b[0], a[1] + b[1])


def test_categorias_suman_lo_que_dice_su_formula(L):
    soporte = fila(L, "satisfaccion", "UMM", "04. Soporte")
    hogar = fila(L, "satisfaccion", "UMM", "Funcionamiento del servicio Hogar")
    movil = fila(L, "satisfaccion", "UMM", "Funcionamiento del servicio Movil")
    assert soporte.val["202601"] == movil.val["202601"]                       # ene: solo Móvil (=SUM(F17))
    assert soporte.val["202611"] == (hogar.val["202611"][0] + movil.val["202611"][0],
                                     hogar.val["202611"][1] + movil.val["202611"][1])
    assert hogar.no_suma == {f"2026{m:02d}" for m in range(1, 11)}
    assert fila(L, "facilidad", "UMC", "02. Migración").val["202611"] == (51, 28)   # no los 972 / 738 de UMM
    assert fila(L, "facilidad", "UMC", "01. Venta").val["202606"] is None            # 750 / 664 escritos sin estudios
    assert fila(L, "satisfaccion", "UMM", "CJM fijo compra").val["202608"] == (78, 117)   # se deja como viene


def test_cada_error_del_excel_tiene_su_aviso(L):
    a = busca(L, "facilidad", "Compañía", "no cuadra con UMM + UMC")
    assert "feb-26" in a["t"] and "sep-26" in a["t"]
    a = busca(L, "satisfaccion", "Compañía", "no cuadra con UMM + UMC")
    assert "sep-26" in a["t"] and "Satisfacción Compañia!M12" in a["d"]
    busca(L, "satisfaccion", "UMM", "no suma a «04. Soporte»", "Satisfacción UMM!C16")
    assert "nov-26" in busca(L, "satisfaccion", "UMM", "«04. Soporte» cambia de composición")["t"]
    a = busca(L, "facilidad", "UMC", "«02. Migración»: se suman sus estudios", "Facilidad Journeys UMC!AK10")
    assert "972" in a["d"] and "51 / 28" in a["d"]
    for i in ("facilidad", "satisfaccion"):
        a = busca(L, i, "UMC", "«01. Venta»: se suman sus estudios", "!V7")
        assert "750 / 664" in a["d"] and "jun-26" in a["t"]
        busca(L, i, "UMC", "El total de UMC: el tablero no coincide con el Excel")
        busca(L, i, "UMM", "otra numeración de categorías")
    assert "AB8" in busca(L, "satisfaccion", "UMM", "más «Satisfecho» que encuestas", "Satisfacción UMM!C8")["d"]
    busca(L, "satisfaccion", "UMC", "«Operativo CAV» sin medición en nov-26")
    busca(L, "facilidad", "UMC", "hallazgo(s) en meses sin encuestas", nivel="info")


def test_conciliacion_mes_a_mes(L):
    conc = {x[0]: x for x in ind(L, "facilidad")["_conc"]}
    p, ht, hp, ct, cp, origen = conc["202605"]
    assert (ht, hp) == (602858, 465881) and (ct, cp) == (381791, 271668) and "número escrito" in origen
    assert conc["202601"][1:5] == [499270, 359218, 499270, 359218]


def test_datos_y_csv(L):
    d = armar(L, {"base": None, "items": []}, generado="x")
    f = next(i for i in d["indicadores"] if i["id"] == "facilidad")
    assert f["control"]["Compañía"][-1] == [393599, 292547]
    assert len(f["controlCat"]["Compañía"]) == 7
    for k in range(len(L["periodos"])):          # Compañía por categoría = suma de los segmentos
        for c in range(7):
            vs = [f["controlCat"][s][c][k] for s in ("UMM", "UMC") if f["controlCat"][s][c][k]]
            esperado = [sum(v[0] for v in vs), sum(v[1] for v in vs)] if vs else 0
            assert f["controlCat"]["Compañía"][c][k] == esperado
    assert not any("Humberto" in str(x) for x in f["filas"])
    texto = tabla_csv(L)
    assert texto.splitlines()[0].startswith("indicador;segmento;numero;categoria")
    assert "Facilidad;Compañía;;;Total;;;;2026-11-01;393599;292547;74,33;" in texto


def test_compania_une_estudios_homonimos(L):
    filas = compania(ind(L, "facilidad"), L["cats"])
    hogar = [r for r in filas if r["tipo"] == "e" and r["clave"] == "hogar entendimiento factura"]
    assert len(hogar) == 1 and hogar[0]["segs"] == ["UMM", "UMC"]
    assert hogar[0]["val"]["202611"] == (824 + 330, hogar[0]["val"]["202611"][1])
