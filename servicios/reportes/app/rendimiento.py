"""Optimizaciones de rendimiento de Reportes (Entrega 4).

1. en_paralelo(): hace varias consultas a Inventario y Catálogo al mismo tiempo
   en lugar de una tras otra. El tiempo total pasa a ser el de la consulta más
   lenta y no la suma de todas.
2. CacheTTL: guarda el resultado de un reporte durante unos segundos. Si 100
   personas abren el dashboard a la vez, se calcula una sola vez y los demás
   reciben la copia guardada. Los reportes pueden tener hasta CACHE_SEGUNDOS de
   antigüedad, algo aceptable para indicadores (no para registrar movimientos).
"""
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from flask import copy_current_request_context, g

_hilos = ThreadPoolExecutor(max_workers=16, thread_name_prefix="consulta")


def en_paralelo(*funciones):
    """Ejecuta las funciones al mismo tiempo y devuelve sus resultados en el mismo orden."""
    request_id = g.get("request_id", "")

    def preparar(funcion):
        @copy_current_request_context
        def tarea():
            g.request_id = request_id  # mantiene la trazabilidad en los logs de los otros servicios
            return funcion()
        return tarea

    futuros = [_hilos.submit(preparar(f)) for f in funciones]
    return [futuro.result() for futuro in futuros]


class CacheTTL:
    """Caché en memoria con expiración (TTL). Un solo cálculo por clave aunque lleguen
    muchas peticiones al mismo tiempo (las demás esperan y reutilizan el resultado)."""

    def __init__(self):
        self._datos = {}
        self._candados = {}
        self._candado = threading.Lock()

    def _vigente(self, clave):
        entrada = self._datos.get(clave)
        if entrada and entrada[0] > time.monotonic():
            return entrada
        return None

    def obtener(self, clave, segundos, calcular):
        """Devuelve (valor, vino_de_cache)."""
        if segundos <= 0:
            return calcular(), False
        with self._candado:
            entrada = self._vigente(clave)
            if entrada:
                return entrada[1], True
            candado_clave = self._candados.setdefault(clave, threading.Lock())
        with candado_clave:
            with self._candado:
                entrada = self._vigente(clave)
                if entrada:
                    return entrada[1], True
            valor = calcular()
            with self._candado:
                self._datos[clave] = (time.monotonic() + segundos, valor)
            return valor, False


cache = CacheTTL()
