from flask import Flask, g
from flask_smorest import Api

from .common import configurar_logging, registrar_health, registrar_manejo_errores
from .config import Config


def create_app(config=None):
    app = Flask(__name__)
    app.json.sort_keys = False  # respeta el orden de campos de los contratos
    app.config.from_object(Config)
    if config:
        app.config.update(config)

    configurar_logging(app, app.config["SERVICIO"])

    api = Api(app)
    from .routes import blp

    api.register_blueprint(blp)
    from .alertas_push import interno as eventos
    api.register_blueprint(eventos)
    registrar_manejo_errores(app)
    registrar_health(app, app.config["SERVICIO"])

    @app.after_request
    def _indicar_cache(respuesta):
        # Permite ver en las pruebas si la respuesta salió de la caché
        if "cache_hit" in g:
            respuesta.headers["X-Cache"] = "HIT" if g.cache_hit else "MISS"
        return respuesta

    return app
