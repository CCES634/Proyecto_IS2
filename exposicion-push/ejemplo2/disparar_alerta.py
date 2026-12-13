"""Dispara el EVENTO del ejemplo 2: una salida de bodega que deja un repuesto por debajo de su mínimo.

Sirve para la demo con la página CERRADA: la notificación igual aparece en el sistema operativo.
Si el repuesto ya estaba por debajo del mínimo, primero registra una entrada para subirlo y que
la salida vuelva a "cruzar" el mínimo (solo se avisa cuando se cruza, no en cada salida).

Uso:  python disparar_alerta.py                    (Filtro de aceite Honda, producto 2)
      python disparar_alerta.py --producto 6       (Bujía)
      python disparar_alerta.py --gateway http://<ip>:30080
"""
import argparse

import requests

parser = argparse.ArgumentParser()
parser.add_argument("--gateway", default="http://localhost:8000")
parser.add_argument("--producto", type=int, default=2)
args = parser.parse_args()
G = args.gateway.rstrip("/")

s = requests.Session()
s.headers["Authorization"] = "Bearer " + s.post(
    f"{G}/api/auth/login", json={"correo": "admin@motopartes.com", "password": "Admin12345"}).json()["token"]

stock = s.get(f"{G}/api/inventario/existencias/producto/{args.producto}").json()
minimo = stock["stock_minimo_configurado"]
if minimo is None or minimo < 2:
    raise SystemExit("Ese producto no tiene un stock mínimo útil. Configúralo en la interfaz (Catálogo → Mínimo).")

if stock["stock_total"] < minimo + 2:  # subirlo por encima del mínimo para poder cruzarlo
    faltan = minimo + 5 - stock["stock_total"]
    s.post(f"{G}/api/inventario/movimientos/entradas", json={
        "bodega_id": 1, "observacion": "Reposición para la demo",
        "detalles": [{"producto_id": args.producto, "cantidad": faltan}]}).raise_for_status()
    stock = s.get(f"{G}/api/inventario/existencias/producto/{args.producto}").json()
    print(f"Reposición: el producto quedó con {stock['stock_total']} unidades (mínimo {minimo}).")

por_sacar = stock["stock_total"] - (minimo - 2)  # dejarlo 2 unidades por debajo del mínimo
for bodega in stock["desglose_bodegas"]:
    cantidad = min(por_sacar, bodega["cantidad"])
    if cantidad <= 0:
        break
    r = s.post(f"{G}/api/inventario/movimientos/salidas", json={
        "bodega_id": bodega["bodega_id"], "observacion": "Venta de mostrador (demo)",
        "detalles": [{"producto_id": args.producto, "cantidad": cantidad}]})
    r.raise_for_status()
    print(f"Salida de {cantidad} unidades en {bodega['nombre']}: {r.json()['transaccion_id']}")
    por_sacar -= cantidad

final = s.get(f"{G}/api/inventario/existencias/producto/{args.producto}").json()
print(f"Quedan {final['stock_total']} unidades (mínimo {minimo}) → estado {final['estado_alerta']}. "
      "Debe llegar la notificación push.")
