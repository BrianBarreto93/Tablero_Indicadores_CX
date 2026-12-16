# Cambios

## v1.1 · 2026-12-15
- Menú solo con Facilidad y Satisfacción: salen las vistas Calidad de datos y Guía (el recorrido guiado sigue en **?**).
- Mes con el aspecto del CR UMM (rótulo arriba y caja con flecha). Segmento elegido en su color: Compañía rojo, UMM azul, UMC
  dorado (antes la píldora no se veía).
- Sin botones de descarga (CSV del tablero y de alertas). Sin «Masivo frente a Corporativo».
- «CES» pasa a «Facilidad» en todo el tablero y en el nombre de la carpeta (`claro_tablero_indicadores_Facilidad_SAT`).
- Tendencia con etiqueta de datos en cada mes. El titular solo lleva el %.
- Tabla sin columnas de encuestas y positivos: el cursor sobre un % muestra % del indicador, encuestas y positivos de ese mes.
- La tendencia ya no puede dibujarse fuera de su panel y la barra de filtros va sin línea inferior (línea extraña reportada en
  Satisfacción).
- `Ejecutar_tablero.bat` para correrlo a mano en Windows. Publicado en `/umm/Indicadores/Tablero_indicadores.html`.

## v1 · 2026-12-15
- Tablero nuevo en React (Vite + motion, un solo HTML de unos 500 KB) con las vistas Facilidad, Satisfacción, Calidad de
  datos y Guía.
- Recorrido guiado de 7 pasos al entrar. Tiene la casilla «No mostrar al entrar» y se vuelve a ver con el botón **?** o la
  tecla **?**.
- Filtros: mes como en el CR UMM (Ctrl/Mayús suma meses), segmento Compañía · UMM · UMC, categoría, tipo de estudio y
  buscador (Ctrl K) que filtra y resalta la fila.
- Indicadores clave: Encuestas, Fácil y muy fácil / Satisfecho y muy satisfecho (con UMM y UMC debajo) y Alertas. Alertas
  abre un cajón con pestañas, reglas y CSV.
- Gráficos:
  - tendencia mensual (Total / Por segmento) con barras de volumen;
  - anillo líquido con el % de la selección o de la fila elegida;
  - tabla por categoría y tipo de estudio con +/−, orden y semáforo;
  - Masivo frente a Corporativo por categoría.
- ETL genérico con openpyxl:
  - lee fórmulas y valores y calcula Compañía = UMM + UMC;
  - corrige las categorías rotas y avisa;
  - descubre indicadores nuevos (par de hojas UMM/UMC) y compara la estructura con la corrida anterior;
  - deja un CSV largo en `Outputs/`.
- Nov-26, Compañía:
  - Facilidad 74,3 % (292.547 / 393.599, +1,2 pp).
  - Satisfacción 87,1 % (433.110 / 497.077, −0,2 pp).
  - 16 avisos de calidad en el Excel.
- Decisiones del 2026-12-15: Compañía = UMM + UMC; seguir las fórmulas y corregir lo roto; sin metas; numeración única
  01–07.
