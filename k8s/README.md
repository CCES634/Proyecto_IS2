# Despliegue en Kubernetes

| Manifiesto | Recursos | Función |
|---|---|---|
| `namespace.yaml` | Namespace `motopartes` | Agrupa los recursos del sistema |
| `configmap.yaml` | ConfigMap | URLs internas de los servicios y variables no sensibles |
| `secret.yaml` | Secret | JWT, contraseñas y cadenas de conexión de cada base |
| `mysql.yaml` | 4 StatefulSets + 4 Services headless + PVC 2Gi c/u | Una instancia MySQL por microservicio (usuarios, catálogo, inventario, compras) |
| `autenticacion.yaml` | Deployment + Service ClusterIP + HPA | Usuarios y Autenticación (1 a 4 réplicas, el login usa mucha CPU) |
| `catalogo.yaml` | Deployment + Service ClusterIP + HPA | Catálogo (2 a 5 réplicas) |
| `inventario.yaml` | Deployment + Service ClusterIP + HPA | Inventario (2 a 5 réplicas, el de mayor carga) |
| `compras.yaml` | Deployment + Service ClusterIP | Compras y Proveedores |
| `reportes.yaml` | Deployment + Service ClusterIP | Reportes y Alertas |
| `gateway.yaml` | Deployment + Service **NodePort 30080** + HPA | API Gateway: único punto de entrada a la API |
| `interfaz.yaml` | Deployment + Service **NodePort 30081** | Interfaz web (nginx); reenvía `/api/` al Gateway |
| `kustomization.yaml` | — | Permite aplicar todo con `kubectl apply -k k8s/` |

Decisiones:

- **Service Discovery:** cada Deployment tiene un Service con el mismo nombre; los servicios se llaman por DNS
  interno (`http://inventario:5000`). Las URLs están en el ConfigMap.
- **Redes:** solo la interfaz (30081) y el Gateway (30080) son `NodePort`; los microservicios y las bases son `ClusterIP` (no accesibles desde fuera del clúster).
- **Volúmenes:** cada MySQL usa un `PersistentVolumeClaim` (`volumeClaimTemplates`); los datos sobreviven a reinicios del pod.
- **Variables de entorno:** `envFrom` del ConfigMap + `secretKeyRef` para credenciales.
- **Salud:** `readinessProbe` y `livenessProbe` sobre `/health` (los servicios con BD verifican la conexión).
- **Escalado:** HPA por CPU para Gateway, Catálogo, Inventario (70 %) y Usuarios (60 %). Requiere `metrics-server`.
- **Actualizaciones:** `RollingUpdate` con `maxUnavailable: 0` para no cortar el servicio al desplegar.

## Pasos (minikube)

```bash
minikube start --cpus 4 --memory 6g
minikube addons enable metrics-server

# Construir las imágenes dentro del Docker de minikube (no hace falta subirlas a un registro)
eval $(minikube docker-env)
for s in gateway usuarios catalogo inventario compras reportes; do
  docker build -t motopartes/$s:1.0 ../servicios/$s
done
docker build -t motopartes/interfaz:1.0 ../interfaz

kubectl apply -k .
kubectl get pods -n motopartes -w
```

En Windows (PowerShell) el paso de `docker-env` es:

```powershell
& minikube -p minikube docker-env --shell powershell | Invoke-Expression
foreach ($s in "gateway","usuarios","catalogo","inventario","compras","reportes") { docker build -t "motopartes/${s}:1.0" "..\servicios\$s" }
docker build -t motopartes/interfaz:1.0 ..\interfaz
```

URL del Gateway: `http://$(minikube ip):30080` (con el driver Docker en Windows/Mac puede ser necesario
`minikube service gateway -n motopartes --url`).

## Comandos útiles para la demo

```bash
kubectl get all -n motopartes
kubectl get hpa -n motopartes
kubectl scale deployment inventario --replicas=3 -n motopartes
kubectl logs -n motopartes -l app=gateway --tail=20
kubectl delete pod -n motopartes -l app=reportes   # Kubernetes lo recrea solo
kubectl rollout restart deployment catalogo -n motopartes
```
