# Imagen de la interfaz web para Kubernetes (en Docker Compose se montan los archivos como volúmenes).
FROM nginx:stable-alpine
COPY nginx-k8s.conf /etc/nginx/conf.d/default.conf
COPY index.html estilos.css panel.js logo.png taller.png sw.js notificaciones.js notificaciones.css /usr/share/nginx/html/
EXPOSE 80
