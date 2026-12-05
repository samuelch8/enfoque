@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==== Enfoque: instalacion e inicio ====
where node >nul 2>nul || (echo No encuentro Node.js. Instalalo desde nodejs.org & pause & exit /b 1)
if exist .env goto :tieneenv
copy .env.example .env >nul
echo.
set /p SAPW=Escribe la contrasena del usuario sa de SQL Server: 
set /p INST=Nombre de instancia (ENTER si no usas; ej. SQLEXPRESS): 
for /f %%i in ('node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"') do set JWT=%%i
powershell -NoProfile -Command "$l = Get-Content .env | ForEach-Object { if ($_ -like 'DB_PASSWORD=*') { 'DB_PASSWORD=' + $env:SAPW } elseif ($_ -like 'JWT_SECRET=*') { 'JWT_SECRET=' + $env:JWT } elseif ($env:INST -and $_ -like 'DB_INSTANCE=*') { 'DB_INSTANCE=' + $env:INST } elseif ($env:INST -and $_ -like 'DB_PORT=*') { 'DB_PORT=' } else { $_ } }; [IO.File]::WriteAllLines((Join-Path (Get-Location) '.env'), $l)"
:tieneenv
echo.
echo [1/5] npm install
call npm install || goto :err
echo [2/5] Creando base de datos
call npm run setup-db || goto :err
echo [3/5] Creando administrador
call npm run seed || goto :err
echo [4/5] Importando fotos de Felix
call npm run import:fotos || goto :err
echo [5/5] Iniciando servidor en http://localhost:3000
start "" http://localhost:3000
call npm start
goto :fin
:err
echo.
echo *** Algo fallo. Copia el mensaje de error de arriba y mandaselo a Claude. ***
:fin
pause
