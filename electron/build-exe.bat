@echo off
chcp 65001 >nul
echo ======================================================
echo   Alimar RedCAD — Generador de instalador Windows .exe
echo ======================================================
echo.

cd /d "%~dp0.."

echo [1/4] Instalando dependencias de la aplicacion web...
call npm install
if errorlevel 1 goto :error

echo.
echo [2/4] Compilando aplicacion web (Vite)...
call npm run build
if errorlevel 1 goto :error

echo.
echo [3/4] Instalando Electron y Electron Builder...
cd /d "%~dp0"
call npm install
if errorlevel 1 goto :error

echo.
echo [4/4] Generando instalador y version portable (.exe)...
call npm run dist:win
if errorlevel 1 goto :error

echo.
echo ======================================================
echo   Listo! Revisa la carpeta "release\" en el proyecto:
echo   - Instalador NSIS: Alimar-RedCAD-1.0.0-x64.exe
echo   - Portable sin instalar: Alimar-RedCAD-Portable-1.0.0.exe
echo ======================================================
pause
exit /b 0

:error
echo.
echo [ERROR] Ocurrio un problema durante la compilacion.
pause
exit /b 1
