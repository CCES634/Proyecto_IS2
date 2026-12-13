# Ejemplo 2 — Alerta de stock bajo con notificaciones push (Web Push)

**Historia:** un trabajador de MotoPartes Andina activa los avisos en la interfaz. Cuando una venta deja un repuesto
por debajo de su stock mínimo, le llega una notificación del sistema operativo **aunque tenga la página cerrada**.

## Arquitectura del ejemplo

```
Navegador (interfaz + service worker)                         Servicio push del navegador
   │ 1. "Activar avisos": permiso + suscripción                   (FCM en Chrome/Edge,
   │    (endpoint + claves p256dh/auth)                            Mozilla Push en Firefox)
   ▼                                                                       ▲      │ 5. entrega al
Gateway ──► Notificaciones: guarda la suscripción                         │      │    dispositivo
                                                                           │      ▼
Salida en bodega ──► Inventario ── 2. evento "cruzó el mínimo" ──► Reportes y Alertas
                                                                     │ 3. arma el aviso (nombre, nivel)
                                                                     ▼
                                                              Notificaciones ── 4. pywebpush (cifrado + firma VAPID)
```

| Pieza | Archivo | Qué hace |
|---|---|---|
| Permiso y suscripción | `interfaz/notificaciones.js` | Botón *Activar avisos*: pide el permiso al pulsarlo, se suscribe con la clave pública VAPID y envía la suscripción al servidor |
| Service worker | `interfaz/sw.js` | Recibe el push en segundo plano y muestra la notificación; al hacer clic abre la interfaz |
| Detección del evento | `servicios/inventario/app/eventos.py` | Después de una salida revisa si el repuesto **cruzó** su mínimo (o se agotó) y avisa a Reportes |
| Clasificación | `servicios/reportes/app/alertas_push.py` | Agrega el nombre del repuesto (Catálogo) y el nivel: AGOTADO, CRÍTICO o BAJO |
| Envío | `servicios/notificaciones/app/push.py` | Guarda el aviso en el historial y lo envía con **pywebpush** a cada suscripción; desactiva las que ya no existen (404/410) |
| Campanita | `interfaz/notificaciones.js` | Historial de avisos con contador de no leídos |

Conceptos que aparecen: **token/suscripción** (dirección única del navegador en el servicio push), **payload** (el
contenido del aviso, pequeño y cifrado), **VAPID** (claves que identifican a nuestro servidor ante el servicio push),
**permiso** (el usuario decide; se pide en contexto, al pulsar el botón) y **service worker**.

## Cómo hacer la demo

Requisitos: Chrome o Edge, el sistema corriendo y la interfaz abierta en **http://127.0.0.1:8080** (Web Push solo
funciona con HTTPS o en `localhost`/`127.0.0.1`).

1. Iniciar sesión → botón **Activar avisos** → **Permitir**. El botón cambia a *Avisos activos ✓*.
2. **Cerrar la pestaña** de la interfaz (el navegador puede quedar abierto).
3. En una terminal: `python exposicion-push/ejemplo2/disparar_alerta.py`
   Registra una venta que deja el filtro de aceite Honda por debajo de su mínimo.
4. Aparece la notificación del sistema: *"Stock bajo: Filtro de Aceite Honda CB190R — Quedan 8 unidades (mínimo 10)"*.
   Clic en ella → se abre la interfaz → la **campanita** muestra el aviso en el historial.
5. Se puede repetir con otro repuesto: `--producto 6` (bujía), `--producto 5` (bandas de freno).

También se puede disparar desde la interfaz: *Inventario → Salida* de un repuesto que quede por debajo de su mínimo.

**Si no aparece la notificación:** revisar que Windows no tenga activado *No molestar / Asistente de concentración*, que
el navegador tenga permiso de notificaciones en Windows (*Configuración → Sistema → Notificaciones*) y que haya
internet (el aviso viaja por el servicio push del navegador).

## Qué explicar

1. Solo se avisa cuando el repuesto **cruza** el mínimo, no en cada venta: no saturar al usuario.
2. La salida de bodega no espera a la notificación (se envía en segundo plano): si el servicio push falla, la venta igual queda registrada.
3. La entrega **no está garantizada**: si el dispositivo está apagado, el servicio push guarda el aviso hasta 24 h (TTL) y luego lo descarta. Por eso queda también el historial en la campanita.
4. El payload es pequeño (~200 bytes de los ~4 KB permitidos) y va cifrado: el servicio push no puede leerlo.
5. Si el usuario niega el permiso, la interfaz se lo indica y sigue funcionando sin avisos.
