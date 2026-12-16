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
    assert HTML.exists(), "Falta el HTML: corre .venv/bin/python -m etl.construir"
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
