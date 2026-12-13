"""Configuración compartida del ejemplo 1 (polling vs. push con ntfy)."""
import os
from datetime import datetime

# ntfy.sh es un servicio público de notificaciones push: no necesita cuenta ni registro.
# Un "tópico" es como un canal: quien se suscribe a él recibe lo que se publique ahí.
SERVIDOR = os.getenv("NTFY_SERVIDOR", "https://ntfy.sh").rstrip("/")
TOPICO = os.getenv("NTFY_TOPICO", "motopartes-andina-pedidos-is2")


def hora():
    """Hora actual con milisegundos, para comparar cuándo llega cada aviso."""
    return datetime.now().strftime("%H:%M:%S.%f")[:-3]
