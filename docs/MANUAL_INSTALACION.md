# Manual de instalación — MotoPartes Andina

Hay tres formas de ejecutar el sistema. La oficial del proyecto es **Kubernetes**; las otras dos son de apoyo para
desarrollo y pruebas locales.

| Opción | Para qué | Requisitos |
|---|---|---|
| A. Kubernetes (minikube) | Despliegue oficial, demo final, pruebas de rendimiento | Docker, minikube, kubectl |
| B. Docker Compose | Desarrollo local con MySQL | Docker Desktop (en Windows con WSL 2) |
| C. Solo Python (Windows) | Practicar sin Docker; usa SQLite en lugar de MySQL | Python 3.11+ |

Usuario inicial en todas las opciones: **admin@motopartes.com / Admin12345** (rol ADMIN).

---

## A. Kubernetes con minikube

```bash
# 1. Clúster local con recursos suficientes y métricas para el escalado automático
minikube start --cpus 4 --memory 6g
minikube addons enable metrics-server

# 2. Construir las imágenes dentro del Docker de minikube (no se suben a ningún registro)
eval $(minikube docker-env)
for s in gateway usuarios catalogo inventario compras reportes; do
  docker build -t motopartes/$s:1.0 servicios/$s
done
docker build -t motopartes/interfaz:1.0 interfaz

# 3. Desplegar todo y esperar a que los pods estén listos (las 4 bases MySQL tardan ~1 minuto)
kubectl apply -k k8s/
kubectl get pods -n motopartes -w

# 4. Abrir el sistema
minikube service interfaz -n motopartes --url    # interfaz web (o http://$(minikube ip):30081)
minikube service gateway -n motopartes --url     # API y Swagger (o http://$(minikube ip):30080)
```

En Windows (PowerShell), el paso 2 es:

```powershell
& minikube -p minikube docker-env --shell powershell | Invoke-Expression
foreach ($s in "gateway","usuarios","catalogo","inventario","compras","reportes") { docker build -t "motopartes/${s}:1.0" "servicios\$s" }
docker build -t motopartes/interfaz:1.0 interfaz
```

**Verificación:**

```bash
kubectl get all -n motopartes                         # 7 deployments, 4 statefulsets, services, HPA
python pruebas/flujo_demo.py http://<url-del-gateway> # debe terminar en "TODO CORRECTO"
```

**Comandos de operación:**

```bash
kubectl get hpa -n motopartes                               # escalado automático
kubectl scale deployment inventario --replicas=3 -n motopartes
kubectl logs -n motopartes -l app=gateway --tail=30          # logs (JSON)
kubectl delete pod -n motopartes -l app=reportes             # Kubernetes lo vuelve a crear
kubectl rollout restart deployment catalogo -n motopartes    # actualizar sin cortar el servicio
kubectl delete namespace motopartes                          # borrar todo
```

**Problemas frecuentes:**

| Síntoma | Causa y solución |
|---|---|
| Pods en `ErrImageNeverPull` / `ImagePullBackOff` | Las imágenes se construyeron fuera de minikube. Repetir el paso 2 después de `minikube docker-env`. |
| Servicios en `CrashLoopBackOff` los primeros minutos | MySQL todavía está iniciando; los servicios reintentan y Kubernetes los reinicia solo. Esperar. |
| `kubectl get hpa` muestra `<unknown>` | Falta `minikube addons enable metrics-server`. |
| No abre `http://<ip>:30081` en Windows/Mac | Con el driver Docker usar `minikube service interfaz -n motopartes --url` y dejar esa terminal abierta. |

---

## B. Docker Compose (desarrollo local)

```bash
docker compose up --build      # primera vez: varios minutos
# Interfaz web: http://127.0.0.1:8080 · API y Swagger: http://127.0.0.1:8000
python pruebas/flujo_demo.py   # en otra terminal
docker compose down            # detener (agregar -v para borrar los datos)
```

En Windows, Docker Desktop necesita **WSL 2** y la virtualización activada en la BIOS. Si Docker Desktop no abre:
`wsl --update` y `wsl --set-default-version 2` en PowerShell como administrador, y reiniciar.

---

## C. Solo con Python en Windows (sin Docker)

Doble clic en `scripts/iniciar_sin_docker.bat`. Instala las dependencias, abre una ventana por servicio, levanta el
Gateway en `http://localhost:8000`, la vista previa de la interfaz en `http://127.0.0.1:8080` y ejecuta la prueba de humo. Usa **SQLite** (un archivo por servicio) en lugar de
MySQL, por lo que sirve para practicar la demo, no para medir rendimiento.

---

## Pruebas

| Tipo | Ubicación | Cómo se ejecutan |
|---|---|---|
| Prueba de humo (flujo completo) | `pruebas/flujo_demo.py` | `python pruebas/flujo_demo.py <url-gateway>` |
| Rendimiento Manuela (MP-01 a MP-11) | `pruebas/rendimiento/manuela/` | `python ejecutar_pruebas.py --host <url-gateway>` |
| Rendimiento Cristian (CE-01 a CE-11) | `pruebas/rendimiento/cristian/` | ver su `ANALISIS.md` |
| E2E de la interfaz (MP-12 a MP-15) | `pruebas/e2e/` | `npm install` y `npx cypress run --config baseUrl=<url-interfaz>` |

## Variables de configuración principales

| Variable | Servicio | Valor por defecto |
|---|---|---|
| `DATABASE_URL` | Usuarios, Catálogo, Inventario, Compras | SQLite local (en K8s: Secret) |
| `JWT_SECRET` | Usuarios y Gateway (debe ser el mismo) | valor de desarrollo |
| `JWT_EXPIRACION_MINUTOS` | Usuarios | 60 |
| `USUARIOS_URL`, `CATALOGO_URL`, `INVENTARIO_URL`, `COMPRAS_URL`, `REPORTES_URL` | Gateway y servicios que consultan a otros | `http://localhost:500X` (en K8s: ConfigMap) |
| `REPORTES_CACHE_SEGUNDOS` | Reportes | 30 (0 desactiva la caché) |
| `MODO_DEMO` | Usuarios | `true`: la recuperación de contraseña devuelve el código en la respuesta |
| `DATOS_DEMO` | Catálogo, Inventario | `true`: carga datos de ejemplo si la base está vacía |
