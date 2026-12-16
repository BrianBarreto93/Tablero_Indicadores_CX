"""El HTML que sale a Avanza: un solo archivo, sin pedir nada de fuera y sin datos de personas."""
import json
import re

import pytest
from openpyxl import load_workbook

from etl import config

HTML = config.SALIDA_HTML


@pytest.fixture(scope="module")
def html():
    if not config.REACT_PLANTILLA.exists():
        pytest.fail("Falta tablero_react/compilado/tablero.html: corre `npm run build` en tablero_react.")
    assert HTML.exists(), "Falta el HTML: corre Actualizar_Tablero.bat (Windows) o python -m etl.actualizar"
    return HTML.read_text(encoding="utf-8")


def test_html_autocontenido(html):
    externos = [r for r in re.findall(r'(?:src|href)=["\']([^"\']+)', html) if not r.startswith(("data:", "#"))]
    assert not externos, externos
    assert "datos.js" not in html
    css = " ".join(re.findall(r"<style[^>]*>(.*?)</style>", html, re.S))     # el CSS embebido (fuente incluida)
    assert css, "no está el CSS embebido"
    assert not re.search(r"url\((?![\"']?(?:data:|#))", css), "CSS con url() externa"
    assert not re.search(r"@import", css)
    assert re.search(r"@font-face\{[^}]*url\([\"']?data:font/woff2", css), "la fuente no quedó adentro"


def test_datos_embebidos(html):
    m = re.search(r"window\.DATOS=(\{.*?\});\s*</script>", html, re.S)
    assert m, "no está window.DATOS"
    d = json.loads(m.group(1).replace("\\u003c", "<"))
    assert d["periodos"] and {i["id"] for i in d["indicadores"]} >= {"facilidad", "satisfaccion"}
    assert d["version"] == 1


def test_sin_datos_de_personas(html):
    assert not re.search(r"humberto", html, re.I)
    assert not re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", html), "correo en el HTML"
    excel = next(config.INPUTS.glob("*.xlsx"), None)
    if excel:                                        # el texto completo de «Fuente» se queda en el Excel
        wb = load_workbook(excel, read_only=True)
        for i in config.INDICADORES:
            for hoja in i["hojas"].values():
                g = list(wb[hoja].iter_rows(values_only=True))
                enc = next(r for r in g if r and "Estudio" in [str(x).strip() for x in r if x])
                c = [str(x).strip() if x else "" for x in enc].index("Fuente")
                for r in g:
                    v = r[c] if len(r) > c else None
                    if isinstance(v, str) and len(v.strip()) > 12 and v.strip() != "Fuente":
                        assert v.strip() not in html, f"fuente completa en el HTML: {v.strip()[:40]}"


def test_tamano_razonable(html):
    assert len(html.encode()) < 2_500_000


def test_sin_rastro_del_archivo_de_origen(html):
    """Nadie que abra el tablero debe ver que la fuente es un Excel: ni hojas, ni celdas, ni fórmulas (pedido 2026-12-16)."""
    m = re.search(r"window\.DATOS=(\{.*?\});\s*</script>", html, re.S)
    datos = m.group(1).replace("\\u003c", "<")
    assert not re.search(r"excel|xlsx|journeys|celda|f[óo]rmula", datos, re.I), "rastro del Excel en los datos del HTML"
    assert not re.search(r"![A-Z]{1,3}\d", datos), "referencia a celda en los datos del HTML"
    for i in config.INDICADORES:                      # nombres de hoja
        for hoja in i["hojas"].values():
            assert hoja.strip() not in datos, f"nombre de hoja en el HTML: {hoja}"
    texto = re.sub(r"<script>window\.DATOS=.*?</script>", "", html, flags=re.S)
    assert not re.search(r"\bExcel\b", texto), "la palabra Excel en el código del tablero"
