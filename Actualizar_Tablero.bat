@echo off
rem ==========================================================================================================
rem  Actualizar_Tablero.bat - doble clic para actualizar el tablero de Facilidad y Satisfacción.
rem  1. Revisa el equipo: si falta Python lo instala (solo para tu usuario, sin permisos de administrador) y si faltan
rem     librerías las instala. Todo queda dentro de esta carpeta, en .venv-win, y no toca otros programas.
rem  2. Toma el Excel más reciente de la carpeta Inputs\, arma el tablero y corre las pruebas.
rem  3. Abre el tablero: tablero\Facilidad_Satisfaccion.html, un solo archivo listo para compartir o subir a Avanza.
rem  4. Si existe el archivo .env con las claves del servidor, pregunta si lo publica.
rem ==========================================================================================================
chcp 65001 >nul
setlocal EnableExtensions
rem pushd (no cd): también funciona si la carpeta está en una unidad de red \\servidor\carpeta
pushd "%~dp0"
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
set "PIP_DISABLE_PIP_VERSION_CHECK=1"
title Actualizar tablero - Facilidad y Satisfaccion
set "VENV=.venv-win"
set "PY=%VENV%\Scripts\python.exe"
set "HTML=tablero\Facilidad_Satisfaccion.html"

echo.
echo  ==============================================================
echo    Tablero Facilidad y Satisfacción - actualización
echo  ==============================================================
echo.

rem ---------- 1. Python propio de la carpeta (.venv-win) ----------
if exist "%PY%" (
  "%PY%" -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul && goto :librerias
  echo El Python de esta carpeta no funciona ^(se copió de otro equipo o es muy viejo^): se vuelve a crear.
  rmdir /s /q "%VENV%"
)

call :buscar_python
if not defined BASE (
  echo No hay Python 3.10 o más nuevo en este equipo. Se instala ahora; puede tardar unos minutos...
  call :instalar_python
  call :buscar_python
)
if not defined BASE (
  echo.
  echo No se pudo instalar Python automáticamente.
  echo Instálalo a mano desde https://www.python.org/downloads/ ^(marca "Add python.exe to PATH"^)
  echo y vuelve a abrir este archivo.
  goto :error
)
echo Preparando Python para esta carpeta ^(solo la primera vez^)...
%BASE% -m venv "%VENV%"
if not exist "%PY%" (
  echo No se pudo crear el entorno de Python en "%CD%\%VENV%". Revisa que la carpeta no sea de solo lectura.
  goto :error
)

:librerias
rem ---------- 2. Librerías, plantilla y Excel (instala lo que falte) ----------
"%PY%" -m etl.preparar
if errorlevel 1 goto :error

rem ---------- 3. Actualizar ----------
echo.
echo === Actualizando con el Excel más reciente de Inputs\ ===
"%PY%" -m etl.actualizar
set "RC=%ERRORLEVEL%"
if "%RC%"=="2" (
  echo.
  echo El Excel tiene un error que impide leerlo: el mensaje de arriba dice la hoja y la celda.
  echo No se cambió nada. Corrige el Excel y vuelve a abrir este archivo.
  goto :error
)
if not "%RC%"=="0" (
  echo.
  echo Las pruebas fallaron: el tablero se generó, pero no lo compartas sin revisar el mensaje de arriba.
  goto :error
)

echo.
echo Listo. El tablero quedó en:
echo   %CD%\%HTML%
start "" "%HTML%"

rem ---------- 4. Publicar ^(solo si hay claves del servidor^) ----------
if not exist ".env" goto :fin
echo.
choice /c SN /n /m "¿Publicar en el servidor interno, carpeta Indicadores? [S/N] "
if errorlevel 2 goto :fin
"%PY%" -m etl.publicar
if errorlevel 1 (
  echo No se pudo publicar: revisa el archivo .env ^(ver .env.example^) y la conexión a la red interna.
  goto :error
)

:fin
echo.
pause
exit /b 0

:error
echo.
pause
exit /b 1

rem ---------- Busca Python 3.10+ ^(lanzador py, python del PATH o el que se acaba de instalar^) ----------
:buscar_python
set "BASE="
for %%C in ("py -3.13" "py -3.12" "py -3.11" "py -3.10" "py -3" "python" "python3") do (
  if not defined BASE (
    %%~C -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul && set "BASE=%%~C"
  )
)
for %%V in (313 312 311 310) do (
  if not defined BASE if exist "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" set BASE="%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe"
)
exit /b 0

rem ---------- Instala Python 3.12 para el usuario: winget y, si no hay, el instalador de python.org ----------
:instalar_python
where winget >nul 2>nul
if not errorlevel 1 (
  winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
  if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" exit /b 0
)
set "INST=%TEMP%\python-3.12.8-amd64.exe"
echo Descargando Python 3.12 de python.org...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri 'https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe' -OutFile $env:INST"
if not exist "%INST%" exit /b 1
echo Instalando Python 3.12 ^(solo para tu usuario^)...
"%INST%" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1 Include_test=0
del "%INST%" >nul 2>nul
exit /b 0
