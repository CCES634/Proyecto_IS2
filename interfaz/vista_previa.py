"""Vista previa local. Ejecutar con Python 3 desde cualquier directorio."""
import argparse
import http.client
from functools import partial
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ARCHIVOS = {"/logo.png": ("logo.png", "image/png"), "/taller.png": ("taller.png", "image/png"), "/": ("index.html", "text/html"), "/panel.js": ("panel.js", "text/javascript"),
            "/estilos.css": ("estilos.css", "text/css"),
            "/notificaciones.js": ("notificaciones.js", "text/javascript"), "/sw.js": ("sw.js", "text/javascript"),
            "/notificaciones.css": ("notificaciones.css", "text/css")}
RAIZ = Path(__file__).resolve().parent


class Vista(BaseHTTPRequestHandler):
    def __init__(self, *args, gateway, **kwargs):
        self.gateway = gateway
        super().__init__(*args, **kwargs)

    def do_GET(self):
        recurso = ARCHIVOS.get(urlsplit(self.path).path)
        if recurso:
            nombre, tipo = recurso
            contenido = (RAIZ / nombre).read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", tipo if tipo.startswith("image/") else tipo + "; charset=utf-8")
            self.end_headers()
            self.wfile.write(contenido)
        else:
            self.consultar_gateway()

    def consultar_gateway(self):
        if not self.path.startswith("/api/"):
            self.send_error(404)
            return
        conexion = http.client.HTTPConnection(self.gateway.hostname, self.gateway.port, timeout=30)
        try:
            longitud = int(self.headers.get("Content-Length", 0))
            if not 0 <= longitud <= 100000:
                self.send_error(413)
                return
            cuerpo = self.rfile.read(longitud) if longitud else None
            cabeceras = {k: self.headers[k] for k in ("Authorization", "Content-Type") if k in self.headers}
            conexion.request(self.command, self.path, cuerpo, cabeceras)
            respuesta = conexion.getresponse()
            datos = respuesta.read()
            self.send_response(respuesta.status)
            self.send_header("Content-Type", respuesta.getheader("Content-Type", "application/json"))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(datos)
        except (OSError, http.client.HTTPException):
            self.send_error(502, "Gateway no disponible")
        finally:
            conexion.close()

    do_POST = consultar_gateway
    do_PATCH = consultar_gateway
    do_PUT = consultar_gateway
    do_DELETE = consultar_gateway


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gateway", default="http://localhost:8000")
    parser.add_argument("--puerto", type=int, default=8080)
    args = parser.parse_args()
    gateway = urlsplit(args.gateway)
    if gateway.scheme != "http" or not gateway.hostname or gateway.path not in ("", "/"):
        parser.error("Indica el origen HTTP del Gateway.")
    servidor = ThreadingHTTPServer(("127.0.0.1", args.puerto), partial(Vista, gateway=gateway))
    print(f"Vista previa en http://127.0.0.1:{args.puerto}", flush=True)
    servidor.serve_forever()
