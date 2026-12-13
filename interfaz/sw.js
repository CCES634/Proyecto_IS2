/* Service worker de MotoPartes Andina (ejemplo 2 de notificaciones push).
 * El navegador lo mantiene registrado aunque la página esté cerrada. Cuando el servicio push
 * del navegador entrega un aviso, se ejecuta el evento "push" y se muestra la notificación
 * del sistema operativo. */
"use strict";

self.addEventListener("push", (evento) => {
  const datos = evento.data ? evento.data.json() : { titulo: "MotoPartes Andina", cuerpo: "Tienes un aviso nuevo." };
  evento.waitUntil((async () => {
    await self.registration.showNotification(datos.titulo, {
      body: datos.cuerpo,
      icon: "/logo.png",
      tag: "aviso-" + (datos.producto_id ?? datos.id), // un aviso por repuesto: el nuevo reemplaza al anterior
      renotify: true,
      data: { url: datos.url || "/" },
    });
    // Si la interfaz está abierta, se le avisa para que actualice la campanita
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    ventanas.forEach((ventana) => ventana.postMessage({ tipo: "aviso", datos }));
  })());
});

// Al hacer clic en la notificación se abre (o se enfoca) la interfaz
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const abierta = ventanas.find((ventana) => "focus" in ventana);
    return abierta ? abierta.focus() : self.clients.openWindow(evento.notification.data.url);
  })());
});
