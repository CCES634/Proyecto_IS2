# Documentación de la API

Todas las rutas se consumen **a través del API Gateway** (`http://<gateway>/api/...`). Cada microservicio publica su
documentación interactiva (Swagger UI) y su especificación **OpenAPI 3** (formato estándar que describe cada endpoint,
los datos que recibe y lo que responde):

| Servicio | Swagger UI (con el sistema corriendo) | Especificación guardada en el repo |
|---|---|---|
| Usuarios y Autenticación | `/api/usuarios/docs/` | [`docs/api/usuarios.openapi.json`](api/usuarios.openapi.json) |
| Catálogo | `/api/catalogo/docs/` | [`docs/api/catalogo.openapi.json`](api/catalogo.openapi.json) |
| Inventario | `/api/inventario/docs/` | [`docs/api/inventario.openapi.json`](api/inventario.openapi.json) |
| Compras y Proveedores | `/api/compras/docs/` | [`docs/api/compras.openapi.json`](api/compras.openapi.json) |
| Reportes y Alertas | `/api/reportes/docs/` | [`docs/api/reportes.openapi.json`](api/reportes.openapi.json) |

## Autenticación

1. `POST /api/auth/login` con `{"correo": "admin@motopartes.com", "password": "Admin12345"}` devuelve un `token` (JWT, 60 minutos).
2. En las demás peticiones se envía el encabezado `Authorization: Bearer <token>`. En Swagger: botón **Authorize**.
3. Rutas públicas (sin token): `/api/auth/login`, `/api/auth/recuperar`, `/api/auth/restablecer` y la documentación `/api/*/docs/`.

Roles: **ADMIN** puede todo; **OPERADOR** consulta y registra movimientos de bodega y recepciones, pero no crea usuarios, productos, proveedores ni órdenes de compra, ni hace ajustes de inventario.

## Códigos de respuesta

| Código | Significado |
|---|---|
| 200 / 201 / 204 | Correcto / creado / correcto sin contenido |
| 401 | Falta el token, es inválido, expiró o fue revocado (logout) |
| 403 | El rol del usuario no tiene permiso |
| 404 | El recurso no existe |
| 409 | Conflicto de negocio (duplicado, stock insuficiente, estado de orden inválido) |
| 422 | Datos inválidos: la respuesta incluye el error de cada campo |
| 502 / 503 / 504 | Otro servicio respondió con error / no está disponible / no respondió a tiempo |

Todos los errores tienen el formato `{"code": 409, "status": "Conflict", "message": "..."}`.

## Endpoints por microservicio

### Usuarios y Autenticación

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/auth/login` | Inicia sesión y devuelve un JWT |
| `POST` | `/api/auth/logout` | Cierra la sesión revocando el token actual |
| `GET` | `/api/auth/yo` | Datos del usuario autenticado |
| `PUT` | `/api/auth/password` | Cambia la contraseña del usuario autenticado |
| `POST` | `/api/auth/recuperar` | Solicita la recuperación de contraseña |
| `POST` | `/api/auth/restablecer` | Restablece la contraseña con el token de recuperación |
| `GET` | `/api/usuarios/` | Lista usuarios con filtros y paginación |
| `POST` | `/api/usuarios/` | Registra un usuario y le asigna un rol |
| `GET` | `/api/usuarios/{usuario_id}` | Consulta un usuario |
| `PUT` | `/api/usuarios/{usuario_id}` | Actualiza datos, rol o estado de un usuario |
| `DELETE` | `/api/usuarios/{usuario_id}` | Desactiva (da de baja) un usuario |
| `GET` | `/api/usuarios/roles` | Lista los roles disponibles |

### Catálogo

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/catalogo/categorias` | Lista categorías (o subcategorías de una categoría) |
| `POST` | `/api/catalogo/categorias` | Crea una categoría o subcategoría |
| `GET` | `/api/catalogo/categorias/{categoria_id}` | Consulta una categoría con sus subcategorías |
| `PUT` | `/api/catalogo/categorias/{categoria_id}` | Actualiza una categoría |
| `DELETE` | `/api/catalogo/categorias/{categoria_id}` | Elimina una categoría sin productos ni subcategorías |
| `GET` | `/api/catalogo/modelos` | Lista los modelos de moto registrados |
| `POST` | `/api/catalogo/modelos` | Registra un modelo de moto |
| `GET` | `/api/catalogo/productos` | Busca y filtra productos (nombre, código, categoría, proveedor, compatibilidad) |
| `POST` | `/api/catalogo/productos` | Crea un producto |
| `GET` | `/api/catalogo/productos/compatibles` | RF15 - Repuestos compatibles con un modelo (y opcionalmente marca/año) de moto |
| `GET` | `/api/catalogo/productos/{producto_id}` | Consulta un producto |
| `PUT` | `/api/catalogo/productos/{producto_id}` | Actualiza un producto (solo los campos enviados) |
| `DELETE` | `/api/catalogo/productos/{producto_id}` | Da de baja un producto (borrado lógico para conservar la trazabilidad) |
| `POST` | `/api/catalogo/productos/consulta` | Consulta varios productos por id (contrato usado por Reportes e Inventario) |

### Inventario

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/inventario/bodegas` | Lista las bodegas |
| `POST` | `/api/inventario/bodegas` | Crea una bodega |
| `GET` | `/api/inventario/bodegas/{bodega_id}` | Consulta una bodega |
| `PUT` | `/api/inventario/bodegas/{bodega_id}` | Actualiza o desactiva una bodega |
| `GET` | `/api/inventario/existencias` | Consulta saldos por producto y/o bodega |
| `GET` | `/api/inventario/existencias/producto/{producto_id}` | Stock total de un producto y su desglose por bodega |
| `GET` | `/api/inventario/existencias/alertas` | Existencias frente al umbral mínimo (contrato Reportes -> Inventario) |
| `GET` | `/api/inventario/umbrales` | Lista los umbrales de stock mínimo configurados |
| `PUT` | `/api/inventario/umbrales/{producto_id}` | Configura el stock mínimo de un producto (RF09) |
| `POST` | `/api/inventario/movimientos/entradas` | Registra una entrada de mercancía (compras, recepciones) |
| `POST` | `/api/inventario/movimientos/salidas` | Registra una salida de mercancía (ventas, despachos) |
| `POST` | `/api/inventario/movimientos/ajustes` | Ajusta el saldo según el conteo físico (solo administradores) |
| `POST` | `/api/inventario/movimientos/traslados` | Traslada mercancía entre bodegas |
| `POST` | `/api/inventario/movimientos/devoluciones` | Registra devoluciones de clientes (entra stock) o a proveedores (sale stock) |
| `GET` | `/api/inventario/kardex` | Kardex: histórico de movimientos con usuario, fecha y saldo resultante |
| `GET` | `/api/inventario/movimientos/{codigo}` | Consulta un movimiento por su código de transacción |
| `GET` | `/api/inventario/movimientos/resumen` | Cantidades totales movidas por producto (insumo para el reporte de rotación) |

### Compras y Proveedores

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/compras/proveedores` | Lista y busca proveedores |
| `POST` | `/api/compras/proveedores` | Registra un proveedor |
| `GET` | `/api/compras/proveedores/{proveedor_id}` | Consulta un proveedor |
| `PUT` | `/api/compras/proveedores/{proveedor_id}` | Actualiza un proveedor |
| `DELETE` | `/api/compras/proveedores/{proveedor_id}` | Da de baja un proveedor (no puede tener órdenes abiertas) |
| `GET` | `/api/compras/proveedores/{proveedor_id}/productos` | Productos que suministra un proveedor |
| `POST` | `/api/compras/proveedores/{proveedor_id}/productos` | Asocia un producto del catálogo al proveedor |
| `DELETE` | `/api/compras/proveedores/{proveedor_id}/productos/{producto_id}` | Elimina la asociación producto - proveedor |
| `GET` | `/api/compras/ordenes` | Lista órdenes de compra |
| `POST` | `/api/compras/ordenes` | Genera una orden de compra en estado BORRADOR |
| `GET` | `/api/compras/ordenes/{orden_id}` | Consulta una orden con sus detalles y recepciones |
| `PATCH` | `/api/compras/ordenes/{orden_id}/estado` | Cambia el estado de la orden (BORRADOR -> ENVIADA, o cancelación) |
| `POST` | `/api/compras/ordenes/{orden_id}/recepciones` | Recibe mercancía contra la orden y registra la entrada en Inventario |

### Reportes y Alertas

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/reportes/alertas/stock-bajo` | RF09 - Productos con stock por debajo del umbral mínimo |
| `GET` | `/api/reportes/existencias` | RF11 - Existencias actuales por producto (con desglose por bodega) |
| `GET` | `/api/reportes/valorizacion` | RF11 - Valorización del inventario a precio de costo |
| `GET` | `/api/reportes/rotacion` | RF11 - Productos con mayor y menor rotación en el periodo |
| `GET` | `/api/reportes/dashboard` | RF14 - Indicadores clave del inventario |

## Contratos entre microservicios (Entrega 2)

| Origen → destino | Endpoint | Uso |
|---|---|---|
| Compras → Inventario | `POST /api/inventario/movimientos/entradas` | Registrar la mercancía recibida contra una orden de compra |
| Inventario / Compras → Catálogo | `POST /api/catalogo/productos/consulta` | Validar que los productos existan y estén activos |
| Reportes → Inventario | `GET /api/inventario/existencias/alertas`, `/existencias`, `/movimientos/resumen` | Saldos, alertas y salidas para los reportes |
| Reportes → Catálogo | `POST /api/catalogo/productos/consulta` | Nombre, categoría y precios de los productos del reporte |
| Gateway → Usuarios | `GET /internal/tokens-revocados/{jti}` (interno, no expuesto) | Saber si un token fue cerrado con logout |
