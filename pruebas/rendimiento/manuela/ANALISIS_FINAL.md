# Resultados finales — Pruebas de Manuela (MP-01 a MP-15) · Entrega 4

Servicios a cargo: **Catálogo, Usuarios y Autenticación, Reportes y Alertas**, y las pruebas E2E sobre la **interfaz web**.
Criterio de aceptación (RNF06, Entrega 2): **p95 < 2 s y menos de 1 % de errores**.

> **p95:** tiempo dentro del cual responde el 95 % de las peticiones. Es más exigente que el promedio porque no
> esconde a los usuarios que esperaron más.
> **Throughput:** peticiones atendidas por segundo.

## 1. Resumen de las 15 pruebas

| ID | Qué se prueba | Herramienta | Escenario | Resultado |
|---|---|---|---|---|
| MP-01 | Búsqueda de productos | Locust | Normal (20 usuarios) | Cumple · p95 22 ms |
| MP-02 | Búsqueda de productos | Locust | Pico (200) | Cumple · p95 69 ms |
| MP-03 | Repuestos compatibles por moto | Locust | Normal (20) | Cumple · p95 23 ms |
| MP-04 | Repuestos compatibles por moto | Locust | Estrés (rampa a 400) | Sin quiebre hasta 400 · satura en ~170 req/s |
| MP-05 | Registro de productos con validación | Locust | Normal (10) | Cumple · p95 21 ms |
| MP-06 | Consulta de productos por lote | Locust | Capacidad (rampa a 300) | Sin quiebre hasta 300 |
| MP-07 | Inicio de sesión | Locust | Normal (10) | Cumple · p95 160 ms |
| MP-08 | Inicio de sesión | Locust | Pico (100 a la vez) | **No cumple** · p95 4.9 s (límite de CPU, ver §3) |
| MP-09 | Inicio de sesión | Locust | Estrés (rampa a 300) | Quiebre ≈ 88 usuarios · máx. ~23 logins/s |
| MP-10 | Alertas de stock bajo | Locust | Normal (20) | Cumple · p95 66 ms |
| MP-11 | Dashboard | Locust | Estrés (rampa a 200) | **Antes:** quiebre ≈ 90 usuarios · **Después:** cumple con 200, p95 9 ms (§2) |
| MP-12 | Login y opciones por rol | Cypress | E2E | 4 casos correctos |
| MP-13 | Registro de repuesto: confirmación y errores | Cypress | E2E | 4 casos correctos |
| MP-14 | Búsqueda de repuestos por moto y categoría | Cypress | E2E | 3 casos correctos |
| MP-15 | Alertas en el panel de inventario | Cypress | E2E | 2 casos correctos |

MP-01 a MP-11: detalle en [`resultados/RESUMEN.md`](resultados/RESUMEN.md) (Entrega 3) y [`entrega4/`](entrega4/).
MP-12 a MP-15: código en [`pruebas/e2e/`](../../e2e/).

## 2. Optimización del dashboard (MP-11): antes y después

**Problema encontrado en la Entrega 3:** con unos 90 usuarios el dashboard pasaba de 2 s. Reportes no tiene base de
datos y, por cada petición, hacía sus consultas **una tras otra** y descargaba **el catálogo completo** (≈ 620
productos) solo para calcular la rotación.

**Cambios (`servicios/reportes/app/rendimiento.py` y `routes.py`):**

1. **Consultas en paralelo:** existencias, alertas y salidas se piden a Inventario al mismo tiempo; el tiempo total es
   el de la consulta más lenta, no la suma.
2. **Solo los datos necesarios:** a Catálogo se le piden únicamente los productos con stock o con salidas, en una
   sola consulta compartida por los tres cálculos (antes: catálogo completo + dos consultas más).
3. **Caché de 30 s:** si muchas personas abren el dashboard al mismo tiempo, se calcula una sola vez y el resto recibe
   la copia guardada (encabezado `X-Cache: HIT`). Los indicadores pueden tener hasta 30 s de antigüedad; los
   movimientos de inventario no pasan por caché.

Se verificó que el dashboard devuelve **exactamente los mismos valores** antes y después del cambio.

**Mismo entorno y mismos datos en las tres corridas** (2 vCPU, MySQL, 600 productos adicionales en el catálogo,
rampa de 0 a 200 usuarios en 90 s):

| MP-11 Dashboard | Peticiones | Promedio | p50 | **p95** | Máximo | Throughput | Errores | Resultado |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Antes | 1 916 | 4 089 ms | 5 000 ms | **8 100 ms** | 8 722 ms | 20.2 req/s | 0 % | Quiebre ≈ 90 usuarios |
| Después: paralelo + datos necesarios | 5 536 | 117 ms | 100 ms | **260 ms** | 428 ms | 61.4 req/s | 0 % | Cumple con 200 |
| Después: + caché de 30 s | 5 818 | 5 ms | 5 ms | **9 ms** | 42 ms | 64.6 req/s | 0 % | Cumple con 200 |

**Lectura:** el p95 bajó de 8.1 s a 0.26 s solo con las consultas en paralelo y selectivas (**31 veces más rápido**),
y a 9 ms con la caché. El throughput se triplicó; en las corridas "después" lo limita el ritmo de los usuarios
simulados (cada uno espera 1 a 3 s entre peticiones), no el sistema.

Evidencia: [`entrega4/antes/`](entrega4/antes/), [`entrega4/despues_sin_cache/`](entrega4/despues_sin_cache/),
[`entrega4/despues_con_cache/`](entrega4/despues_con_cache/).

## 3. Inicio de sesión (MP-08, MP-09): por qué no mejora en un solo equipo

El login verifica la contraseña con **scrypt**, un algoritmo **lento a propósito** (~70 ms de CPU por intento) para que
quien robe la base de datos no pueda probar millones de contraseñas. Con 2 vCPU eso da un máximo de unos 20 logins/s.

Para comprobar si el cuello de botella era el programa o la máquina se midió MP-08 con 1 y con 2 procesos del
servicio de Usuarios:

| MP-08 Login, 100 usuarios a la vez | p95 | Throughput | Errores |
|---|---:|---:|---:|
| 2 procesos (configuración normal) | 4 900 ms | 19.9 logins/s | 0 % |
| 1 proceso | 4 500 ms | 20.3 logins/s | 0 % |

El resultado es prácticamente igual: **el límite es la CPU de la máquina**, no el número de procesos. Agregar
procesos en el mismo equipo no ayuda; lo que funciona es repartir el login en **más máquinas**.

**Optimización aplicada (`k8s/autenticacion.yaml`):**
- HPA (escalado automático) para Usuarios: de 1 a 4 réplicas cuando la CPU pasa del 60 %.
- Límite de CPU por réplica subido de 0.5 a 1 CPU (con 0.5 CPU cada réplica atendía la mitad de logins).

No se redujo el costo de scrypt: hacerlo mejoraría el tiempo, pero debilitaría la protección de las contraseñas. Es un
**compromiso consciente entre seguridad y rendimiento**. En la práctica, 100 empleados iniciando sesión exactamente en
el mismo segundo es un caso extremo; con carga normal (MP-07) el login responde en 160 ms.

## 4. Pruebas E2E de la interfaz (MP-12 a MP-15)

Se probó de extremo a extremo la interfaz web del proyecto (`interfaz/`, servida por nginx, que reenvía `/api/` al
Gateway) con los escenarios de [`pruebas/e2e/cypress/e2e/`](../../e2e/cypress/e2e/):

| ID | Casos | Qué se comprobó |
|---|---|---|
| MP-12 | 4 | Mensaje con credenciales incorrectas; el ADMIN ve *Usuarios*, *Registrar repuesto* y *Ajuste*; el OPERADOR no ve esas opciones y si llama la API de usuarios recibe 403; al salir, el token deja de servir (401) |
| MP-13 | 4 | El formulario no se envía con datos inválidos o vacíos; error si el precio de venta no cubre el costo; confirmación al guardar y el repuesto aparece en la búsqueda; aviso de SKU duplicado |
| MP-14 | 3 | Repuestos compatibles con la Yamaha FZ16; filtro combinado moto + categoría; mensaje cuando no hay resultados |
| MP-15 | 2 | Los indicadores del panel (alertas y agotados) coinciden con lo que reporta Inventario y llevan al detalle; el operador también ve las alertas |

Los 13 casos se ejecutaron en Chrome automatizado durante el desarrollo y **todos pasaron**. Para la evidencia en
video se ejecutan con `npx cypress run` (ver [`pruebas/e2e/README.md`](../../e2e/README.md)).

## 5. Conclusiones

- Las consultas del catálogo cumplen con holgura incluso en estrés: no requieren optimización.
- La **composición de datos entre microservicios** (Reportes) era el punto débil de la arquitectura; consultas en
  paralelo, pedir solo lo necesario y una caché corta lo resolvieron sin cambiar los contratos entre servicios.
- El login muestra un límite que **no se arregla con código** sino con infraestructura: por eso se escala con
  réplicas en Kubernetes.
- En ninguna prueba hubo errores: con sobrecarga el sistema se vuelve lento pero no falla.
- Limitación: las corridas se hicieron en un equipo de 2 vCPU donde también corría Locust; las pruebas de Cristian
  (CE-01 a CE-11) se ejecutaron sobre minikube.
