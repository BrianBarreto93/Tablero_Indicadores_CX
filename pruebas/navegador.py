"""Prueba del tablero en un navegador real (Playwright + Chromium) por file://, con el HTML copiado solo en una carpeta vacía.

Uso (Playwright vive en el venv de claro_agente_ai; Chromium necesita las librerías de ~/.local/pwlibs):
    LD_LIBRARY_PATH=$HOME/.local/pwlibs/usr/lib/x86_64-linux-gnu \
        /opt/apps/claro_agente_ai/.venv/bin/python pruebas/navegador.py [carpeta_de_capturas]

Revisa: sin errores de consola ni peticiones fuera del archivo; sin desplazamiento horizontal en 390, 1000, 1333, 1350 y 1440 px; a 1350×750 (Tableau) el titular y las tres tarjetas KPI
caben en la primera pantalla y la tendencia arranca en ella; tarjetas KPI con movimiento; línea que recorre el foco del recorrido;
el recorrido guiado aparece al entrar y se puede recorrer y saltar; teclas 1–2; selector de mes (como el de Recurrencia); segmento con color;
sin botones de descarga; etiquetas de datos en la tendencia; resumen al pasar el cursor por un % de la tabla; buscador «whatsapp» (filtra
y cambia los KPI); segmento; expandir todo; cajón de alertas; líneas por segmento; tema oscuro; movimiento reducido; y que
corre sin Array.prototype.at, String.prototype.replaceAll, flat, flatMap ni Object.fromEntries (Chromium viejo de Tableau).
Sale con 1 si algo falla. Las capturas quedan en la carpeta indicada para revisarlas a ojo.
"""
import shutil
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[1]
HTML = RAIZ / "tablero" / "Facilidad_Satisfaccion.html"
VIEJO = ("delete Array.prototype.at;delete String.prototype.replaceAll;delete Array.prototype.flat;"
         "delete Array.prototype.flatMap;delete Object.fromEntries;window.structuredClone=undefined;")

fallas: list[str] = []


def revisar(cond, texto):
    print(("  ok   " if cond else "  FALLA ") + texto)
    if not cond:
        fallas.append(texto)


def abrir(nav, url, ancho, alto, tema="light", guia=False, viejo=False, movimiento="no-preference", hash_=""):
    ctx = nav.new_context(viewport={"width": ancho, "height": alto}, reduced_motion=movimiento)
    pg = ctx.new_page()
    pg.errores, pg.externas = [], []
    pg.on("console", lambda m: pg.errores.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: pg.errores.append(str(e)))
    pg.on("request", lambda r: None if r.url.startswith(("file:", "data:", "blob:")) else pg.externas.append(r.url))
    init = f"localStorage.setItem('facilidad-sat-tema','{tema}');" + ("" if guia else "localStorage.setItem('facilidad-sat-guia','no');")
    pg.add_init_script("try{" + init + (VIEJO if viejo else "") + "}catch(e){}")
    pg.goto(url + hash_)
    pg.wait_for_selector(".hero", timeout=15000)
    pg.wait_for_timeout(600)
    return ctx, pg


def sin_scroll_h(pg, etq):
    w = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    revisar(w[0] <= w[1], f"{etq}: sin desplazamiento horizontal ({w[0]} ≤ {w[1]})")


def limpio(pg, etq):
    revisar(not pg.errores, f"{etq}: sin errores de consola {pg.errores[:3] if pg.errores else ''}")
    revisar(not pg.externas, f"{etq}: sin peticiones externas {pg.externas[:3] if pg.externas else ''}")


def kpi(pg, n):
    return pg.locator(".kpis .kpi").nth(n).locator(".v").inner_text().strip()


def main():
    salida = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.mkdtemp(prefix="capturas_facilidad_sat_"))
    salida.mkdir(parents=True, exist_ok=True)
    solo = Path(tempfile.mkdtemp(prefix="solo_facilidad_sat_"))            # carpeta vacía: el HTML no puede apoyarse en nada más
    shutil.copy(HTML, solo / HTML.name)
    url = (solo / HTML.name).as_uri()
    foto = lambda pg, nombre, todo=False: pg.screenshot(path=str(salida / nombre), full_page=todo)

    with sync_playwright() as p:
        nav = p.chromium.launch()

        print("1350×750 · claro · Tableau · recorrido guiado al entrar")
        ctx, pg = abrir(nav, url, 1350, 750, guia=True)
        revisar(pg.locator(".tour-carta").is_visible(), "el recorrido aparece al entrar")
        revisar(pg.locator(".tour-carta .recorre .rc-linea").count() == 1, "la tarjeta del recorrido lleva la línea que da la vuelta")
        sb = pg.evaluate("(() => { const c = document.querySelector('.tour-carta'); return [c.scrollWidth - c.clientWidth, c.scrollHeight - c.clientHeight, c.offsetWidth - c.clientWidth - 2]; })()")
        revisar(sb[0] <= 0 and sb[1] <= 0 and sb[2] <= 0, f"el tutorial no muestra barras de desplazamiento {sb}")
        foto(pg, "01_bienvenida_1350.png")
        pg.get_by_role("button", name="Empezar el recorrido").click()
        pg.wait_for_timeout(700)
        revisar(pg.locator(".tour-hueco").is_visible(), "paso 1 con foco sobre la pieza")
        revisar(pg.locator(".tour-hueco .recorre .rc-linea").count() == 1, "el foco lleva la línea que recorre el borde")
        o1 = pg.evaluate("getComputedStyle(document.querySelector('.tour-hueco .rc-linea')).strokeDashoffset")
        pg.wait_for_timeout(500)
        o2 = pg.evaluate("getComputedStyle(document.querySelector('.tour-hueco .rc-linea')).strokeDashoffset")
        revisar(o1 != o2, f"la línea se mueve ({o1} → {o2})")
        foto(pg, "02_paso1_vistas_1350.png")
        for k in range(2, 8):
            pg.keyboard.press("ArrowRight")
            pg.wait_for_timeout(650)
            if k in (4, 5, 7):
                foto(pg, f"03_paso{k}_1350.png")
        pg.keyboard.press("ArrowRight")
        pg.wait_for_timeout(400)
        revisar("Ya puedes explorar" in pg.locator(".tour-carta").inner_text(), "cierre del recorrido")
        pg.get_by_role("button", name="Empezar a usar el tablero").click()
        pg.wait_for_timeout(500)
        revisar(pg.locator(".tour").count() == 0, "el recorrido se cierra")
        pg.keyboard.press("?")
        pg.wait_for_timeout(400)
        revisar(pg.locator(".tour-carta").is_visible(), "la tecla ? lo vuelve a abrir")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(400)
        revisar(pg.locator(".tour").count() == 0, "Esc lo salta")
        pg.wait_for_timeout(1200)
        revisar(pg.locator(".cab-t p").inner_text() == "Dirección de experiencia a clientes", "subtítulo del banner")
        kp = pg.evaluate("document.querySelector('.kpis').getBoundingClientRect().bottom")
        y = pg.evaluate("document.querySelector('.p-tend').getBoundingClientRect().top")
        revisar(kp <= 750 and y < 700, f"1350×750: KPI completos (hasta {kp:.0f}) y la tendencia arranca en la primera pantalla (y = {y:.0f})")
        revisar(pg.locator(".kpis .kpi-brillo").count() == 3, "las tres tarjetas KPI llevan brillo y luz")
        pg.locator(".kpis .kpi").nth(1).hover()
        pg.wait_for_timeout(700)
        tr = pg.evaluate("getComputedStyle(document.querySelectorAll('.kpis .kpi')[1]).transform")
        revisar(tr not in ("none", ""), f"la tarjeta KPI se eleva e inclina al pasar ({tr[:40]})")
        foto(pg, "04_facilidad_1350.png")
        foto(pg, "05_facilidad_1350_completo.png", True)
        sin_scroll_h(pg, "1350")
        limpio(pg, "1350")
        ctx.close()

        print("1333×750 · Tableau con barra de desplazamiento")
        ctx, pg = abrir(nav, url, 1333, 750)
        pg.wait_for_timeout(900)
        foto(pg, "05b_facilidad_1333.png")
        sin_scroll_h(pg, "1333")
        limpio(pg, "1333")
        ctx.close()

        print("1000×800 · claro · Tableau Desktop")
        ctx, pg = abrir(nav, url, 1000, 800)
        y = pg.evaluate("document.querySelector('.p-tend').getBoundingClientRect().top")
        revisar(y < 800, f"el primer gráfico empieza en la primera pantalla (y = {y:.0f})")
        filas_barra = pg.evaluate("new Set([...document.querySelectorAll('.barra > *')].map(e => Math.round(e.getBoundingClientRect().bottom / 10))).size")
        revisar(filas_barra <= 2, f"filtros en dos filas como máximo ({filas_barra})")
        pg.wait_for_timeout(900)
        foto(pg, "06_facilidad_1000.png")
        revisar(pg.locator("[role=tab]").count() == 2, "el menú solo trae Facilidad y Satisfacción")
        revisar(pg.locator(".btn-dl").count() == 0, "sin botones de descarga")
        revisar(pg.locator(".pesas").count() == 0, "sin «Masivo frente a Corporativo»")
        revisar("fácil" not in pg.locator(".hero h2").inner_text().lower(), "el titular solo lleva el %")
        revisar("CES" not in pg.evaluate("document.body.innerText + document.title"), "no dice CES en la pantalla")
        n_etq = pg.locator(".tend .tm-v").count()
        revisar(n_etq >= 8, f"etiquetas de datos en la tendencia ({n_etq})")
        fondo = pg.evaluate("getComputedStyle(document.querySelector('.f-seg .seg-on')).backgroundColor")
        revisar(fondo in ("rgb(218, 41, 28)",), f"Compañía elegida en rojo ({fondo})")
        for tecla, vista in (("2", "satisfaccion"), ("1", "facilidad")):
            pg.keyboard.press(tecla)
            pg.wait_for_timeout(900)
            revisar(pg.locator(f"#t-{vista}").get_attribute("aria-selected") == "true" and pg.url.endswith("#" + vista), f"tecla {tecla} → #{vista}")
            anchos = pg.evaluate("[...document.querySelectorAll('.tend')].map(t => [t.clientWidth, +t.querySelector('svg').getAttribute('width')])")
            revisar(all(b <= a + 1 for a, b in anchos), f"{vista}: la tendencia no se sale de su panel {anchos}")
            if vista == "satisfaccion":
                pg.locator(".p-tend").scroll_into_view_if_needed()
                pg.wait_for_timeout(500)
                foto(pg, "07_satisfaccion_1000.png")
        # selector de mes
        pg.locator(".sel-mes").click()
        revisar(pg.locator(".pop-mes .pm-mes").count() == 12 and pg.locator(".pop-mes .pm-flecha").count() == 2,
                "selector de mes: un año con flechas y 12 meses")
        pg.get_by_role("button", name="Últimos 3").click()
        pg.wait_for_timeout(300)
        foto(pg, "08_selector_mes_1000.png")
        etq = pg.locator(".sel-mes .txt").inner_text()
        revisar("Sep" in etq and "Nov" in etq, f"Últimos 3 → «{etq}»")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(1200)
        revisar("sep" in pg.locator(".hero .paso").inner_text().lower(), "el encabezado toma los 3 meses")
        pg.locator(".sel-mes").click()
        pg.get_by_role("button", name="Último", exact=True).click()
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(1200)
        # buscador
        antes = kpi(pg, 0)
        pg.keyboard.press("Control+k")
        revisar(pg.evaluate("document.activeElement && document.activeElement.type") == "search", "Ctrl K lleva al buscador")
        pg.keyboard.type("whatsapp")
        pg.wait_for_selector("#bus-res li")
        foto(pg, "09_buscador_1000.png")
        n_res = pg.locator("#bus-res li[role=option]").count()
        revisar(n_res >= 2, f"«whatsapp» da {n_res} sugerencias")
        pg.keyboard.press("Enter")
        pg.wait_for_timeout(1400)
        despues = kpi(pg, 0)
        revisar(pg.locator(".pill.filtra").count() >= 1, "la cápsula de filtro se enciende")
        revisar(antes != despues, f"KPI Encuestas cambia ({antes} → {despues})")
        foto(pg, "10_whatsapp_1000.png", True)
        pg.get_by_role("button", name="Limpiar filtros").click()
        pg.wait_for_timeout(1200)
        revisar(kpi(pg, 0) == antes, "Limpiar filtros vuelve al total")
        # tabla
        n0 = pg.locator(".tj tbody tr").count()
        pg.get_by_role("button", name="Expandir todo").click()
        pg.wait_for_timeout(300)
        n1 = pg.locator(".tj tbody tr").count()
        revisar(n1 > n0, f"Expandir todo abre los tipos de estudio ({n0} → {n1} filas)")
        pg.locator(".tj tbody tr.tj-c").nth(3).click()
        pg.wait_for_timeout(1300)
        revisar(pg.locator(".chip-foco").count() == 1, "clic en una fila la lleva a la tendencia y al anillo")
        foto(pg, "11_tabla_expandida_1000.png", True)
        celda = pg.locator(".tj tbody tr.tj-t td.tj-pct")
        celda.hover()
        pg.wait_for_timeout(300)
        texto = pg.locator(".tip").inner_text() if pg.locator(".tip").count() else ""
        revisar("Encuestas" in texto and "Fácil y muy fácil" in texto, "el cursor sobre el % muestra %, encuestas y positivos")
        foto(pg, "11b_resumen_cursor_1000.png")
        revisar(pg.locator(".tj thead th", has_text="Encuestas").count() == 0, "la tabla ya no trae las columnas de encuestas")
        pg.get_by_role("button", name="Contraer todo").click()
        pg.keyboard.press("Escape")
        # alertas
        pg.locator(".kpi-al").click()
        pg.wait_for_timeout(700)
        revisar(pg.locator(".cajon").is_visible(), "la tarjeta Alertas abre el cajón")
        foto(pg, "12_alertas_1000.png")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(500)
        revisar(pg.locator(".cajon").count() == 0, "Esc cierra el cajón")
        # segmento y líneas por segmento
        pg.get_by_role("button", name="Por segmento").click()
        pg.wait_for_timeout(1300)
        revisar(pg.locator(".tend-ley button").count() == 3, "Por segmento dibuja Compañía, UMM y UMC")
        foto(pg, "13_por_segmento_1000.png")
        pg.locator(".f-seg button", has_text="UMC").click()
        pg.wait_for_timeout(1200)
        revisar("UMC" in pg.locator(".hero .paso").inner_text(), "segmento UMC")
        fondo = pg.evaluate("getComputedStyle(document.querySelector('.f-seg .seg-on')).backgroundColor")
        revisar(fondo == "rgb(184, 134, 11)", f"UMC elegida en dorado ({fondo})")
        foto(pg, "14_umc_1000.png")
        sin_scroll_h(pg, "1000")
        limpio(pg, "1000")
        ctx.close()

        print("1000×800 · oscuro")
        ctx, pg = abrir(nav, url, 1000, 800, tema="dark")
        pg.wait_for_timeout(900)
        foto(pg, "15_oscuro_facilidad_1000.png")
        pg.get_by_role("button", name="Expandir todo").click()
        pg.wait_for_timeout(300)
        foto(pg, "16_oscuro_completo_1000.png", True)
        pg.keyboard.press("2")
        pg.wait_for_timeout(1200)
        foto(pg, "17_oscuro_satisfaccion_1000.png")
        sin_scroll_h(pg, "oscuro")
        limpio(pg, "oscuro")
        ctx.close()

        print("390×844 · celular")
        ctx, pg = abrir(nav, url, 390, 844, guia=True)
        foto(pg, "18_celular_bienvenida.png")
        pg.get_by_role("button", name="Empezar el recorrido").click()
        pg.wait_for_timeout(700)
        foto(pg, "19_celular_paso1.png")
        pg.keyboard.press("ArrowRight")
        pg.keyboard.press("ArrowRight")
        pg.keyboard.press("ArrowRight")
        pg.wait_for_timeout(800)
        foto(pg, "20_celular_paso4.png")
        pg.get_by_role("button", name="Saltar").click()
        pg.wait_for_timeout(1200)
        foto(pg, "21_celular_completo.png", True)
        sin_scroll_h(pg, "390")
        pg.evaluate("window.scrollTo(0, 0)")
        pg.locator(".pill", has_text="Tipo de estudio").locator("button").click()
        pg.wait_for_timeout(300)
        r = pg.evaluate("(() => { const b = document.querySelector('.pop').getBoundingClientRect(); return [b.left, b.right, innerWidth]; })()")
        revisar(r[0] >= 0 and r[1] <= r[2], f"el desplegable cabe en la pantalla ({r[0]:.0f}–{r[1]:.0f} de {r[2]})")
        foto(pg, "22_celular_desplegable.png")
        limpio(pg, "390")
        ctx.close()

        print("1440×900 · movimiento reducido")
        ctx, pg = abrir(nav, url, 1440, 900, movimiento="reduce")
        foto(pg, "23_reducido_1440.png")
        sin_scroll_h(pg, "1440")
        limpio(pg, "reducido")
        ctx.close()

        print("1000×800 · sin .at / replaceAll / flat / fromEntries (Chromium viejo)")
        ctx, pg = abrir(nav, url, 1000, 800, viejo=True)
        for tecla in "21":
            pg.keyboard.press(tecla)
            pg.wait_for_timeout(500)
        pg.get_by_role("button", name="Expandir todo").click()
        pg.locator(".kpi-al").click()
        pg.wait_for_timeout(500)
        pg.keyboard.press("Escape")
        revisar(pg.locator(".hero").count() == 1, "dibuja sin las funciones nuevas")
        limpio(pg, "viejo")
        ctx.close()
        nav.close()

    print(f"\nCapturas en {salida}")
    if fallas:
        print(f"{len(fallas)} prueba(s) fallaron:")
        for f in fallas:
            print("  · " + f)
        sys.exit(1)
    print("Todo bien.")


if __name__ == "__main__":
    main()
