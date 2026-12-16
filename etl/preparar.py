"""Revisa que el equipo tenga todo para actualizar el tablero e instala lo que falte. Solo usa la librería estándar de Python,
así que corre antes de instalar nada.

Lo llama Actualizar_Tablero.bat en cada corrida (tarda un segundo si ya está todo). También sirve a mano en cualquier equipo:
    python -m etl.preparar

Revisa, en orden:
  1. Python 3.10 o más nuevo.
  2. pip (si falta, lo instala con ensurepip).
  3. Las librerías de requirements.txt (si falta alguna o tiene otra versión, las instala; si la red de la empresa inspecciona
     el tráfico, reintenta con pypi.org como servidor de confianza; si hay proxy, usa HTTPS_PROXY).
  4. La plantilla compilada del tablero (no necesita Node).
  5. Que haya un Excel en Inputs/ (y avisa si parece abierto en Excel).
Sale con 0 si todo está listo y con 1 si algo no se pudo arreglar solo (el mensaje dice qué hacer).
"""
import re
import subprocess
import sys
from importlib import metadata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
REQ = RAIZ / "requirements.txt"
PLANTILLA = RAIZ / "tablero_react" / "compilado" / "tablero.html"
INPUTS = RAIZ / "Inputs"
CONFIANZA = ["--trusted-host", "pypi.org", "--trusted-host", "files.pythonhosted.org"]


def ok(t):
    print("  ok    " + t)


def falla(t):
    print("  FALTA " + t)


def requisitos():
    """[(nombre, versión exacta o None)] de requirements.txt."""
    out = []
    for linea in REQ.read_text(encoding="utf-8").splitlines():
        linea = linea.split("#")[0].strip()
        if not linea:
            continue
        m = re.match(r"([A-Za-z0-9_.\-]+)\s*(?:==\s*([^\s;]+))?", linea)
        if m:
            out.append((m.group(1), m.group(2)))
    return out


def faltantes():
    malas = []
    for nombre, version in requisitos():
        try:
            v = metadata.version(nombre)
        except metadata.PackageNotFoundError:
            malas.append(f"{nombre} (no está)")
            continue
        if version and v != version:
            malas.append(f"{nombre} {v} (se pide {version})")
    return malas


def pip(*args):
    return subprocess.run([sys.executable, "-m", "pip", *args, "--disable-pip-version-check"]).returncode


def asegurar_pip():
    try:
        import pip as _  # noqa: F401
        return True
    except ImportError:
        print("  Instalando pip...")
        return subprocess.run([sys.executable, "-m", "ensurepip", "--upgrade"]).returncode == 0


def main():
    print("Revisando el equipo...")
    listo = True

    if sys.version_info < (3, 10):
        falla(f"Python {sys.version.split()[0]}: se necesita 3.10 o más nuevo (borra la carpeta .venv-win y vuelve a correr "
              "Actualizar_Tablero.bat para que instale uno nuevo).")
        return 1
    ok(f"Python {sys.version.split()[0]}")

    malas = faltantes()
    if malas:
        print("  Faltan librerías: " + ", ".join(malas) + ". Instalando (solo esta vez)...")
        if not asegurar_pip():
            falla("pip no se pudo instalar.")
            return 1
        r = pip("install", "-r", str(REQ))
        if r:
            print("  Reintentando con pypi.org como servidor de confianza (redes que inspeccionan el tráfico)...")
            r = pip("install", "-r", str(REQ), *CONFIANZA)
        malas = faltantes()
        if r or malas:
            falla("No se pudieron instalar las librerías: " + ", ".join(malas or ["revisa el mensaje de arriba"]) + ".\n"
                  "        Revisa la conexión a internet. Si tu red usa proxy, antes de correr el .bat define\n"
                  "        HTTPS_PROXY (por ejemplo: set HTTPS_PROXY=http://usuario:clave@proxy:puerto) o pide a soporte\n"
                  "        que permita pypi.org y files.pythonhosted.org.")
            return 1
    ok("librerías: " + ", ".join(n for n, _ in requisitos()))

    if PLANTILLA.exists():
        ok("plantilla del tablero")
    else:
        falla(f"la plantilla {PLANTILLA.relative_to(RAIZ)}: vuelve a copiar la carpeta completa del proyecto.")
        listo = False

    INPUTS.mkdir(exist_ok=True)
    excels = sorted((p for p in INPUTS.glob("*.xlsx") if not p.name.startswith("~$")), key=lambda p: p.stat().st_mtime)
    if excels:
        ok(f"Excel: {excels[-1].name}")
        if (INPUTS / ("~$" + excels[-1].name[2:])).exists() or any(INPUTS.glob("~$*")):
            print("  aviso el Excel parece abierto: si la actualización falla, ciérralo y vuelve a correr.")
    else:
        falla(f"un Excel en {INPUTS}: copia ahí el consolidado del mes (.xlsx).")
        listo = False

    return 0 if listo else 1


if __name__ == "__main__":
    sys.exit(main())
