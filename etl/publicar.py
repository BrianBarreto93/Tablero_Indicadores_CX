"""Sube el tablero (un solo HTML) al host estático por SFTP LAN y verifica HTTP 200.

No publica si el Excel tiene errores de calidad (etl.construir ya no escribe en ese caso) ni si el HTML pide archivos de
fuera. Solo sale tablero/Facilidad_Satisfaccion.html (en el servidor, Indicadores/Tablero_indicadores.html): ni datos/ ni
.env salen del equipo.
Credenciales: .env del proyecto (ver .env.example) o, si no existe, el .env de claro_vista_360.

Uso: .venv/bin/python -m etl.publicar     (después de etl.actualizar)
URL: https://servidor.lan.qwertylab.dev/umm/Indicadores/Tablero_indicadores.html (carpeta y nombre pedidos el 2026-12-15)
"""
import json
import re
import ssl
import urllib.request
from pathlib import Path

from etl.config import RAIZ, SALIDA_HTML, SALIDA_JS

BASE = "/incoming/compartido/proyectos_HTML/estaticos/UMM/Indicadores"
REMOTO = "Tablero_indicadores.html"
URL = "https://servidor.lan.qwertylab.dev/umm/Indicadores/" + REMOTO
ENV = [RAIZ / ".env", Path("/opt/apps/claro_vista_360/.env")]


def revisar():
    js = SALIDA_JS.read_text(encoding="utf-8")
    datos = json.loads(js[js.index("window.DATOS=") + len("window.DATOS="):].rstrip().rstrip(";"))
    malos = [a["t"] for a in datos["calidad"] if a["n"] == "error"]
    if malos:
        raise SystemExit(f"No se publica: chequeos en error {malos}")
    html = SALIDA_HTML.read_text(encoding="utf-8")
    externos = [r for r in re.findall(r'(?:src|href)=["\']([^"\']+)', html) if not r.startswith(("data:", "#"))]
    if externos:
        raise SystemExit(f"No se publica: el HTML pide archivos de fuera {externos}")


def main():
    import paramiko
    from dotenv import dotenv_values

    revisar()
    env = next((p for p in ENV if p.exists()), None)
    if env is None:
        raise SystemExit("No hay .env con SFTP_HOST_LAN, SFTP_PORT_LAN, SFTP_USER_LAN y SFTP_PASS_LAN (ver .env.example).")
    e = dotenv_values(env)
    t = paramiko.Transport((e["SFTP_HOST_LAN"], int(e["SFTP_PORT_LAN"])))
    t.connect(username=e["SFTP_USER_LAN"], password=e["SFTP_PASS_LAN"])
    s = paramiko.SFTPClient.from_transport(t)
    try:
        try:
            s.stat(BASE)
        except IOError:
            s.mkdir(BASE)
        s.put(str(SALIDA_HTML), f"{BASE}/{REMOTO}")
        assert s.stat(f"{BASE}/{REMOTO}").st_size == SALIDA_HTML.stat().st_size
    finally:
        s.close()
        t.close()
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    cod = urllib.request.urlopen(URL, context=ctx, timeout=20).status
    print(f"{SALIDA_HTML.stat().st_size / 1024:.0f} KB subidos → {URL} (HTTP {cod})")


if __name__ == "__main__":
    main()
