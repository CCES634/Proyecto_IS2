/* Notificaciones push en la interfaz (ejemplo 2 de la exposición).
 * Usa las funciones y variables de panel.js (api, sesion, aviso, $), que se cargan antes.
 *  1. "Activar avisos": pide el permiso al usuario (en contexto, al pulsar el botón), registra el
 *     service worker, crea la suscripción push con la clave pública VAPID y la guarda en el servidor.
 *  2. Campanita: historial de avisos enviados, con contador de no leídos. */
"use strict";
(() => {
  const soportado = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const CLAVE_VISTOS = "motopartes.avisos.vistos";
  const cabecera = $("#panel header");

  const activar = document.createElement("button");
  activar.type = "button";
  activar.id = "activar-avisos";
  const campana = document.createElement("button");
  campana.type = "button";
  campana.id = "campana";
  campana.title = "Avisos de stock";
  campana.setAttribute("aria-label", "Avisos de stock");
  campana.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8 M10 20a2 2 0 0 0 4 0"/></svg><span id="contador-avisos" hidden></span>';
  const lista = document.createElement("section");
  lista.id = "lista-avisos";
  lista.hidden = true;
  cabecera.insertBefore(activar, $("#clave"));
  cabecera.insertBefore(campana, activar);
  document.body.append(lista);

  let registro = null;

  // La clave VAPID llega en base64url y pushManager.subscribe la necesita en bytes
  const aBytes = (base64) => {
    const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
    const binario = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binario, (c) => c.charCodeAt(0));
  };
  const vistos = () => Number(localStorage.getItem(CLAVE_VISTOS) || 0);

  async function suscripcionActual() {
    if (!registro) return null;
    return registro.pushManager.getSubscription();
  }

  async function pintarBoton() {
    if (!soportado) {
      activar.textContent = "Avisos no disponibles";
      activar.disabled = true;
      return;
    }
    if (Notification.permission === "denied") {
      activar.textContent = "Avisos bloqueados";
      activar.title = "Actívalos en la configuración del sitio en el navegador";
      activar.disabled = true;
      return;
    }
    const activa = await suscripcionActual();
    activar.textContent = activa ? "Avisos activos ✓" : "Activar avisos";
    activar.dataset.activo = activa ? "1" : "";
  }

  activar.onclick = async () => {
    activar.disabled = true;
    try {
      if (activar.dataset.activo) {
        const suscripcion = await suscripcionActual();
        if (suscripcion) {
          await api("notificaciones/suscripciones", "DELETE", { endpoint: suscripcion.endpoint });
          await suscripcion.unsubscribe();
        }
        aviso.textContent = "Avisos desactivados en este dispositivo.";
        return;
      }
      // El permiso se pide solo cuando el usuario lo decide (buena práctica: permiso en contexto)
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        aviso.textContent = "Sin permiso no podemos avisarte cuando un repuesto se esté agotando.";
        return;
      }
      const { clave_publica } = await api("notificaciones/clave-publica");
      const suscripcion = await registro.pushManager.subscribe({
        userVisibleOnly: true, // cada aviso debe mostrarse al usuario
        applicationServerKey: aBytes(clave_publica),
      });
      const respuesta = await api("notificaciones/suscripciones", "POST", suscripcion.toJSON());
      aviso.textContent = respuesta.mensaje;
    } catch (error) {
      aviso.textContent = "No se pudieron activar los avisos: " + error.message;
    } finally {
      activar.disabled = false;
      pintarBoton();
    }
  };

  async function actualizarContador() {
    if (!sesion) return [];
    const avisos = await api("notificaciones/historial?limit=15");
    const nuevos = avisos.filter((a) => a.id > vistos()).length;
    const contador = $("#contador-avisos");
    contador.textContent = nuevos > 9 ? "9+" : nuevos;
    contador.hidden = nuevos === 0;
    return avisos;
  }

  function pintarLista(avisos) {
    lista.replaceChildren();
    const titulo = document.createElement("h2");
    titulo.textContent = "Avisos de stock";
    lista.append(titulo);
    if (!avisos.length) {
      const vacio = document.createElement("p");
      vacio.textContent = "Todavía no hay avisos.";
      lista.append(vacio);
    }
    for (const a of avisos) {
      const item = document.createElement("article");
      item.className = "aviso-item estado-" + (a.estado_alerta || a.tipo);
      const fecha = new Date(a.creada_en + "Z").toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
      for (const [etiqueta, texto] of [["strong", a.titulo], ["p", a.cuerpo], ["small", fecha]]) {
        const nodo = document.createElement(etiqueta);
        nodo.textContent = texto;
        item.append(nodo);
      }
      lista.append(item);
    }
  }

  campana.onclick = async () => {
    lista.hidden = !lista.hidden;
    if (lista.hidden) return;
    try {
      const avisos = await actualizarContador();
      pintarLista(avisos);
      if (avisos.length) localStorage.setItem(CLAVE_VISTOS, String(avisos[0].id));
      $("#contador-avisos").hidden = true;
    } catch (error) {
      aviso.textContent = error.message;
    }
  };
  document.addEventListener("click", (e) => {
    if (!lista.hidden && !lista.contains(e.target) && !campana.contains(e.target)) lista.hidden = true;
  });

  // El service worker avisa cuando llega un push con la página abierta → se actualiza la campanita
  if (soportado) {
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.tipo === "aviso") actualizarContador().catch(() => {});
    });
  }

  // Al iniciar sesión (cuando se muestra el panel) se preparan el botón y el contador
  new MutationObserver(async () => {
    if ($("#panel").hidden || !sesion) {
      lista.hidden = true;
      return;
    }
    if (soportado && !registro) {
      try { registro = await navigator.serviceWorker.register("/sw.js"); } catch { registro = null; }
    }
    pintarBoton();
    actualizarContador().catch(() => {});
  }).observe($("#panel"), { attributes: true, attributeFilter: ["hidden"] });
})();
