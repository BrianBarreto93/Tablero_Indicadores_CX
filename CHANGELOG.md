# Cambios

## v1.5 · 2026-12-16
- La línea del recorrido guiado va más lenta (una vuelta y un cambio rojo ↔ negro cada 7 s).
- Tendencia: las encuestas pasan a barras al fondo, detrás de las líneas, con escala propia (el mes con menos encuestas al
  25 % del alto de las barras, el de más al 100 %) y la cifra real en cada barra; antes, desde 0 en una franja de 40 px, no se
  veía en qué meses subían o bajaban. Las etiquetas de la línea quedan al frente.
- Todos los % y pp con dos decimales (titular, KPI, anillo, tendencia, tabla, peso, alertas, buscador y umbrales).

## v1.4.1 · 2026-12-16
- El tutorial ya no muestra barras de desplazamiento: la línea que lo recorre se medía con el borde y quedaba 2 px más
  grande que la tarjeta. Si la tarjeta no cabe (pantallas muy bajas) se desplaza igual, sin barra visible.

## v1.4 · 2026-12-16
- Tarjetas KPI con movimiento en todos los indicadores: entran escalonadas, se elevan e inclinan un poco hacia el cursor, una
  luz suave sigue al cursor, un brillo las cruza cada vez que cambia el corte y el último punto del minigráfico late. Quietas
  con movimiento reducido.
- Recorrido guiado: una línea que da la vuelta a la pieza enfocada y a la tarjeta del recorrido, pasando de rojo a negro.
- Ajustado a Tableau 1350 × 750: encabezado y tarjetas más compactos (titular, KPI y arranque de la tendencia en la primera
  pantalla); la nota «Compañía = UMM + UMC» sube a la esquina del encabezado.
- Subtítulo del banner: «Dirección de experiencia a clientes».
- Limpieza: fuera las pesas, la leyenda suelta, el CSV, iconos y estilos de las vistas Calidad/Guía y de descargas que ya no
  existían; el cierre del recorrido ya no remite a la vista Guía.

## v1.3.1 · 2026-12-16
- Minigráficos de los KPI, la tabla y las alertas con el trazo completo y el punto final redondo: se dibujan al tamaño real
  (antes se estiraban y la animación cortaba la línea a la mitad).

## v1.3 · 2026-12-16
- `Actualizar_Tablero.bat` reemplaza a `Ejecutar_tablero.bat`. Instala Python si falta (solo para el usuario), arma
  `.venv-win`, instala las librerías que falten (`etl/preparar.py`, con reintento para redes con inspección y soporte de
  proxy), rehace el entorno si la carpeta viene de otro equipo, revisa la plantilla y el Excel, actualiza, corre las pruebas y
  abre el tablero. Funciona también desde una unidad de red.
- El HTML no deja ver que la fuente es un Excel: salen hojas, celdas, fórmulas, conciliación y el bloque de calidad. El
  resumen al pasar el cursor por un % queda en %, encuestas y positivos. Hay una prueba que falla si vuelve a aparecer.
- Peso con botón para ordenar de mayor a menor o al revés, en lugar del icono de ayuda.
- Anillo con órbita: un cometa que gira sin parar alrededor (quieto con movimiento reducido).
- Ninguna cifra con más de dos decimales (tope en `formato.js`).

## v1.2 · 2026-12-16
- Mes como el del tablero de Recurrencia: un año con flechas, rejilla de 12 meses, atajos Último · Últimos 3 · año · Todo.
- Arreglada la línea roja que cruzaba las tarjetas: era el borde de la ola del anillo, que se pintaba fuera de su cuadro.
- Sin las marcas «corregido» y «cambia» en la tabla. Filas de estudios abiertas en un tono más oscuro. Fondo blanco como el
  banner.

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
