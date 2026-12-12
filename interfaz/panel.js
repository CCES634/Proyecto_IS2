"use strict";
const $ = selector => document.querySelector(selector);
const contenido = $("#contenido");
const aviso = $("#aviso");
let sesion, seccion, pagina, filtros, revision = 0;
const formatos = new Intl.NumberFormat("es-CO", {style:"currency", currency:"COP", maximumFractionDigits:0});
const vistas = {
  "Catálogo": ["catalogo/productos", {codigo_sku:"SKU", nombre:"Repuesto", categoria:"Categoría", precio_venta:"Precio de venta", compatibilidad:"Compatibilidad"}],
  "Existencias": ["inventario/existencias", {producto_id:"ID producto", bodega:"Bodega", cantidad:"Unidades", costo_promedio:"Costo promedio"}],
  "Kardex": ["inventario/kardex", {codigo:"Movimiento", tipo:"Tipo", producto_id:"ID producto", cantidad:"Unidades", saldo_resultante:"Saldo", usuario_correo:"Responsable"}],
  "Compras": ["compras/ordenes", {codigo:"Orden", proveedor_id:"ID proveedor", estado:"Estado", total:"Total"}],
  "Alertas": ["reportes/alertas/stock-bajo", {codigo_sku:"SKU", nombre:"Repuesto", stock_total:"Existencias", stock_minimo:"Mínimo", estado_alerta:"Estado"}]
};
function elemento(tag, texto) {
  const nodo = document.createElement(tag);
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}
function boton(texto, accion) {
  const b = elemento("button", texto);
  b.type = "button";
  b.onclick = accion;
  return b;
}
function campo(form, etiqueta, nombre, tipo="text", obligatorio=false) {
  const label = elemento("label", etiqueta);
  const input = elemento("input");
  Object.assign(input, {name:nombre, type:tipo, required:obligatorio});
  label.append(input);
  form.append(label);
  return input;
}
function salir() {
  ++revision;
  sesion = null;
  $("#panel").hidden = true;
  $("#acceso").hidden = false;
  $("#identidad").textContent = "Gestión de inventario";
  contenido.replaceChildren();
  $("#login").reset();
}
async function api(ruta, metodo="GET", cuerpo) {
  const headers = {};
  if (sesion) headers.Authorization = "Bearer " + sesion.token;
  if (cuerpo) headers["Content-Type"] = "application/json";
  const respuesta = await fetch("/api/" + ruta, {method:metodo, headers, body:JSON.stringify(cuerpo)});
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !datos && respuesta.status !== 204) {
    if (respuesta.status === 401 && sesion) {
      salir();
      aviso.textContent = "La sesión venció. Ingresa de nuevo.";
    }
    throw Error(datos?.mensaje || datos?.message || "Verifica la conexión con el Gateway (HTTP " + respuesta.status + ").");
  }
  return datos;
}
$("#login").onsubmit = async e => {
  e.preventDefault();
  const form = e.currentTarget, enviar = form.querySelector("button");
  enviar.disabled = true;
  try {
    sesion = await api("auth/login","POST",Object.fromEntries(new FormData(form)));
    form.reset();
    $("#acceso").hidden = true;
    $("#panel").hidden = false;
    $("#identidad").textContent = sesion.usuario.nombre + " · " + sesion.usuario.rol;
    abrir("Resumen");
  } catch (error) { aviso.textContent = error.message; }
  finally { enviar.disabled = false; }
};
function abrir(nombre) {
  seccion = nombre;
  pagina = 1;
  filtros = {};
  const nav = $("nav");
  nav.replaceChildren();
  for (const opcion of ["Resumen", ...Object.keys(vistas)]) {
    const b = boton(opcion, () => abrir(opcion));
    if (opcion === nombre) b.setAttribute("aria-current","page");
    nav.append(b);
  }
  nav.append(boton("Cerrar sesión", async () => {
    try { await api("auth/logout","POST"); salir(); aviso.textContent = "Sesión cerrada."; }
    catch (error) { aviso.textContent = error.message; }
  }));
  cargar();
}
function tabla(filas, columnas) {
  if (!filas.length) return elemento("p","No se encontraron registros.");
  const marco = elemento("div"), t = elemento("table");
  marco.className = "tabla";
  const cabecera = t.createTHead().insertRow();
  Object.values(columnas).forEach(etiqueta => cabecera.append(elemento("th",etiqueta)));
  const cuerpo = t.createTBody();
  for (const fila of filas) {
    const tr = cuerpo.insertRow();
    for (const clave of Object.keys(columnas)) {
      const valor = fila[clave];
      const moneda = ["precio_venta","costo_promedio","total"].includes(clave);
      tr.insertCell().textContent = valor == null ? "—" : moneda ? formatos.format(valor) : Array.isArray(valor) ? valor.join(", ") : valor;
    }
  }
  marco.append(t);
  return marco;
}
function buscador() {
  const form = elemento("form");
  form.className = "filtros";
  for (const [clave,etiqueta] of [["q","Nombre o SKU"],["compatible","Modelo de moto"]]) {
    campo(form,etiqueta,clave).value = filtros[clave] || "";
  }
  form.append(elemento("button","Buscar"));
  form.onsubmit = e => {
    e.preventDefault();
    filtros = Object.fromEntries([...new FormData(form)].filter(([,v]) => v.trim()));
    pagina = 1;
    cargar();
  };
  if (sesion.usuario.rol === "ADMIN") form.append(boton("Nuevo repuesto", nuevoProducto));
  return form;
}
async function cargar() {
  const actual = ++revision;
  $("#titulo").textContent = seccion;
  contenido.replaceChildren();
  aviso.textContent = "Consultando…";
  try {
    if (seccion === "Resumen") {
      const datos = await api("reportes/dashboard");
      if (actual !== revision) return;
      const cards = elemento("div");
      cards.className = "metricas";
      for (const [titulo,valor] of [["Valor del inventario",formatos.format(datos.valor_total_inventario)],["Productos en alerta",datos.productos_en_alerta],["Quiebres de stock",datos.quiebres_de_stock]]) {
        const card = elemento("div",titulo);
        card.append(elemento("strong",valor));
        cards.append(card);
      }
      contenido.append(cards);
    } else {
      if (seccion === "Catálogo") contenido.append(buscador());
      const [ruta,columnas] = vistas[seccion];
      const datos = await api(ruta + "?" + new URLSearchParams({...filtros,page:pagina,limit:20}));
      if (actual !== revision) return;
      contenido.append(tabla(datos.data,columnas));
      const pie = elemento("div");
      pie.className = "acciones";
      if (pagina > 1) pie.append(boton("← Anterior", () => { pagina--; cargar(); }));
      pie.append(elemento("span","Página " + pagina + " de " + Math.max(1,datos.total_paginas)));
      if (pagina < datos.total_paginas) pie.append(boton("Siguiente →", () => { pagina++; cargar(); }));
      contenido.append(pie);
    }
    aviso.textContent = "";
  } catch (error) {
    if (actual === revision) {
      aviso.textContent = error.message;
      contenido.append(boton("Reintentar",cargar));
    }
  }
}
async function nuevoProducto() {
  const actual = ++revision;
  try {
    const categorias = await api("catalogo/categorias");
    if (actual !== revision) return;
    $("#titulo").textContent = "Nuevo repuesto";
    const form = elemento("form"), campos = elemento("div");
    campos.className = "campos";
    campo(campos,"SKU","codigo_sku","text",true).pattern = "[A-Z0-9][A-Z0-9\\-]{2,29}";
    campo(campos,"Nombre","nombre","text",true).minLength = 3;
    const label = elemento("label","Categoría"), select = elemento("select");
    select.name = "categoria_id";
    select.required = true;
    categorias.forEach(c => select.add(new Option(c.nombre,c.id)));
    label.append(select);
    campos.append(label);
    for (const [clave,titulo] of [["precio_costo","Costo (COP)"],["precio_venta","Precio de venta (COP)"]]) {
      Object.assign(campo(campos,titulo,clave,"number",true), {min:0,step:"0.01"});
    }
    const acciones = elemento("div"), guardar = elemento("button","Guardar repuesto");
    acciones.className = "acciones";
    acciones.append(guardar,boton("Volver al catálogo",() => abrir("Catálogo")));
    form.append(campos,acciones);
    contenido.replaceChildren(form);
    aviso.textContent = "";
    form.onsubmit = async e => {
      e.preventDefault();
      const datos = Object.fromEntries(new FormData(form));
      for (const clave of ["categoria_id","precio_venta","precio_costo"]) datos[clave] = Number(datos[clave]);
      if (datos.precio_venta < datos.precio_costo) { aviso.textContent = "El precio de venta debe cubrir el costo."; return; }
      guardar.disabled = true;
      try {
        await api("catalogo/productos","POST",datos);
        if (actual === revision) {
          filtros = {q:datos.codigo_sku}; pagina = 1; await cargar();
        }
      } catch (error) { if (actual === revision) aviso.textContent = error.message; }
      finally { guardar.disabled = false; }
    };
  } catch (error) { if (actual === revision) aviso.textContent = error.message; }
}
