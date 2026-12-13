"""Endpoints del servicio de Reportes y Alertas: RF09, RF11 y RF14.

Este servicio no tiene base de datos: compone la información que entregan
Inventario (saldos, umbrales, movimientos) y Catálogo (datos del producto)."""
import math
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from flask import current_app, g, request
from flask.views import MethodView
from flask_smorest import Blueprint
from marshmallow import Schema, fields, validate

from . import fuentes
from .common import requiere_rol
from .rendimiento import cache, en_paralelo

blp = Blueprint("reportes", __name__, url_prefix="/api/reportes",
                description="Alertas de stock, reportes de inventario y dashboard")


class PaginaArgs(Schema):
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    limit = fields.Integer(load_default=50, validate=validate.Range(min=1, max=500))


class ExistenciasArgs(PaginaArgs):
    bodega_id = fields.Integer()
    categoria = fields.String()


class RotacionArgs(Schema):
    dias = fields.Integer(load_default=30, validate=validate.Range(min=1, max=365))
    top = fields.Integer(load_default=5, validate=validate.Range(min=1, max=50))


def _paginar_lista(elementos, page, limit):
    return {
        "pagina_actual": page,
        "total_paginas": max(1, math.ceil(len(elementos) / limit)),
        "total_registros": len(elementos),
        "data": elementos[(page - 1) * limit: page * limit],
    }


def _info(producto):
    return {k: producto.get(k) for k in ("codigo_sku", "nombre", "categoria")} if producto else {
        "codigo_sku": None, "nombre": "(producto no encontrado en catálogo)", "categoria": None
    }


def _con_cache(calcular):
    """Aplica la caché del reporte; la clave es la ruta con sus parámetros."""
    clave = request.full_path
    valor, g.cache_hit = cache.obtener(clave, current_app.config["CACHE_SEGUNDOS"], calcular)
    return valor


def _stock_por_producto(bodega_id=None, existencias=None):
    por_producto = defaultdict(lambda: {"stock_total": 0, "desglose_bodegas": []})
    for e in existencias if existencias is not None else fuentes.existencias():
        if bodega_id and e["bodega_id"] != bodega_id:
            continue
        registro = por_producto[e["producto_id"]]
        registro["stock_total"] += e["cantidad"]
        registro["desglose_bodegas"].append(
            {"bodega_id": e["bodega_id"], "nombre": e["bodega"], "cantidad": e["cantidad"]}
        )
    return por_producto


@blp.route("/alertas/stock-bajo")
class Alertas(MethodView):
    @blp.arguments(PaginaArgs, location="query")
    @blp.response(200)
    @requiere_rol()
    def get(self, args):
        """RF09 - Productos con stock por debajo del umbral mínimo"""
        return _con_cache(lambda: self._calcular(args))

    @staticmethod
    def _calcular(args):
        alertas = fuentes.alertas_inventario(solo_stock_bajo=True)
        catalogo = fuentes.productos([a["producto_id"] for a in alertas])
        prioridad = {"AGOTADO": 0, "CRITICO": 1, "BAJO": 2}
        datos = sorted(
            (
                {
                    "producto_id": a["producto_id"],
                    **_info(catalogo.get(a["producto_id"])),
                    "stock_total": a["stock_total"],
                    "stock_minimo": a["stock_minimo_configurado"],
                    "faltante": max(0, a["stock_minimo_configurado"] - a["stock_total"]),
                    "estado_alerta": a["estado_alerta"],
                    "desglose_bodegas": a["desglose_bodegas"],
                }
                for a in alertas
            ),
            key=lambda x: (prioridad.get(x["estado_alerta"], 9), x["producto_id"]),
        )
        resumen = defaultdict(int)
        for d in datos:
            resumen[d["estado_alerta"]] += 1
        respuesta = _paginar_lista(datos, args["page"], args["limit"])
        respuesta["resumen"] = dict(resumen)
        return respuesta


@blp.route("/existencias")
class Existencias(MethodView):
    @blp.arguments(ExistenciasArgs, location="query")
    @blp.response(200)
    @requiere_rol()
    def get(self, args):
        """RF11 - Existencias actuales por producto (con desglose por bodega)"""
        return _con_cache(lambda: self._calcular(args))

    @staticmethod
    def _calcular(args):
        stock = _stock_por_producto(args.get("bodega_id"))
        catalogo = fuentes.productos(list(stock))
        datos = []
        for producto_id, registro in sorted(stock.items()):
            info = _info(catalogo.get(producto_id))
            if args.get("categoria") and (info["categoria"] or "").lower() != args["categoria"].lower():
                continue
            datos.append({"producto_id": producto_id, **info, **registro})
        return _paginar_lista(datos, args["page"], args["limit"])


def _valorizacion(stock=None, catalogo=None):
    if stock is None:
        stock = _stock_por_producto()
    if catalogo is None:
        catalogo = fuentes.productos(list(stock))
    productos, por_bodega, por_categoria = [], defaultdict(float), defaultdict(float)
    for producto_id, registro in sorted(stock.items()):
        producto = catalogo.get(producto_id) or {}
        costo = float(producto.get("precio_costo") or 0)
        valor = registro["stock_total"] * costo
        productos.append({
            "producto_id": producto_id, **_info(producto or None),
            "stock_total": registro["stock_total"], "precio_costo": costo, "valor": round(valor, 2),
        })
        por_categoria[producto.get("categoria") or "Sin categoría"] += valor
        for d in registro["desglose_bodegas"]:
            por_bodega[d["nombre"]] += d["cantidad"] * costo
    productos.sort(key=lambda p: p["valor"], reverse=True)
    return {
        "valor_total": round(sum(p["valor"] for p in productos), 2),
        "moneda": "COP",
        "por_bodega": {k: round(v, 2) for k, v in por_bodega.items()},
        "por_categoria": {k: round(v, 2) for k, v in sorted(por_categoria.items(), key=lambda x: -x[1])},
        "productos": productos,
    }


@blp.route("/valorizacion")
class Valorizacion(MethodView):
    @blp.response(200)
    @requiere_rol()
    def get(self):
        """RF11 - Valorización del inventario a precio de costo"""
        return _con_cache(_valorizacion)


def _desde(dias):
    return datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=dias)


def _rotacion(dias, top, salidas=None, stock=None, catalogo=None):
    """Mayor y menor rotación entre los productos que tienen stock o tuvieron salidas.

    Optimización (Entrega 4): antes se descargaba el catálogo completo para cada
    cálculo; ahora solo se consultan los productos que tienen algo que medir (un
    producto sin stock y sin salidas no tiene rotación)."""
    desde = _desde(dias)
    if salidas is None or stock is None:
        resumen, existencias = en_paralelo(
            lambda: fuentes.resumen_movimientos("SALIDA", desde), fuentes.existencias)
        salidas = {r["producto_id"]: r["cantidad_total"] for r in resumen}
        stock = _stock_por_producto(existencias=existencias)
    ids = set(stock) | set(salidas)
    if catalogo is None:
        catalogo = fuentes.productos(ids)
    filas = []
    for producto_id in sorted(ids):
        vendidas = salidas.get(producto_id, 0)
        actual = stock.get(producto_id, {}).get("stock_total", 0)
        filas.append({
            "producto_id": producto_id, **_info(catalogo.get(producto_id)),
            "unidades_salida": vendidas,
            "stock_actual": actual,
            # Índice simple: unidades que salieron por cada unidad en stock durante el periodo
            "indice_rotacion": round(vendidas / actual, 2) if actual else (None if vendidas == 0 else vendidas),
        })
    mayor = sorted(filas, key=lambda f: (-f["unidades_salida"], f["producto_id"]))[:top]
    menor = sorted(filas, key=lambda f: (f["unidades_salida"], -f["stock_actual"]))[:top]
    return {"periodo_dias": dias, "desde": desde.isoformat(), "mayor_rotacion": mayor, "menor_rotacion": menor}


@blp.route("/rotacion")
class Rotacion(MethodView):
    @blp.arguments(RotacionArgs, location="query")
    @blp.response(200)
    @requiere_rol()
    def get(self, args):
        """RF11 - Productos con mayor y menor rotación en el periodo"""
        return _con_cache(lambda: _rotacion(args["dias"], args["top"]))


@blp.route("/dashboard")
class Dashboard(MethodView):
    @blp.response(200)
    @requiere_rol()
    def get(self):
        """RF14 - Indicadores clave del inventario"""
        return _con_cache(_calcular_dashboard)


def _calcular_dashboard():
    # Las tres consultas a Inventario se hacen al mismo tiempo (antes: una tras otra)
    existencias, alertas, resumen = en_paralelo(
        fuentes.existencias,
        lambda: fuentes.alertas_inventario(solo_stock_bajo=True),
        lambda: fuentes.resumen_movimientos("SALIDA", _desde(30)),
    )
    stock = _stock_por_producto(existencias=existencias)
    salidas = {r["producto_id"]: r["cantidad_total"] for r in resumen}
    # Una sola consulta a Catálogo con todos los productos que necesitan los tres cálculos
    catalogo = fuentes.productos(set(stock) | set(salidas))
    valorizacion = _valorizacion(stock, catalogo)
    rotacion = _rotacion(30, 5, salidas, stock, catalogo)
    estados = defaultdict(int)
    for a in alertas:
        estados[a["estado_alerta"]] += 1
    con_stock = [p for p in valorizacion["productos"] if p["stock_total"] > 0]
    return {
        "generado_en": datetime.now(timezone.utc).isoformat(),
        "valor_total_inventario": valorizacion["valor_total"],
        "unidades_en_stock": sum(p["stock_total"] for p in con_stock),
        "productos_con_stock": len(con_stock),
        "productos_en_alerta": len(alertas),
        "quiebres_de_stock": estados.get("AGOTADO", 0),
        "alertas_por_estado": dict(estados),
        "valor_por_bodega": valorizacion["por_bodega"],
        "top_mayor_rotacion": rotacion["mayor_rotacion"],
        "top_menor_rotacion": rotacion["menor_rotacion"],
    }
