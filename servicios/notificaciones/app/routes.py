"""Endpoints del servicio de Notificaciones Push."""
from flask import request
from flask.views import MethodView
from flask_smorest import Blueprint, abort
from marshmallow import Schema, fields, validate

from .common import ROL_ADMIN, requiere_rol, usuario_actual
from .models import Notificacion, Suscripcion, db
from .push import clave_publica, enviar_a_todos

blp = Blueprint("notificaciones", __name__, url_prefix="/api/notificaciones",
                description="Suscripciones Web Push e historial de avisos")


class ClavesSchema(Schema):
    p256dh = fields.String(required=True, validate=validate.Length(max=200))
    auth = fields.String(required=True, validate=validate.Length(max=100))


class SuscripcionSchema(Schema):
    """Formato estándar que entrega el navegador con PushSubscription.toJSON()."""
    endpoint = fields.Url(required=True, validate=validate.Length(max=700))
    keys = fields.Nested(ClavesSchema, required=True)
    expirationTime = fields.Raw(allow_none=True, load_default=None)


class BajaSchema(Schema):
    endpoint = fields.String(required=True)


class NotificacionSchema(Schema):
    id = fields.Integer()
    titulo = fields.String()
    cuerpo = fields.String()
    tipo = fields.String()
    producto_id = fields.Integer(allow_none=True)
    estado_alerta = fields.String(allow_none=True)
    enviadas = fields.Integer()
    fallidas = fields.Integer()
    creada_en = fields.DateTime()


class HistorialArgs(Schema):
    limit = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))


class AvisoSchema(Schema):
    titulo = fields.String(required=True, validate=validate.Length(min=3, max=120))
    cuerpo = fields.String(required=True, validate=validate.Length(min=3, max=300))
    tipo = fields.String(load_default="STOCK_BAJO", validate=validate.Length(max=30))
    producto_id = fields.Integer(allow_none=True, load_default=None)
    estado_alerta = fields.String(allow_none=True, load_default=None)
    url = fields.String(load_default="/")


@blp.route("/clave-publica")
class ClavePublica(MethodView):
    @blp.doc(security=[])
    def get(self):
        """Clave pública VAPID que el navegador necesita para suscribirse"""
        return {"clave_publica": clave_publica()}


@blp.route("/suscripciones")
class Suscripciones(MethodView):
    @blp.arguments(SuscripcionSchema)
    @blp.response(201)
    @requiere_rol()
    def post(self, datos):
        """Guarda (o reactiva) la suscripción push del navegador del usuario"""
        usuario = usuario_actual()
        suscripcion = Suscripcion.query.filter_by(endpoint=datos["endpoint"]).first() or Suscripcion(
            endpoint=datos["endpoint"])
        suscripcion.usuario_id = usuario["id"]
        suscripcion.correo = usuario["correo"]
        suscripcion.p256dh = datos["keys"]["p256dh"]
        suscripcion.auth = datos["keys"]["auth"]
        suscripcion.navegador = (request.headers.get("User-Agent") or "")[:200]
        suscripcion.activa = True
        db.session.add(suscripcion)
        db.session.commit()
        return {"mensaje": "Avisos activados en este dispositivo.", "suscripcion_id": suscripcion.id}

    @blp.arguments(BajaSchema)
    @blp.response(204)
    @requiere_rol()
    def delete(self, datos):
        """Desactiva la suscripción de este navegador"""
        suscripcion = Suscripcion.query.filter_by(endpoint=datos["endpoint"]).first()
        if suscripcion:
            suscripcion.activa = False
            db.session.commit()


@blp.route("/historial")
class Historial(MethodView):
    @blp.arguments(HistorialArgs, location="query")
    @blp.response(200, NotificacionSchema(many=True))
    @requiere_rol()
    def get(self, args):
        """Últimos avisos enviados (campanita de la interfaz)"""
        return Notificacion.query.order_by(Notificacion.id.desc()).limit(args["limit"]).all()


@blp.route("/prueba")
class Prueba(MethodView):
    @blp.response(201, NotificacionSchema)
    @requiere_rol(ROL_ADMIN)
    def post(self):
        """Envía un aviso de prueba a todos los dispositivos suscritos"""
        return enviar_a_todos("MotoPartes Andina · Prueba", "Los avisos push funcionan en este dispositivo.",
                              tipo="PRUEBA")


@blp.route("/estado")
class Estado(MethodView):
    @requiere_rol()
    def get(self):
        """Cantidad de dispositivos suscritos (total y del usuario actual)"""
        usuario = usuario_actual()
        activas = Suscripcion.query.filter_by(activa=True)
        return {"suscripciones_activas": activas.count(),
                "mis_suscripciones": activas.filter_by(usuario_id=usuario["id"]).count()}


# --------------------------------------------------------------------------
# Interno (NO expuesto por el Gateway): Reportes y Alertas pide enviar un aviso
# --------------------------------------------------------------------------
interno = Blueprint("interno", __name__, url_prefix="/internal", description="Uso interno entre servicios")


@interno.route("/notificar")
class Notificar(MethodView):
    @interno.arguments(AvisoSchema)
    @interno.response(201, NotificacionSchema)
    def post(self, datos):
        """Registra el aviso en el historial y lo envía por Web Push"""
        if not datos["titulo"].strip():
            abort(422, message="El título es obligatorio.")
        return enviar_a_todos(**datos)
