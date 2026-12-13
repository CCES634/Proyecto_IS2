"""Reportes y Alertas recibe el evento de stock bajo, lo clasifica y pide enviar la notificación push.

Inventario solo informa números (stock anterior, actual y mínimo). Reportes, que es el dueño de
las alertas, le agrega el nombre del repuesto (consultando a Catálogo), decide el nivel
(AGOTADO, CRITICO o BAJO) y arma el mensaje que verá el trabajador.
"""
from flask import current_app
from flask.views import MethodView
from flask_smorest import Blueprint
from marshmallow import Schema, fields

from . import fuentes
from .clientes import llamar_servicio
from .common import obtener_logger

interno = Blueprint("eventos", __name__, url_prefix="/internal/eventos", description="Uso interno entre servicios")

ETIQUETAS = {"AGOTADO": "Agotado", "CRITICO": "Crítico", "BAJO": "Bajo"}


class EventoStockSchema(Schema):
    producto_id = fields.Integer(required=True)
    stock_anterior = fields.Integer(required=True)
    stock_actual = fields.Integer(required=True)
    stock_minimo = fields.Integer(required=True)


def clasificar(stock, minimo):
    if stock == 0:
        return "AGOTADO"
    if stock <= minimo * 0.5:
        return "CRITICO"
    return "BAJO"


@interno.route("/stock-bajo")
class EventoStockBajo(MethodView):
    @interno.arguments(EventoStockSchema)
    @interno.response(202)
    def post(self, evento):
        """Evento de Inventario: un repuesto cruzó su stock mínimo"""
        producto = fuentes.productos([evento["producto_id"]]).get(evento["producto_id"], {})
        nombre = producto.get("nombre") or f"Producto {evento['producto_id']}"
        estado = clasificar(evento["stock_actual"], evento["stock_minimo"])
        aviso = {
            "titulo": f"Stock {ETIQUETAS[estado].lower()}: {nombre}"[:120],
            "cuerpo": (f"Quedan {evento['stock_actual']} unidades (mínimo {evento['stock_minimo']}). "
                       f"SKU {producto.get('codigo_sku', '—')}. Hay que reabastecer."),
            "tipo": "STOCK_BAJO",
            "producto_id": evento["producto_id"],
            "estado_alerta": estado,
            "url": "/",
        }
        llamar_servicio("notificaciones", "POST",
                        f"{current_app.config['NOTIFICACIONES_URL']}/internal/notificar", json=aviso)
        obtener_logger(current_app).info("alerta de stock enviada a notificaciones",
                                         extra={"datos": {"producto_id": evento["producto_id"], "estado": estado}})
        return {"mensaje": "Alerta enviada", "estado": estado}
