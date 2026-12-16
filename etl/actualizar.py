"""Corrida mensual en un comando: Excel más reciente de Inputs/ → construir → pruebas → resumen.

Uso: .venv/bin/python -m etl.actualizar [ruta.xlsx]
Salida: 0 listo · 1 las pruebas fallan (no publicar) · 2 error de calidad en el Excel (no se escribió nada)
No necesita Node: la plantilla del tablero ya está compilada en tablero_react/compilado/.
"""
import subprocess
import sys

from etl import config
from etl.calidad import ErrorCalidad
from etl.construir import construir, log, resumen


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    try:
        r = construir(argv[0] if argv else None)
    except ErrorCalidad as e:
        log(f"ERROR de calidad: {e}\nNo se escribió nada: corrige el Excel y vuelve a correr.")
        return 2
    print(resumen(r))
    if r["html"] is None:
        log("Falta la plantilla compilada: en tablero_react corre `npm install && npm run build` una vez.")
        return 1
    p = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", str(config.RAIZ / "tests")],
                       cwd=config.RAIZ)
    if p.returncode:
        log("Las pruebas fallaron: revisa antes de publicar.")
        return 1
    print("Listo. Para publicar: .venv/bin/python -m etl.publicar")
    return 0


if __name__ == "__main__":
    sys.exit(main())
