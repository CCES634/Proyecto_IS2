# Ejemplo 1 — Polling vs. push: "Pedido al proveedor"

**Historia:** la bodega de MotoPartes Andina le hizo un pedido a un proveedor y espera la confirmación de despacho.
Hay dos formas de enterarse:

- **Polling** (`polling.py`): la bodega pregunta cada 2 segundos "¿ya despacharon?". Casi siempre la respuesta es
  "nada nuevo": son peticiones desperdiciadas y además se entera tarde (hasta 2 s después).
- **Push** (`push.py`): la bodega abre **una** conexión con el servicio push y espera. Cuando el proveedor publica,
  el servicio le entrega el aviso **al instante**, sin que la bodega pregunte.

El servicio push es [ntfy.sh](https://ntfy.sh): público, gratuito y sin registro. Se usa solo con la librería `requests`.
Un **tópico** (`motopartes-andina-pedidos-is2`) es como un canal: quien se suscribe recibe lo que se publique en él.

## Cómo correrlo (3 terminales)

```bash
pip install requests
cd exposicion-push/ejemplo1
```

| Terminal | Comando | Papel |
|---|---|---|
| 1 (izquierda) | `python polling.py` | Bodega que pregunta cada 2 s |
| 2 (derecha) | `python push.py` | Bodega que espera el aviso |
| 3 | `python proveedor.py` | El proveedor publica "Pedido #102 despachado" (ejecutarlo unos 10 s después) |

Resultado esperado: `push.py` muestra el aviso en el mismo instante en que el proveedor publica y dice
"Total de peticiones: 1"; `polling.py` lo muestra hasta 2 s después y cuenta cuántas consultas hizo en vano.

**Plus para la exposición:** instalar la app **ntfy** en un celular y suscribirse al tópico
`motopartes-andina-pedidos-is2`. Cuando el proveedor publica, al celular le llega una notificación push real del
sistema operativo (en Android la entrega usa Firebase Cloud Messaging).

**Tópico propio:** cualquiera que conozca el nombre del tópico puede publicar en él. Para evitar mensajes ajenos durante
la demo se puede usar otro nombre: `set NTFY_TOPICO=otro-nombre-raro` (Windows) o `export NTFY_TOPICO=...` (Linux/Mac)
en las tres terminales.

## Qué explicar mientras corre

1. Polling = **el cliente pregunta** (pull) repetidamente; push = **el servidor avisa** cuando hay algo.
2. Contar las peticiones: con 10 bodegas preguntando cada 2 s son 300 peticiones por minuto que casi siempre dicen
   "nada nuevo"; con push son 10 conexiones abiertas y un mensaje por evento.
3. Latencia: en polling el aviso puede tardar hasta el intervalo completo; en push llega en milisegundos.
4. Este es el mismo principio que usan FCM, APNs y Web Push: el dispositivo mantiene un canal con el servicio push y
   el servidor de la aplicación solo publica el evento. Lleva al ejemplo 2.
