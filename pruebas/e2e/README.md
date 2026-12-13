# Pruebas E2E de la interfaz web — Manuela (MP-12 a MP-15)

Pruebas de extremo a extremo con **Cypress**: abren la interfaz web (`interfaz/`) en un navegador y la usan como lo
haría una persona (escribir, hacer clic, leer los mensajes). Cada acción viaja interfaz → nginx → API Gateway →
microservicios.

| ID | Archivo | Qué verifica |
|---|---|---|
| MP-12 | `MP-12_roles.cy.js` | Mensaje con credenciales incorrectas; el ADMIN ve *Usuarios*, *Registrar repuesto* y *Ajuste*; el OPERADOR no ve esas opciones y si llama la API de usuarios recibe 403; al salir, el token deja de servir (401) |
| MP-13 | `MP-13_registro_producto.cy.js` | El formulario no se envía con datos inválidos o vacíos; error si el precio de venta no cubre el costo; confirmación al guardar y el repuesto aparece en la búsqueda; aviso de SKU duplicado |
| MP-14 | `MP-14_repuestos_por_moto.cy.js` | Repuestos compatibles con la Yamaha FZ16; filtro combinado moto + categoría; mensaje cuando no hay resultados |
| MP-15 | `MP-15_alertas_dashboard.cy.js` | Los indicadores del panel (alertas y agotados) coinciden con lo que reporta Inventario y llevan al detalle de alertas; el operador también las ve |

## Cómo ejecutarlas

Requisitos: Node.js 18+ y el sistema corriendo.

```bash
cd pruebas/e2e
npm install
npx cypress run                                          # interfaz en http://127.0.0.1:8080 (Docker Compose)
npx cypress run --config baseUrl=http://<url-interfaz>   # otra dirección (p. ej. Kubernetes)
npx cypress open                                         # modo visual, útil para la demo
```

Sin Docker se puede usar la vista previa de la interfaz: `python interfaz/vista_previa.py --gateway http://localhost:8000`.

Cypress guarda un video por archivo en `cypress/videos/` y capturas de los fallos en `cypress/screenshots/`.
Las pruebas crean operadores de prueba y un repuesto con SKU `E2E-...` en cada ejecución.
