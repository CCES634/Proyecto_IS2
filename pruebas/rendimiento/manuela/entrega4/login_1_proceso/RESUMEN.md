# Resultados preliminares — Pruebas de rendimiento de Manuela (MP-01 a MP-11)

- Fecha: 2026-12-10 22:21
- Host (API Gateway): `http://localhost:8000`
- Herramienta: Locust (`pruebas/rendimiento/manuela/locustfile.py`)
- Criterio de aceptación (RNF06): p95 < 2000 ms y errores < 1 %

| ID | Endpoint / clase | Escenario | Usuarios | Peticiones | Error % | Promedio (ms) | p50 (ms) | p95 (ms) | Máx (ms) | Throughput (req/s) | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| MP-08 | Login | Carga pico | 100 | 1280 | 0.00% | 2845 | 2700 | 4500 | 6292 | 20.3 | NO CUMPLE |

## Lectura de resultados

- **MP-08** (Todos los empleados entran a la vez): p95 de 4500 ms con 0.00% de errores → no cumple el criterio.
