"""PUSH: la bodega abre UNA conexión y espera. No pregunta nada; el servidor le avisa.

Uso:  python push.py
"""
import json

import requests

from comun import SERVIDOR, TOPICO, hora

print(f"[{hora()}] PUSH · Bodega de MotoPartes Andina")
print(f"[{hora()}] Abriendo una conexión con {SERVIDOR}/{TOPICO} y esperando aviso del proveedor...")

# stream=True deja la conexión abierta: el servidor envía cada mensaje en cuanto llega.
with requests.get(f"{SERVIDOR}/{TOPICO}/json", stream=True, timeout=(10, None)) as respuesta:
    # chunk_size=1: entregar cada línea apenas llega. Con el valor por defecto (512 bytes) requests
    # espera a juntar 512 bytes y el aviso (~350 bytes) se quedaba retenido hasta el siguiente "keepalive".
    for linea in respuesta.iter_lines(chunk_size=1):
        if not linea:
            continue
        evento = json.loads(linea)
        if evento.get("event") == "open":
            print(f"[{hora()}] Conectado. Peticiones hechas hasta ahora: 1. Esperando...")
        elif evento.get("event") == "message":
            print()
            print(f"[{hora()}] ¡AVISO RECIBIDO AL INSTANTE!")
            print(f"           {evento.get('title', '')}")
            print(f"           {evento.get('message', '')}")
            print(f"[{hora()}] Total de peticiones hechas: 1 (la conexión que se dejó abierta)")
            break
