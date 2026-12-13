"""Carga N productos de prueba por el Gateway para medir con un catálogo de tamaño realista.

Uso: python cargar_catalogo.py --host http://localhost:8000 --cantidad 600
"""
import argparse
import random
import uuid

import requests

parser = argparse.ArgumentParser()
parser.add_argument("--host", default="http://localhost:8000")
parser.add_argument("--cantidad", type=int, default=600)
args = parser.parse_args()

s = requests.Session()
token = s.post(f"{args.host}/api/auth/login",
               json={"correo": "admin@motopartes.com", "password": "Admin12345"}).json()["token"]
s.headers["Authorization"] = f"Bearer {token}"
subcategorias = [c["id"] for c in s.get(f"{args.host}/api/catalogo/categorias").json() if c["padre_id"]]
modelos = [m["id"] for m in s.get(f"{args.host}/api/catalogo/modelos").json()]

creados = 0
for _ in range(args.cantidad):
    sku = f"CAT-{uuid.uuid4().hex[:8].upper()}"
    costo = random.randint(5, 200) * 1000
    r = s.post(f"{args.host}/api/catalogo/productos", json={
        "codigo_sku": sku, "nombre": f"Repuesto de prueba {sku}", "categoria_id": random.choice(subcategorias),
        "precio_costo": costo, "precio_venta": round(costo * 1.4), "proveedor_id": random.randint(1, 3),
        "modelos_ids": random.sample(modelos, 2),
    })
    creados += r.status_code == 201
print(f"Productos creados: {creados}")
