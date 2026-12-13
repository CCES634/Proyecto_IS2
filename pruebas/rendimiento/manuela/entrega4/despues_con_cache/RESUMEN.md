# Resultados preliminares — Pruebas de rendimiento de Manuela (MP-01 a MP-11)

- Fecha: 2026-12-10 22:19
- Host (API Gateway): `http://localhost:8000`
- Herramienta: Locust (`pruebas/rendimiento/manuela/locustfile.py`)
- Criterio de aceptación (RNF06): p95 < 2000 ms y errores < 1 %

| ID | Endpoint / clase | Escenario | Usuarios | Peticiones | Error % | Promedio (ms) | p50 (ms) | p95 (ms) | Máx (ms) | Throughput (req/s) | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| MP-11 | Dashboard | Estrés | 200 | 5818 | 0.00% | 5 | 5 | 9 | 42 | 64.6 | Sin quiebre hasta 200 usuarios |

## Lectura de resultados

- **MP-11** (Efecto de la carga en los servicios consultados): cumplió el criterio durante toda la rampa (hasta 200 usuarios); throughput máximo observado: 102 req/s.
