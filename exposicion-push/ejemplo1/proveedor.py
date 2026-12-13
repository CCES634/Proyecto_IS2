"""El PROVEEDOR publica que despachó el pedido (es el "evento" que dispara la notificación).

Uso:  python proveedor.py            (pedido #102)
      python proveedor.py 105
"""
import sys

import requests

from comun import SERVIDOR, TOPICO, hora

pedido = sys.argv[1] if len(sys.argv) > 1 else "102"
mensaje = f"Pedido #{pedido} despachado: 20 filtros de aceite FZ16 y 5 baterías YTX7L-BS. Llega mañana."

respuesta = requests.post(
    f"{SERVIDOR}/{TOPICO}",
    data=mensaje.encode("utf-8"),
    headers={
        "Title": "Distribuidora Moto Andes - Despacho",  # título de la notificación
        "Priority": "high",
        "Tags": "truck",
    },
    timeout=10,
)
respuesta.raise_for_status()
print(f"[{hora()}] Proveedor publicó: {mensaje}")
