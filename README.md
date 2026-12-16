# Facilidad y Satisfacción · Tablero de indicadores

Tablero mensual del consolidado de **Facilidad** y **Satisfacción (SAT)** de los estudios de masivo (UMM) y corporativo
(UMC). Tiene una vista por indicador con el % de encuestas fáciles o satisfechas por categoría y tipo de estudio, tendencia
con etiquetas de datos, anillo, tabla que se abre por categoría (el cursor sobre un % muestra encuestas y positivos), alertas
y un recorrido guiado que aparece al entrar. Es un solo HTML autocontenido
(`tablero/Facilidad_Satisfaccion.html`) para Avanza, hecho en React con el estilo de los tableros aprobados (cobranza, FWA
y CR UMM).

Publicado en https://servidor.lan.qwertylab.dev/umm/Indicadores/Tablero_indicadores.html (red interna, carpeta `Indicadores`).

## Para quien actualiza el tablero (Windows)
1. Copia la carpeta completa del proyecto a tu equipo (o clónala desde GitHub).
2. Cada mes, deja el consolidado nuevo (.xlsx) en la carpeta `Inputs\`. Se usa el más reciente: no hace falta borrar el anterior.
3. Doble clic en **`Actualizar_Tablero.bat`**.

Eso es todo. El `.bat` se encarga de lo demás:
- **Python**: si el equipo no tiene Python 3.10 o más nuevo, instala Python 3.12 solo para tu usuario, sin permisos de
  administrador (con `winget` y, si no está, con el instalador de python.org).
- **Librerías**: arma un Python propio de la carpeta (`.venv-win`) e instala lo que falte de `requirements.txt`. En cada
  corrida revisa de nuevo (`python -m etl.preparar`) y reinstala si falta algo. Si la red de la empresa inspecciona el tráfico,
  reintenta con pypi.org como servidor de confianza. Si hay proxy, antes de abrir el `.bat` define
  `set HTTPS_PROXY=http://usuario:clave@proxy:puerto`.
- **Carpeta copiada de otro equipo**: si `.venv-win` no funciona, la borra y la vuelve a crear.
- **Excel abierto**: avisa. Si la lectura falla, cierra el Excel y vuelve a correr.
- **Resultado**: abre `tablero\Facilidad_Satisfaccion.html`, un solo archivo (datos, diseño y fuente adentro) listo para
  compartir o subir a Avanza. Si el Excel trae un error que impide leerlo, no cambia nada y el mensaje dice la hoja y la celda.
- **Publicar en el servidor interno**: solo pregunta si existe un `.env` con las claves (ver `.env.example`).

No hace falta Node: la plantilla del tablero ya viene compilada en `tablero_react/compilado/`. Node solo se usa para cambiar
el diseño (ver abajo).

El tablero no muestra que la fuente es un Excel: el HTML no lleva hojas, celdas, fórmulas ni la conciliación (eso queda en
`tablero/datos.js` y en `Outputs/`, que no se comparten).

## Fuente
`Inputs/Facilidad y Satisfacción_2027.xlsx`. El ETL toma el .xlsx más reciente de `Inputs/` e ignora los temporales `~$`.
- Hojas de detalle: `Facilidad Journeys UMM`, `Facilidad Journeys UMC`, `Satisfacción UMM` y `Satisfacción UMC`.
- `Facilidad Compañia` y `Satisfacción Compañia` solo se usan para conciliar. Compañía = UMM + UMC, recalculado desde el
  detalle.
- Las hojas ocultas no se usan.

## Actualización mensual
```bash
# 1. Deja el consolidado del mes en Inputs/
.venv/bin/python -m etl.actualizar   # Excel → revisa calidad → tablero/ + Outputs/ → pytest → resumen
.venv/bin/python -m etl.publicar     # SFTP LAN → /umm/Indicadores/Tablero_indicadores.html y verifica HTTP 200
```
`etl.actualizar` termina con uno de estos códigos:
- **0**: listo.
- **1**: fallaron las pruebas. No publiques.
- **2**: el Excel tiene un error que impide leerlo. No se escribió nada y el mensaje dice la hoja y la celda.

El resumen de la corrida cuenta los avisos de calidad del Excel y las novedades desde la corrida anterior (el tablero ya
no los muestra). La corrida no necesita Node, porque la plantilla React ya compilada está en `tablero_react/compilado/`.

En Windows, doble clic en `Actualizar_Tablero.bat` (ver «Para quien actualiza el tablero»).

Para cambiar el diseño (Node en `~/.local/node/bin`):
```bash
cd tablero_react && npm install && npm run build && npm run check   # build también pega los datos al HTML final
```
Instalación de Python: `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`.

## Agregar indicadores, categorías, estudios o meses
Nada está fijo por celda: el lector busca por rótulo la fila «Estudio», los meses y el trío `# Total | # <positivo> | %`.
- **Estudio**: debajo de su categoría y dentro de la fórmula `=SUM(…)` de la categoría.
- **Categoría**: una fila numerada («08. Nombre») con sus estudios debajo, sumada en el total.
- **Mes**: llena sus columnas. Entra al tablero cuando algún estudio tiene encuestas.
- **Indicador**: dos hojas visibles `<Nombre> UMM` y `<Nombre> UMC` con la misma forma. La vista nueva aparece sola. Para
  darle sigla y rótulo propios, agrégalo a `INDICADORES` en `etl/config.py`.

## Fórmulas y reglas
- % = positivos ÷ encuestas válidas. Positivos son «Fácil» + «Muy fácil» o «Satisfecho» + «Muy satisfecho». Más alto =
  mejor.
- Compañía = UMM + UMC. Las categorías se unen por nombre y los estudios con el mismo nombre se suman.
- Cada categoría suma los estudios que incluye su fórmula. Si la celda es un número escrito o apunta a otra hoja o a otra
  columna, se suman sus propios estudios y se avisa. El total sigue la misma regla sobre las categorías.
- La numeración es única, de 01 a 07, por orden: Venta, Migración, Visita, Soporte, Factura y pago, Atención asistida y
  Atención digital.
- 0 / 0 o celda vacía = «sin medición», nunca 0 %. Menos de 30 encuestas = base baja: punto hueco y fuera de alertas.
- Alertas: comparan el último mes elegido con el anterior y exigen al menos 30 encuestas en los dos.

  | Nivel | Condición |
  |---|---|
  | Crítica | baja 3 pp o más, significativa (z ≥ 1,96) |
  | Alta | baja 1,5 pp o más, significativa |
  | Mejora | sube 1,5 pp o más, significativa |
  | Seguimiento | se mueve 3 pp o más sin ser significativa, el volumen cambia 50 % o más, o cambia lo que suma la fila |

  Los umbrales están en `etl/config.py`.
- No hay metas.

## Lo que el tablero corrige del Excel
Cada corrección queda como aviso con su celda en los datos del tablero.
- `Facilidad Compañia` de feb a sep 2026 no es UMM + UMC, y `Satisfacción Compañia` sep trae el dato de Facilidad.
- Facilidad UMC «Migración» nov apunta a UMM (`'Facilidad Journeys UMM'!AK12`). Queda en 17.799 / 13.196; el Excel trae
  18.720 / 13.906.
- UMC «Venta» jun-26 tiene 750 / 664 escritos sin estudios debajo, y no entran.
- Satisfacción UMM «Soporte» suma solo Móvil de ene a oct y Móvil + Hogar desde nov. Se respeta, con aviso de cambio de
  composición.
- Satisfacción UMM `AA8` (ago-26) tiene 117 satisfechos sobre 78 encuestas. Se deja como viene, con aviso.

## Pruebas
```bash
.venv/bin/python -m pytest -q        # 30 pruebas: cifras de regresión, avisos esperados, libros sintéticos, HTML autocontenido
cd tablero_react && npm run check    # logica.js reproduce las cifras del ETL (462 por categoría + 6 oficiales)
LD_LIBRARY_PATH=$HOME/.local/pwlibs/usr/lib/x86_64-linux-gnu \
  /opt/apps/claro_agente_ai/.venv/bin/python pruebas/navegador.py /ruta/capturas
```
`navegador.py` copia el HTML solo a una carpeta vacía y lo abre por `file://`. Lo prueba en claro, oscuro, 1350×750 (Tableau),
1000×800 (Tableau), 390 px, con movimiento reducido y en un Chromium viejo. Comprueba que no haya errores, peticiones
externas ni desplazamiento horizontal.

## Supuestos sin confirmar
- Segmentos «Compañía», «UMM · Masivo» y «UMC · Corporativo».
- Un mes entra si al menos un estudio tiene encuestas. Jun-27, que solo tiene el 750 escrito, no aparece.
- Umbrales de alerta y de base baja (30 encuestas).
- La columna «Fuente» del Excel puede traer nombres de personas. El HTML muestra solo Qualtrics, Telefónico o Tablero
  interno; el CSV de `Outputs/` la deja como viene.

`.env` (no va a git): ver `.env.example`. Si no existe, `etl.publicar` usa el de `claro_vista_360`.
