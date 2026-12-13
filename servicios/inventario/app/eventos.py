"""Evento de negocio: un repuesto quedó por debajo de su stock mínimo.

Después de registrar un movimiento, Inventario revisa si algún producto CRUZÓ su mínimo
(antes estaba en o por encima y ahora está por debajo, o se acaba de agotar) y, si es así,
avisa a Reportes y Alertas. El aviso se envía en segundo plano para que el registro del
movimiento nunca espere ni falle por culpa de las notificaciones.
"""
import threading
from collections import defaultdict

import requests
from flask import current_app, g, request
from sqlalchemy import func

from .common import obtener_logger
from .models import Existencia, UmbralStock, db

ENCABEZADOS = ("X-Usuario-Id", "X-Usuario-Rol", "X-Usuario-Correo")


def productos_que_cruzaron_el_minimo(lineas):
    """Devuelve los eventos de stock bajo provocados por las líneas del movimiento ya guardado."""
    variacion = defaultdict(int)
    for linea in lineas:
        variacion[linea["producto_id"]] += linea["cantidad"]
    eventos = []
    for producto_id, cambio in variacion.items():
        if cambio >= 0:
            continue  # solo las salidas pueden dejar un producto por debajo del mínimo
        umbral = db.session.get(UmbralStock, producto_id)
        if umbral is None:
            continue
        actual = db.session.query(func.coalesce(func.sum(Existencia.cantidad), 0)).filter(
            Existencia.producto_id == producto_id).scalar()
        anterior = actual - cambio
        cruzo_minimo = actual < umbral.stock_minimo <= anterior
        se_agoto = actual == 0 < anterior
        if cruzo_minimo or se_agoto:
            eventos.append({"producto_id": producto_id, "stock_anterior": int(anterior),
                            "stock_actual": int(actual), "stock_minimo": umbral.stock_minimo})
    return eventos


def avisar_stock_bajo(eventos):
    if not eventos or not current_app.config["NOTIFICAR_ALERTAS"]:
        return
    url = f"{current_app.config['REPORTES_URL']}/internal/eventos/stock-bajo"
    encabezados = {k: request.headers[k] for k in ENCABEZADOS if k in request.headers}
    encabezados["X-Request-Id"] = g.get("request_id", "")
    logger = obtener_logger(current_app)

    def enviar():
        for evento in eventos:
            try:
                requests.post(url, json=evento, headers=encabezados, timeout=5)
            except requests.RequestException as error:
                logger.warning("no se pudo avisar a reportes", extra={"datos": {"error": str(error)[:120]}})

    threading.Thread(target=enviar, daemon=True).start()
