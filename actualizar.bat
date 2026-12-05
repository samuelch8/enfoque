@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==== Enfoque: aplicar actualizacion ====
echo [1/3] Ejecutando pruebas automaticas
call npm test || goto :err
echo [2/3] Recargando fotos del portafolio (originales, sin marca de agua)
call npm run import:fotos -- --reemplazar || goto :err
echo [3/3] Iniciando servidor en http://localhost:3000
start "" http://localhost:3000
call npm start
goto :fin
:err
echo.
echo *** Algo fallo. Copia el mensaje de error de arriba y mandaselo a Claude. ***
:fin
pause
