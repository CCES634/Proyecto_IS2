@echo off
REM Levanta el sistema SIN Docker (solo para practicar/demo local). Usa SQLite en lugar de MySQL.
cd /d %~dp0..
echo Instalando dependencias (solo la primera vez tarda)...
python -m pip install -q -r servicios\usuarios\requirements.txt -r servicios\inventario\requirements.txt -r servicios\notificaciones\requirements.txt
if errorlevel 1 (echo ERROR instalando dependencias. Revisa que Python este instalado. & pause & exit /b)

start "usuarios :5001"   cmd /k "cd servicios\usuarios && python -m flask --app wsgi run -p 5001"
timeout /t 4 >nul
start "catalogo :5002"   cmd /k "cd servicios\catalogo && python -m flask --app wsgi run -p 5002"
timeout /t 4 >nul
start "inventario :5003" cmd /k "cd servicios\inventario && python -m flask --app wsgi run -p 5003"
timeout /t 4 >nul
start "compras :5004"    cmd /k "cd servicios\compras && python -m flask --app wsgi run -p 5004"
start "reportes :5005"   cmd /k "cd servicios\reportes && python -m flask --app wsgi run -p 5005"
start "notificaciones :5006" cmd /k "cd servicios\notificaciones && python -m flask --app wsgi run -p 5006"
start "gateway :8000"    cmd /k "cd servicios\gateway && python -m flask --app gateway run -p 8000"
start "interfaz :8080"   cmd /k "python interfaz\vista_previa.py --gateway http://localhost:8000 --puerto 8080"
timeout /t 6 >nul
echo.
echo Interfaz: http://127.0.0.1:8080   API: http://localhost:8000   (Swagger: http://localhost:8000/api/catalogo/docs/)
echo Ejecutando la demo...
python pruebas\flujo_demo.py
pause
