# Estudiantes: Manuela Palacio Diaz, Cristian Camilo Echeverry Sánchez
## Docente: José Albeiro Montes Gil
Ingeniería de Software II
## 12/12/2026
Cuarta entrega: cierre y sustentación final

## Qué se entrega

| Requisito de la Entrega 4 | Evidencia en el repositorio |
|---|---|
| Sistema completo, desplegado y contenerizado; todas las peticiones por el API Gateway propio | `servicios/` (5 microservicios + Gateway, con Dockerfile multietapa) e `interfaz/` (nginx), que reenvía todas sus llamadas `/api/` al Gateway |
| Gestión en Kubernetes: despliegues, servicios, redes, volúmenes y escalado | `k8s/`: 7 Deployments (incluida la interfaz), 4 StatefulSets MySQL con volumen persistente, Services ClusterIP/NodePort, ConfigMap, Secret, 4 HPA. Capturas del despliegue en minikube: `TerceraEntrega/PruebaMinikube*.jpeg` |
| Resultados finales de las 15 pruebas por integrante, con comparación antes/después de optimizaciones | Manuela: `pruebas/rendimiento/manuela/ANALISIS_FINAL.md` y `pruebas/e2e/`. Cristian: `pruebas/rendimiento/cristian/` |
| Documentación técnica completa | `docs/ARQUITECTURA.md`, `docs/MANUAL_INSTALACION.md`, `docs/API.md` + especificaciones OpenAPI en `docs/api/` |
| Bitácora de IA consolidada + reflexión final | `CuartaEntrega/BitacoraIA Entrega 4.md` |

## Novedades respecto a la Entrega 3

1. **Interfaz web** (`interfaz/`, desarrollada por Cristian): panel de inventario con indicadores, catálogo con
   búsqueda por moto, existencias, kardex, entradas/salidas/traslados/devoluciones/ajustes, órdenes de compra y
   recepción, alertas, reportes y usuarios. Las opciones cambian según el rol (ADMIN / OPERADOR). La sirve nginx, que
   reenvía `/api/` al Gateway: todas las peticiones a los microservicios siguen pasando por el Gateway. En Kubernetes
   se agregó su imagen y su manifiesto (`k8s/interfaz.yaml`, NodePort 30081).
2. **Una instancia MySQL por microservicio** en Kubernetes (cambio de Cristian en la Entrega 3): cuatro StatefulSets
   con su propio volumen, en lugar de una instancia con cuatro bases.
3. **Optimización de Reportes:** consultas en paralelo, solo de los productos necesarios, y caché de 30 s. El
   dashboard pasó de un p95 de 8.1 s a 9 ms con 200 usuarios (MP-11).
4. **Escalado del login:** HPA para el servicio de Usuarios (1 a 4 réplicas) y 1 CPU por réplica, después de
   comprobar que el límite del login es la CPU de la máquina (MP-08).
5. **Pruebas E2E MP-12 a MP-15** con Cypress sobre la interfaz (13 casos).
6. **Documentación final:** arquitectura, manual de instalación (Kubernetes, Docker Compose y solo Python) y API.

## Cobertura de requerimientos

| Requerimiento | Cómo se cumple |
|---|---|
| RF01–RF15 | Ver tabla de endpoints en `docs/API.md` y cobertura en `TerceraEntrega/Entrega 3 IS 2.md` |
| RNF01 Arquitectura de microservicios | 5 servicios independientes + Gateway, comunicación REST |
| RNF02 Persistencia independiente | Una instancia MySQL por servicio; Reportes no tiene BD y consulta por API |
| RNF03 Contenerización | Dockerfile multietapa por componente; MySQL en contenedor |
| RNF04 Orquestación | Kubernetes (minikube), manifiestos en `k8s/` |
| RNF05 Escalabilidad | HPA en Gateway, Catálogo, Inventario y Usuarios |
| RNF06 Rendimiento < 2 s | Cumple en consultas; excepción documentada: login en picos extremos (§3 del análisis final) |
| RNF07 Seguridad | JWT HS256, scrypt, roles, revocación de tokens |
| RNF08 Documentación de API | Swagger en `/api/<servicio>/docs/` y OpenAPI en `docs/api/` |
| RNF09 Gateway propio | `servicios/gateway/gateway.py` (Flask) |
| RNF10 Observabilidad | Logs JSON con `X-Request-Id` propagado entre servicios |
| RNF11 15 pruebas por integrante | Manuela: MP-01 a MP-15. Cristian: CE-01 a CE-11 en `pruebas/rendimiento/cristian/` (CE-12 a CE-15 a cargo de Cristian) |
| RNF12 GitHub | Ramas `feature/*` y PR por integrante |
| RNF13 Mantenibilidad | Un módulo por responsabilidad en cada servicio (modelos, esquemas, rutas, lógica) |
| RNF14 Portabilidad | El mismo código corre en Docker Compose, Kubernetes y localmente con SQLite |
| RNF16 Uso documentado de IA | Bitácoras de las cuatro entregas |

## Guion sugerido para la demo

1. `kubectl get all -n motopartes`: deployments, statefulsets, services y HPA.
2. Abrir la interfaz (`http://<ip>:30081`), iniciar sesión como ADMIN: panel de inventario y alertas.
3. En Catálogo, buscar repuestos para una Yamaha FZ16; registrar un repuesto con un error y luego correctamente.
4. Entrar como OPERADOR: no aparecen *Usuarios*, *Registrar repuesto* ni *Ajuste*.
5. Desde la interfaz o con `python pruebas/flujo_demo.py http://<ip>:30080`: orden de compra → recepción → salida → traslado → kardex.
6. Tolerancia a fallos: `kubectl scale deployment reportes --replicas=0 -n motopartes`; el panel muestra el error del
   servicio de reportes y el resto (catálogo, inventario) sigue funcionando; volver a `--replicas=1`.
7. Mostrar la comparación antes/después de MP-11.
