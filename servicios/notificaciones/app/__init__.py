import time

from flask import Flask
from flask_smorest import Api
from sqlalchemy.exc import IntegrityError, OperationalError

from .common import configurar_logging, obtener_logger, registrar_health, registrar_manejo_errores
from .config import Config
from .models import db
from .push import asegurar_claves


def create_app(config=None):
    app = Flask(__name__)
    app.json.sort_keys = False
    app.config.from_object(Config)
    if config:
        app.config.update(config)

    configurar_logging(app, app.config["SERVICIO"])
    db.init_app(app)

    api = Api(app)
    from .routes import blp, interno

    api.register_blueprint(blp)
    api.register_blueprint(interno)
    registrar_manejo_errores(app, db)
    registrar_health(app, app.config["SERVICIO"], db)

    with app.app_context():
        inicializar_bd(app)
    return app


def inicializar_bd(app, intentos=30):
    """Crea las tablas y las claves VAPID; reintenta mientras MySQL arranca."""
    logger = obtener_logger(app)
    for intento in range(1, intentos + 1):
        try:
            db.create_all()
            asegurar_claves()
            logger.info("base de datos lista")
            db.session.remove()
            db.engine.dispose()
            return
        except (OperationalError, IntegrityError):
            db.session.rollback()
            logger.warning("base de datos no disponible, reintentando", extra={"datos": {"intento": intento}})
            time.sleep(2)
    raise RuntimeError("No fue posible conectarse a la base de datos")
