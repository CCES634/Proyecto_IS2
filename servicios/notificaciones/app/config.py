import os


class Config:
    SERVICIO = "notificaciones"

    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", "sqlite:///notificaciones.db")
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True, "pool_recycle": 280}
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Web Push (VAPID): identifica a nuestro servidor ante el servicio push del navegador.
    # Si no se configuran claves, el servicio las genera la primera vez y las guarda en su base de datos.
    VAPID_CLAVE_PRIVADA_PEM = os.getenv("VAPID_CLAVE_PRIVADA_PEM", "")
    VAPID_CONTACTO = os.getenv("VAPID_CONTACTO", "mailto:inventario@motopartes.com")
    PUSH_TTL_SEGUNDOS = int(os.getenv("PUSH_TTL_SEGUNDOS", "86400"))  # cuánto guarda el aviso el servicio push

    API_TITLE = "Servicio de Notificaciones Push - MotoPartes Andina"
    API_VERSION = "1.0.0"
    OPENAPI_VERSION = "3.0.3"
    OPENAPI_URL_PREFIX = "/api/notificaciones/docs"
    OPENAPI_SWAGGER_UI_PATH = "/"
    OPENAPI_SWAGGER_UI_URL = "https://cdn.jsdelivr.net/npm/swagger-ui-dist/"
    API_SPEC_OPTIONS = {
        "components": {
            "securitySchemes": {
                "bearerAuth": {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
            }
        },
        "security": [{"bearerAuth": []}],
    }
