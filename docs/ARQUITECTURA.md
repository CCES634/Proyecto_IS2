# Arquitectura final — MotoPartes Andina

## Vista general

```mermaid
flowchart TB
    U["Usuario<br/>(navegador)"] -->|"HTTP"| UI
    subgraph K8S["Clúster Kubernetes · namespace motopartes"]
        UI["Interfaz web<br/>nginx · NodePort 30081"] -->|"/api/..."| GW
        GW["API Gateway propio<br/>Flask · NodePort 30080<br/>enrutamiento · JWT · logs"]
        GW --> US["Usuarios y Autenticación"]
        GW --> CA["Catálogo"]
        GW --> IN["Inventario"]
        GW --> CO["Compras y Proveedores"]
        GW --> RE["Reportes y Alertas<br/>(sin BD · caché 30 s)"]
        CO -->|"REST: entradas por recepción"| IN
        IN -->|"REST: validar productos"| CA
        CO -->|"REST: validar productos"| CA
        RE -->|"REST: saldos, alertas, salidas"| IN
        RE -->|"REST: datos de productos"| CA
        US --- DBU[("mysql-usuarios<br/>usuarios_db")]
        CA --- DBC[("mysql-catalogo<br/>catalogo_db")]
        IN --- DBI[("mysql-inventario<br/>inventario_db")]
        CO --- DBP[("mysql-compras<br/>compras_db")]
    end
```

- **Un único punto de entrada a la API:** todas las peticiones a los microservicios pasan por el API Gateway, que
  enruta cada `/api/<servicio>/...` al microservicio que corresponde. La **interfaz web** (nginx) solo entrega los
  archivos de la página y reenvía sus llamadas `/api/` al Gateway; los microservicios no se exponen fuera del clúster.
- **Base de datos por servicio (RNF02):** cada microservicio con datos tiene **su propia instancia MySQL** (un
  StatefulSet con volumen persistente cada una). Ningún servicio se conecta a la base de otro; los datos de otro
  dominio se guardan solo por su identificador y se consultan por API.
- **Comunicación síncrona REST** con JSON. Las llamadas entre servicios van por la red interna del clúster usando el
  nombre del Service (`http://inventario:5000`), que actúa como *Service Discovery*.

## Microservicios

| Servicio | Responsabilidad | Requerimientos | Datos |
|---|---|---|---|
| Interfaz web (`interfaz/`) | Panel para el equipo: resumen, catálogo, existencias, kardex, movimientos, compras, alertas, reportes y usuarios; opciones según el rol | RF01–RF15 (uso) | — |
| API Gateway | Enrutamiento, validación de JWT (firma, expiración, revocación), `X-Request-Id`, manejo de fallas (503/504) | RNF09, RNF10 | — |
| Usuarios y Autenticación | Login/logout, JWT, roles ADMIN/OPERADOR, cambio y recuperación de contraseña | RF07, RF08, RNF07 | `usuarios_db` |
| Catálogo | Productos, categorías/subcategorías, compatibilidad con motos, búsqueda | RF01, RF02, RF12, RF15 | `catalogo_db` |
| Inventario | Bodegas, existencias, entradas, salidas, ajustes, traslados, devoluciones, kardex, umbrales | RF04, RF05, RF09, RF10, RF13 | `inventario_db` |
| Compras y Proveedores | Proveedores, órdenes de compra, estados y recepción de mercancía | RF03, RF06 | `compras_db` |
| Reportes y Alertas | Alertas de stock bajo, existencias, valorización, rotación y dashboard | RF09, RF11, RF14 | — (compone Inventario + Catálogo) |

## Flujo de una petición

```mermaid
sequenceDiagram
    participant N as Navegador
    participant G as Gateway
    participant C as Compras
    participant I as Inventario
    participant K as Catálogo
    N->>G: POST /api/compras/ordenes/7/recepciones (Bearer JWT, vía nginx)
    G->>G: valida firma, expiración y revocación del JWT
    G->>C: reenvía con X-Usuario-Id, X-Usuario-Rol, X-Request-Id
    C->>I: POST /api/inventario/movimientos/entradas
    I->>K: POST /api/catalogo/productos/consulta (¿existen y están activos?)
    K-->>I: 200 productos
    I->>I: bloquea saldos (SELECT ... FOR UPDATE), suma stock, registra kardex
    I-->>C: 201 transaccion_id
    C-->>G: 201 orden RECIBIDA_PARCIAL / RECIBIDA
    G-->>N: 201
```

## Kubernetes

| Recurso | Uso en el proyecto |
|---|---|
| Namespace `motopartes` | Agrupa todos los recursos |
| Deployments (7) | Interfaz, Gateway, Usuarios, Catálogo, Inventario, Compras, Reportes. Los servicios usan `RollingUpdate` con `maxUnavailable: 0` |
| StatefulSets (4) + PVC 2 Gi | Una instancia MySQL por servicio con almacenamiento persistente |
| Services | `ClusterIP` para los microservicios y las bases (solo red interna); `NodePort 30081` para la interfaz y `NodePort 30080` para el Gateway (API y Swagger) |
| ConfigMap | URLs internas de los servicios, duración del JWT, caché de reportes |
| Secret | Secreto del JWT, contraseñas y cadenas de conexión a cada base |
| Probes | `readinessProbe` y `livenessProbe` sobre `/health` (los servicios con BD verifican la conexión) |
| HPA (escalado automático) | Gateway, Catálogo e Inventario (2 a 5 réplicas) y Usuarios (1 a 4 réplicas, por el costo del login) |

## Seguridad

- Contraseñas con **scrypt** y sal; tokens de recuperación guardados solo como hash SHA-256.
- **JWT HS256** firmado por Usuarios y validado en el Gateway; lista de tokens revocados para el logout.
- El Gateway descarta los encabezados `X-Usuario-*` que envíe el cliente y agrega los del token validado.
- Autorización por rol en cada endpoint; la interfaz también oculta las opciones que el rol no puede usar.

## Observabilidad

Logs en JSON por línea en todos los componentes (`request_id`, ruta, estado, duración, usuario). El Gateway genera el
`X-Request-Id` y lo propaga entre servicios, de modo que una operación se puede seguir en todos los logs con
`kubectl logs -n motopartes -l app=<servicio>`.

## Decisiones de rendimiento (Entrega 4)

- **Reportes:** consultas a Inventario y Catálogo **en paralelo**, solo de los productos necesarios, y **caché de 30 s**
  (configurable con `REPORTES_CACHE_SEGUNDOS`). Un indicador puede tener hasta 30 s de antigüedad; los movimientos
  de inventario nunca pasan por caché.
- **Login:** limitado por CPU a propósito (scrypt). Se escala con réplicas (HPA) y hasta 1 CPU por réplica.
- **Inventario:** bloqueo de filas en orden fijo y reintento ante *deadlocks* para que las salidas simultáneas nunca
  dejen stock negativo.
