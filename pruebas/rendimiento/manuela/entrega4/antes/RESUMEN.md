# Resultados preliminares — Pruebas de rendimiento de Manuela (MP-01 a MP-11)

- Fecha: 2026-12-10 22:15
- Host (API Gateway): `http://localhost:8000`
- Herramienta: Locust (`pruebas/rendimiento/manuela/locustfile.py`)
- Criterio de aceptación (RNF06): p95 < 2000 ms y errores < 1 %

| ID | Endpoint / clase | Escenario | Usuarios | Peticiones | Error % | Promedio (ms) | p50 (ms) | p95 (ms) | Máx (ms) | Throughput (req/s) | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| MP-08 | Login | Carga pico | 100 | 1250 | 0.00% | 2997 | 4100 | 4900 | 6862 | 19.9 | NO CUMPLE |
| MP-11 | Dashboard | Estrés | 200 | 1916 | 0.00% | 4089 | 5000 | 8100 | 8722 | 20.2 | Quiebre ≈ 90 usuarios |

## Lectura de resultados

- **MP-08** (Todos los empleados entran a la vez): p95 de 4900 ms con 0.00% de errores → no cumple el criterio.
- **MP-11** (Efecto de la carga en los servicios consultados): se mantuvo dentro del criterio hasta ~87 usuarios concurrentes y lo incumplió con ~90; throughput máximo observado: 24 req/s.
