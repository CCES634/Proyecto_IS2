"""POLLING: la bodega pregunta cada cierto tiempo "¿ya despacharon?".

Uso:  python polling.py            (pregunta cada 2 segundos)
      python polling.py 5          (pregunta cada 5 segundos)
"""
import json
import sys
import time

import requests

from comun import SERVIDOR, TOPICO, hora

INTERVALO = float(sys.argv[1]) if len(sys.argv) > 1 else 2.0
inicio = int(time.time())  # solo interesan los avisos que lleguen desde ahora
peticiones = 0

print(f"[{hora()}] POLLING · Bodega de MotoPartes Andina")
print(f"[{hora()}] Preguntando a {SERVIDOR}/{TOPICO} cada {INTERVALO:g} s si ya despacharon el pedido...")

while True:
    peticiones += 1
    # poll=1: responde lo que haya y cierra la conexión (no se queda esperando)
    respuesta = requests.get(f"{SERVIDOR}/{TOPICO}/json", params={"poll": 1, "since": inicio}, timeout=10)
    mensajes = [json.loads(l) for l in respuesta.text.splitlines() if l.strip()]
    mensajes = [m for m in mensajes if m.get("event") == "message"]
    if mensajes:
        aviso = mensajes[-1]
        print()
        print(f"[{hora()}] Por fin: llegó el aviso en la consulta #{peticiones}")
        print(f"           {aviso.get('title', '')}")
        print(f"           {aviso.get('message', '')}")
        print(f"[{hora()}] Total de peticiones hechas: {peticiones} ({peticiones - 1} respondieron 'nada nuevo')")
        break
    print(f"[{hora()}] Consulta #{peticiones}: ¿ya despacharon? -> nada nuevo")
    time.sleep(INTERVALO)
