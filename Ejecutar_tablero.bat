@echo off
rem Corre el tablero a mano en Windows: toma el Excel mas reciente de Inputs\, arma el HTML, corre las pruebas y, si dices que si, lo publica.
rem Usa su propio Python en .venv-win (la .venv de la carpeta es la del servidor Linux y no se toca).
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY=.venv-win\Scripts\python.exe"
if exist "%PY%" goto :listo_python
echo Preparando Python por primera vez (.venv-win)...
where py >nul 2>nul && (py -3 -m venv .venv-win) || (python -m venv .venv-win)
if not exist "%PY%" (
  echo No se encontró Python 3. Instálalo desde python.org, marca "Add python.exe to PATH" y vuelve a abrir este archivo.
  pause
  exit /b 1
)
"%PY%" -m pip install --upgrade pip >nul
"%PY%" -m pip install -r requirements.txt
if errorlevel 1 (
  echo No se pudieron instalar las librerías: revisa la conexión a internet.
  pause
  exit /b 1
)

:listo_python
echo.
echo === 1. Actualizar el tablero con el Excel más reciente de Inputs\ ===
"%PY%" -m etl.actualizar
if errorlevel 2 (
  echo.
  echo El Excel tiene un error que impide leerlo: revisa el mensaje de arriba. No se escribió nada.
  pause
  exit /b 2
)
if errorlevel 1 (
  echo.
  echo Las pruebas fallaron: el tablero no se publica.
  pause
  exit /b 1
)

echo.
echo === 2. Publicar ===
choice /c SN /n /m "¿Publicar en el servidor, carpeta Indicadores, como Tablero_indicadores.html? [S/N] "
if errorlevel 2 goto :fin
"%PY%" -m etl.publicar
if errorlevel 1 (
  echo No se pudo publicar: revisa el archivo .env ^(ver .env.example^) y la conexión a la red interna.
  pause
  exit /b 1
)

:fin
echo.
echo Listo. El tablero está en tablero\Facilidad_Satisfaccion.html
pause
