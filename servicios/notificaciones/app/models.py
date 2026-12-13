from datetime import datetime, timezone

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def ahora():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ClaveVapid(db.Model):
    """Par de claves VAPID del servidor (se genera una sola vez)."""
    __tablename__ = "claves_vapid"

    id = db.Column(db.Integer, primary_key=True)
    privada_pem = db.Column(db.Text, nullable=False)
    publica = db.Column(db.String(120), nullable=False)  # base64url, la que usa el navegador


class Suscripcion(db.Model):
    """Suscripción push de un navegador: a dónde y con qué claves cifrar los avisos para ese dispositivo."""
    __tablename__ = "suscripciones"

    id = db.Column(db.Integer, primary_key=True)
    usuario_id = db.Column(db.Integer, nullable=False, index=True)  # pertenece a Usuarios (sin llave foránea)
    correo = db.Column(db.String(120))
    endpoint = db.Column(db.String(700), nullable=False, unique=True)
    p256dh = db.Column(db.String(200), nullable=False)
    auth = db.Column(db.String(100), nullable=False)
    navegador = db.Column(db.String(200))
    activa = db.Column(db.Boolean, nullable=False, default=True)
    creada_en = db.Column(db.DateTime, nullable=False, default=ahora)


class Notificacion(db.Model):
    """Historial de avisos enviados (lo que muestra la campanita)."""
    __tablename__ = "notificaciones"

    id = db.Column(db.Integer, primary_key=True)
    titulo = db.Column(db.String(120), nullable=False)
    cuerpo = db.Column(db.String(300), nullable=False)
    tipo = db.Column(db.String(30), nullable=False, default="STOCK_BAJO")
    producto_id = db.Column(db.Integer)
    estado_alerta = db.Column(db.String(20))
    enviadas = db.Column(db.Integer, nullable=False, default=0)
    fallidas = db.Column(db.Integer, nullable=False, default=0)
    creada_en = db.Column(db.DateTime, nullable=False, default=ahora, index=True)
