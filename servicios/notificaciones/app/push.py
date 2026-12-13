"""Envío de notificaciones con Web Push (protocolo estándar de los navegadores).

Flujo: nuestro servidor cifra el aviso con las claves de la suscripción y lo entrega al
servicio push del navegador (por ejemplo FCM para Chrome, Mozilla Push Service para Firefox),
firmando la petición con nuestra clave VAPID. Ese servicio se encarga de hacerlo llegar al
dispositivo, aunque la página esté cerrada.
"""
import base64
import json

from cryptography.hazmat.primitives import serialization
from flask import current_app
from py_vapid import Vapid01
from pywebpush import WebPushException, webpush

from .common import obtener_logger
from .models import ClaveVapid, Notificacion, Suscripcion, db


def _b64url(datos):
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode()


def asegurar_claves():
    """Usa las claves configuradas o genera un par nuevo la primera vez y lo guarda."""
    if ClaveVapid.query.first():
        return
    pem = current_app.config["VAPID_CLAVE_PRIVADA_PEM"]
    vapid = Vapid01.from_pem(pem.encode()) if pem else Vapid01()
    if not pem:
        vapid.generate_keys()
    publica = vapid.public_key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    db.session.add(ClaveVapid(privada_pem=vapid.private_pem().decode(), publica=_b64url(publica)))
    db.session.commit()


def clave_publica():
    return ClaveVapid.query.first().publica


def _vapid():
    return Vapid01.from_pem(ClaveVapid.query.first().privada_pem.encode())


def enviar_a_todos(titulo, cuerpo, tipo="STOCK_BAJO", producto_id=None, estado_alerta=None, url="/"):
    """Guarda el aviso en el historial y lo envía a todas las suscripciones activas."""
    logger = obtener_logger(current_app)
    notificacion = Notificacion(titulo=titulo, cuerpo=cuerpo, tipo=tipo,
                                producto_id=producto_id, estado_alerta=estado_alerta)
    db.session.add(notificacion)
    db.session.flush()
    carga = json.dumps({  # "payload": lo que recibe el service worker (debe ser pequeño, ~4 KB máx.)
        "id": notificacion.id, "titulo": titulo, "cuerpo": cuerpo, "url": url,
        "producto_id": producto_id, "estado": estado_alerta,
    })
    vapid = _vapid()
    for suscripcion in Suscripcion.query.filter_by(activa=True).all():
        try:
            webpush(
                subscription_info={"endpoint": suscripcion.endpoint,
                                   "keys": {"p256dh": suscripcion.p256dh, "auth": suscripcion.auth}},
                data=carga,
                vapid_private_key=vapid,
                vapid_claims={"sub": current_app.config["VAPID_CONTACTO"]},
                ttl=current_app.config["PUSH_TTL_SEGUNDOS"],
                timeout=10,
            )
            notificacion.enviadas += 1
        except WebPushException as error:
            notificacion.fallidas += 1
            estado = error.response.status_code if error.response is not None else None
            if estado in (404, 410):  # la suscripción ya no existe (el usuario la revocó o expiró)
                suscripcion.activa = False
            logger.warning("no se pudo enviar push", extra={"datos": {"suscripcion": suscripcion.id, "estado": estado}})
        except Exception as error:  # noqa: BLE001 - sin conexión con el servicio push, etc.
            notificacion.fallidas += 1
            logger.warning("error enviando push", extra={"datos": {"suscripcion": suscripcion.id, "error": str(error)[:150]}})
    db.session.commit()
    logger.info("aviso enviado", extra={"datos": {"notificacion": notificacion.id, "enviadas": notificacion.enviadas,
                                                  "fallidas": notificacion.fallidas}})
    return notificacion
