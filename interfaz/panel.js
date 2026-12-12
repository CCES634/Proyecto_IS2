"use strict";
const $ = selector => document.querySelector(selector);
const contenido = $("#contenido");
const aviso = $("#aviso");
let sesion, seccion, pagina, filtros, revision = 0;
const formatos = new Intl.NumberFormat("es-CO", {style:"currency", currency:"COP", maximumFractionDigits:0});
const vistas = {
  "Catálogo": ["catalogo/productos", {codigo_sku:"SKU", nombre:"Repuesto", categoria:"Categoría", precio_venta:"Precio de venta", compatibilidad:"Compatibilidad"}],
  "Existencias": ["reportes/existencias", {codigo_sku:"SKU", nombre:"Producto", stock_total:"Unidades", desglose_bodegas:"Por bodega"}],
  "Kardex": ["inventario/kardex", {fecha:"Fecha", codigo:"Movimiento", tipo:"Tipo", producto_id:"ID producto", bodega_id:"Bodega", cantidad:"Unidades", saldo_resultante:"Saldo", usuario_correo:"Responsable"}],
  "Compras": ["compras/ordenes", {codigo:"Orden", proveedor:"Proveedor", estado:"Estado", total:"Total"}],
  "Categorías": ["catalogo/categorias",{id:"ID",nombre:"Categoría",padre_id:"Superior"}],
  "Modelos": ["catalogo/modelos",{marca:"Marca",modelo:"Modelo",cilindraje:"Cilindraje"}],
  "Bodegas": ["inventario/bodegas",{codigo:"Código",nombre:"Bodega",direccion:"Dirección",activa:"Activa"}],
  "Proveedores": ["compras/proveedores",{nit:"NIT",razon_social:"Proveedor",contacto:"Contacto",telefono:"Teléfono",correo:"Correo"}],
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
  if ($("dialog").open) $("dialog").close();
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
    throw Error(datos?.errors ? JSON.stringify(datos.errors) : datos?.mensaje || datos?.message || "Verifica la conexión con el Gateway (HTTP " + respuesta.status + ").");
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
  const grupos = {
    Resumen:["Resumen"],
    Catálogo:["Catálogo","Categorías","Modelos"],
    Inventario:["Existencias","Kardex","Bodegas","Alertas"],
    Compras:["Compras","Proveedores"],
    Reportes:["Reportes"]
  };
  if (admin()) grupos.Usuarios = ["Usuarios"];
  const subnav = $("#subnav");
  subnav.replaceChildren();
  for (const [grupo, opciones] of Object.entries(grupos)) {
    const b = boton(grupo, () => abrir(opciones[0]));
    b.prepend(icono(grupo));
    if (opciones.includes(nombre)) {
      b.setAttribute("aria-current","page");
      if (opciones.length > 1) {
        for (const opcion of opciones) {
          const enlace = boton(opcion, () => abrir(opcion));
          if (opcion === nombre) enlace.setAttribute("aria-current","page");
          subnav.append(enlace);
        }
      }
    }
    nav.append(b);
  }
  $("#salir").onclick = async () => {
    try { await api("auth/logout","POST"); salir(); aviso.textContent = "Sesión cerrada."; }
    catch (error) { aviso.textContent = error.message; }
  };
  cargar();
}
function tabla(filas, columnas, acciones) {
  if (!filas.length) return elemento("p","No se encontraron registros.");
  const marco = elemento("div"), t = elemento("table");
  marco.className = "tabla";
  const cabecera = t.createTHead().insertRow();
  Object.values(columnas).forEach(etiqueta => cabecera.append(elemento("th",etiqueta)));
  if (acciones) cabecera.append(elemento("th","Acciones"));
  const cuerpo = t.createTBody();
  for (const fila of filas) {
    const tr = cuerpo.insertRow();
    for (const clave of Object.keys(columnas)) {
      const valor = fila[clave];
      const moneda = ["precio_venta","precio_costo","valor","costo_promedio","total"].includes(clave);
      tr.insertCell().textContent = typeof valor === "boolean" ? (valor ? "Sí" : "No") : valor == null ? "—" : moneda ? formatos.format(valor) : Array.isArray(valor) ? valor.map(v => typeof v === "object" ? v.nombre + ": " + v.cantidad : v).join(", ") : valor;
    }
    if (acciones) tr.insertCell().append(...acciones(fila));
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
  for (const [clave,titulo,ruta] of [["categoria_id","Categoría","catalogo/categorias"],["proveedor_id","Proveedor","compras/proveedores"]]) {
    const label = elemento("label",titulo);
    const select = elemento("select");
    select.name = clave;
    select.add(new Option("Todos",""));
    label.append(select);
    form.append(label);
    opciones(ruta).then(items => {
      for (const item of items) select.add(new Option(item.nombre || item.razon_social,item.id));
      select.value = filtros[clave] || "";
    }).catch(() => { select.disabled = true; });
  }
  form.append(elemento("button","Buscar"),boton("Limpiar",()=>abrir("Catálogo")));
  form.onsubmit = e => {
    e.preventDefault();
    filtros = Object.fromEntries([...new FormData(form)].filter(([,v]) => v.trim()));
    pagina = 1;
    cargar();
  };

  return form;
}
async function cargar() {
  const actual = ++revision;
  $("#titulo").textContent = seccion === "Resumen" ? "Panel de inventario" : seccion;
  $("#fecha").textContent = "";
  contenido.replaceChildren();
  aviso.textContent = "Consultando…";
  try {
    if (seccion === "Reportes") {
      await reportes(actual);
      if (actual !== revision) return;
    } else if (seccion === "Resumen") {
      const datos = await api("reportes/dashboard");
      if (actual !== revision) return;
      resumen(datos);
    } else {
      if (seccion === "Catálogo") contenido.append(buscador());
      const [ruta,columnas] = recurso();
      barra();
      const resultado = await api(listaSimple(ruta) ? ruta : ruta + "?" + new URLSearchParams({...filtros,page:pagina,limit:20}));
      const datos = Array.isArray(resultado) ? {data:resultado,total_paginas:1} : resultado;
      if (actual !== revision) return;
      contenido.append(tabla(datos.data,columnas, accionesFila()));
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


const admin = () => sesion?.usuario.rol === "ADMIN";
const recurso = () => vistas[seccion] || ["usuarios/",{nombre:"Nombre",correo:"Correo",rol:"Rol",activo:"Activo"}];
const listaSimple = ruta => ["inventario/bodegas","catalogo/categorias","catalogo/modelos"].includes(ruta);
const rotacion = {codigo_sku:"SKU",nombre:"Producto",unidades_salida:"Salidas",stock_actual:"Saldo"};
const dialogo = $("dialog");
const editor = $("#editor");
const campos = $(".campos");
const errorForm = $("#editor [role=alert]");
const guardar = $("#editor button");
$("#cancelar").onclick = () => dialogo.close();

function grafico(titulo, valores) {
  const bloque = elemento("div");
  bloque.className = "grafico";
  bloque.append(elemento("strong",titulo));
  for (const [nombre,valor] of Object.entries(valores)) {
    const label = elemento("label",nombre + " · " + formatos.format(valor));
    const barra = elemento("progress");
    barra.max = Math.max(1,...Object.values(valores));
    barra.value = valor;
    label.append(barra);
    bloque.append(label);
  }
  return bloque;
}
async function reportes(actual) {
  const [valor,ventas] = await Promise.all([api("reportes/valorizacion"),api("reportes/rotacion")]);
  if (actual !== revision) return;
  contenido.append(grafico("Valor por categoría · " + formatos.format(valor.valor_total),valor.por_categoria));
  for (const tipo of ["mayor","menor"]) {
    contenido.append(elemento("h3",tipo.toUpperCase() + " rotación · 30 días"),tabla(ventas[tipo+"_rotacion"],rotacion));
  }
  contenido.append(elemento("h3","Valorización por producto (COP)"),tabla(valor.productos,{codigo_sku:"SKU",nombre:"Producto",stock_total:"Unidades",precio_costo:"Costo",valor:"Valor"}));
}
async function opciones(ruta) {
  const lista = await api(listaSimple(ruta) ? ruta : ruta+"?limit=500");
  if (Array.isArray(lista)) return lista;
  for (let i=2; i<=lista.total_paginas; i++) {
    lista.data.push(...(await api(ruta+"?limit=500&page="+i)).data);
  }
  return lista.data;
}
function elegir(nombre,titulo,items,valor,opcional=false) {
  const label = elemento("label",titulo);
  const select = elemento("select");
  select.name = nombre;
  select.required = !opcional;
  if (opcional) select.add(new Option("Sin asignar",""));
  for (const item of items) {
    const texto = typeof item === "string" ? item : item.razon_social || item.nombre || item.marca+" "+item.modelo;
    const id = item.id ?? item;
    select.add(new Option(texto,id,false,String(id) === String(valor)));
  }
  label.append(select);
  campos.append(label);
  return select;
}
function entrada(nombre,titulo,valor="",tipo="text",obligatorio=true) {
  const input = campo(campos,titulo,nombre,tipo,obligatorio);
  input.value = valor ?? "";
  if (tipo === "number") input.min = 0;
  if (tipo === "password") input.minLength = 8;
  return input;
}
function leer() {
  const datos = {};
  for (const input of campos.querySelectorAll("input,select")) {
    const {name,value} = input;
    if (input.multiple) datos[name] = Array.from(input.selectedOptions,o => Number(o.value));
    else if (value === "") datos[name] = null;
    else if (input.type === "number" || name.endsWith("_id")) datos[name] = Number(value);
    else if (name === "activa" || name === "activo") datos[name] = value === "Sí";
    else datos[name] = value;
  }
  return datos;
}
let versionForm = 0;
function formulario(titulo, construir, enviar, accion="Guardar") {
  aviso.textContent = "";
  const version = ++versionForm;
  $("#editor h2").textContent = titulo;
  errorForm.textContent = "";
  campos.replaceChildren();
  guardar.textContent = accion;
  guardar.disabled = true;
  if (!dialogo.open) dialogo.showModal();
  Promise.resolve().then(construir).then(() => {
    if (version === versionForm) guardar.disabled = false;
  }).catch(error => { errorForm.textContent = error.message; });
  editor.onsubmit = async e => {
    e.preventDefault();
    if (guardar.disabled) return;
    guardar.disabled = true;
    $("#cancelar").disabled = true;
    dialogo.oncancel = event => event.preventDefault();
    try {
      const resultado = await enviar(leer());
      if (version !== versionForm) return;
      dialogo.close();
      if (sesion) await cargar();
      if (!aviso.textContent || !sesion) aviso.textContent = resultado?.mensaje || "Operación completada.";
    } catch (error) {
      errorForm.textContent = error.message;
    } finally {
      $("#cancelar").disabled = false;
      dialogo.oncancel = null;
      if (version === versionForm) guardar.disabled = false;
    }
  };
}
function confirmar(titulo,ruta,metodo="DELETE",datos) {
  formulario(titulo,() => {},() => api(ruta,metodo,datos),"Confirmar");
}
$("#clave").onclick = () => formulario("Cambiar contraseña",() => {
  entrada("password_actual","Contraseña actual","","password").minLength = 1;
  entrada("password_nueva","Nueva contraseña (mínimo 8)","","password");
}, datos => api("auth/password","PUT",datos));
$("#recuperar").onclick = () => formulario("Recuperar acceso",() => {
  entrada("correo","Correo registrado","","email");
},async datos => {
  const res = await api("auth/recuperar","POST",datos);
  formulario("Restablecer contraseña",() => {
    entrada("token",res.token_demo ? "Código de demostración" : "Código de recuperación",res.token_demo);
    entrada("password_nueva","Nueva contraseña (mínimo 8)","","password");
  }, body => api("auth/restablecer","POST",body));
},"Continuar");

const nombres = {"Catálogo":"repuesto","Categorías":"categoría","Modelos":"modelo","Bodegas":"bodega","Usuarios":"usuario","Proveedores":"proveedor"};
function editar(fila={}) {
  const tipo = seccion;
  const ruta = recurso()[0].replace(/\/$/,"");
  const editarId = fila.id;
  formulario((editarId ? "Editar " : "Registrar ")+nombres[tipo],async () => {
    if (tipo === "Catálogo") {
      const [categorias,proveedores,modelos] = await Promise.all(["catalogo/categorias","compras/proveedores","catalogo/modelos"].map(opciones));
      entrada("codigo_sku","SKU",fila.codigo_sku).pattern = "[A-Z0-9][A-Z0-9\\-]{2,29}";
      entrada("nombre","Nombre",fila.nombre).minLength = 3;
      entrada("descripcion","Descripción",fila.descripcion,"text",false);
      elegir("categoria_id","Categoría",categorias,fila.categoria_id);
      elegir("proveedor_id","Proveedor",proveedores,fila.proveedor_id,true);
      elegir("unidad_medida","Unidad",["UNIDAD","PAR","KIT","JUEGO","LITRO","GALON","METRO","CAJA"],fila.unidad_medida);
      entrada("precio_costo","Costo (COP)",fila.precio_costo,"number").step = ".01";
      entrada("precio_venta","Precio de venta (COP)",fila.precio_venta,"number").step = ".01";
      const motos = elegir("modelos_ids","Compatibilidad (selección múltiple)",modelos);
      motos.multiple = true;
      motos.required = false;
      for (const option of motos.options) option.selected = !!fila.compatibilidad?.includes(option.text);
    } else if (tipo === "Proveedores") {
      if (!editarId) entrada("nit","NIT");
      entrada("razon_social","Razón social",fila.razon_social);
      for (const clave of ["contacto","telefono","direccion","correo"]) entrada(clave,clave,fila[clave],clave === "correo" ? "email":"text",false);
    } else if (tipo === "Usuarios") {
      entrada("nombre","Nombre",fila.nombre);
      entrada("correo","Correo",fila.correo,"email");
      if (!editarId) entrada("password","Contraseña (mínimo 8)","","password");
      elegir("rol","Rol",["OPERADOR","ADMIN"],fila.rol);
      if (editarId) elegir("activo","Activo",["Sí","No"],fila.activo?"Sí":"No");
    } else if (tipo === "Bodegas") {
      if (!editarId) entrada("codigo","Código");
      entrada("nombre","Nombre",fila.nombre);
      entrada("direccion","Dirección",fila.direccion,"text",false);
      if (editarId) elegir("activa","Activa",["Sí","No"],fila.activa?"Sí":"No");
    } else if (tipo === "Modelos") {
      entrada("marca","Marca");
      entrada("modelo","Modelo");
      entrada("cilindraje","Cilindraje","","number",false);
    } else {
      entrada("nombre","Nombre",fila.nombre);
      entrada("descripcion","Descripción",fila.descripcion,"text",false);
      const categorias = await opciones(ruta);
      elegir("padre_id","Categoría superior",categorias.filter(c=>c.id!==fila.id),fila.padre_id,true);
    }
  },datos => {
    if (datos.precio_venta < datos.precio_costo) throw Error("El precio de venta debe cubrir el costo.");
    const destino = editarId ? ruta+"/"+editarId : tipo === "Usuarios" ? "usuarios/" : ruta;
    return api(destino,editarId ? "PUT":"POST",datos);
  });
}

function movimiento(tipo) {
  const compra = tipo === "Orden";
  const ajuste = tipo === "Ajuste";
  const traslado = tipo === "Traslado";
  const cantidad = ajuste ? "cantidad_contada" : "cantidad";
  formulario(compra ? "Nueva orden de compra" : tipo,async () => {
    const [productos,bodegas] = await Promise.all(["catalogo/productos","inventario/bodegas"].map(opciones));
    const activas = bodegas.filter(b => b.activa);
    if (compra) elegir("proveedor_id","Proveedor",await opciones("compras/proveedores"));
    if (tipo === "Devolución") elegir("tipo","Procedencia o destino",["CLIENTE","PROVEEDOR"]);
    elegir(traslado ? "bodega_origen_id":"bodega_id",traslado ? "Origen":"Bodega",activas);
    if (traslado) elegir("bodega_destino_id","Destino",activas,activas[1]?.id);
    const producto = elegir("producto_id","Repuesto",productos.map(p=>({...p,nombre:p.codigo_sku+" · "+p.nombre})));
    entrada(cantidad,ajuste ? "Saldo contado":"Cantidad",1,"number").min = ajuste ? 0 : 1;
    if (compra || tipo === "Entrada") {
      const costo = entrada("costo_unitario","Costo unitario",productos[0]?.precio_costo,"number");
      costo.step = ".01";
      producto.onchange = () => costo.value = productos[producto.selectedIndex].precio_costo;
    }
    const motivo = ajuste || tipo === "Devolución";
    entrada("observacion",motivo ? "Motivo (mínimo 5 caracteres)" : "Observación","","text",motivo).minLength = motivo ? 5 : 0;
  },datos => {
    const {producto_id,costo_unitario,...body} = datos;
    body.detalles = [{producto_id,costo_unitario,[cantidad]:datos[cantidad]}];
    delete body[cantidad];
    if (!body.observacion) delete body.observacion;
    if (traslado && body.bodega_origen_id === body.bodega_destino_id) throw Error("Selecciona dos bodegas diferentes.");
    const ruta = compra ? "compras/ordenes" : "inventario/movimientos/"+(tipo === "Devolución" ? "devoluciones" : tipo.toLowerCase()+"s");
    return api(ruta,"POST",body);
  },"Registrar");
}
function barra() {
  const acciones = elemento("div");
  acciones.className = "acciones";
  if (admin() && nombres[seccion]) acciones.append(boton("Registrar "+nombres[seccion],()=>editar()));
  if (admin() && seccion === "Compras") acciones.append(boton("Nueva orden",()=>movimiento("Orden")));
  if (["Kardex","Existencias"].includes(seccion)) {
    for (const tipo of ["Entrada","Salida","Traslado","Devolución","Ajuste"]) {
      if (tipo !== "Ajuste" || admin()) acciones.append(boton(tipo,()=>movimiento(tipo)));
    }
  }
  if (acciones.firstChild) {
    acciones.firstChild.className = "primario";
    contenido.append(acciones);
  }
}
function recibir(orden) {
  formulario("Recibir "+orden.codigo,async () => {
    const productos = await opciones("catalogo/productos");
    for (const linea of orden.detalles.filter(d=>d.pendiente>0)) {
      const producto = productos.find(p=>p.id===linea.producto_id);
      entrada(String(linea.producto_id), (producto?.nombre || "Producto "+linea.producto_id)+" · pendientes "+linea.pendiente,linea.pendiente,"number").max = linea.pendiente;
    }
  },datos => {
    const detalles = Object.entries(datos).filter(([,n])=>n>0).map(([id,cantidad])=>({producto_id:Number(id),cantidad}));
    if (!detalles.length) throw Error("Indica las unidades recibidas.");
    return api("compras/ordenes/"+orden.id+"/recepciones","POST",{detalles});
  },"Confirmar recepción");
}
function accionesFila() {
  if (seccion === "Compras") return orden => {
    const botones = [];
    const ruta = "compras/ordenes/"+orden.id+"/estado";
    if (admin() && orden.estado === "BORRADOR") botones.push(boton("Enviar",()=>confirmar("¿Enviar "+orden.codigo+"?",ruta,"PATCH",{estado:"ENVIADA"})));
    if (["ENVIADA","RECIBIDA_PARCIAL"].includes(orden.estado)) botones.push(boton("Recibir",()=>recibir(orden)));
    if (admin() && ["BORRADOR","ENVIADA"].includes(orden.estado)) botones.push(boton("Cancelar orden",()=>confirmar("¿Cancelar "+orden.codigo+"?",ruta,"PATCH",{estado:"CANCELADA"})));
    return botones;
  };
  if (!admin() || !nombres[seccion] || seccion === "Modelos") return null;
  return fila => {
    const botones = [boton("Editar",()=>editar(fila))];
    if (seccion === "Catálogo") botones.push(boton("Mínimo",()=>formulario("Stock mínimo · "+fila.codigo_sku,async ()=>{
      const stock = await api("inventario/existencias/producto/"+fila.id);
      entrada("stock_minimo","Mínimo",stock.stock_minimo_configurado,"number");
    },datos=>api("inventario/umbrales/"+fila.id,"PUT",datos))));
    if (["Catálogo","Categorías","Proveedores"].includes(seccion)) {
      const ruta = recurso()[0]+"/"+fila.id;
      botones.push(boton("Dar de baja",()=>confirmar("¿Dar de baja a "+(fila.nombre || fila.razon_social)+"?",ruta)));
    }
    return botones;
  };
}

function icono(nombre) {
  const trazos = {
    Resumen:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    Catálogo:"M3 6l9-4 9 4v12l-9 4-9-4z M3 6l9 5 9-5 M12 11v11 M7.5 4l9 4.5",
    Inventario:"M2 21V8l10-6 10 6v13H2z M6 21V10h12v11 M6 14h12 M6 18h12",
    Compras:"M2 3h3l3 13h11l3-10H6 M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0 M20 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
    Reportes:"M3 3v18h18 M8 16v-5 M13 16V5 M18 16V8",
    Usuarios:"M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21v-2a8 5 0 0 1 16 0v2",
    Alertas:"M12 2L2 21h20z M12 9v5 M12 17v.5",
    Agotados:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12h8"
  };
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns,"svg");
  const path = document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",trazos[nombre]);
  svg.append(path);
  return svg;
}

function resumen(datos) {
  $("#fecha").textContent = "Actualizado el " + new Date(datos.generado_en).toLocaleString("es-CO", {
    dateStyle:"long", timeStyle:"short"
  });
  const cards = elemento("div");
  cards.className = "metricas";
  const indicadores = [
    ["Valor del inventario", formatos.format(datos.valor_total_inventario), "Reportes","Reportes"],
    ["Unidades en stock", datos.unidades_en_stock, "Catálogo","Existencias"],
    ["Productos en alerta", datos.productos_en_alerta, "Alertas","Alertas"],
    ["Agotados", datos.quiebres_de_stock, "Agotados","Alertas"]
  ];
  for (const [titulo,valor,simbolo,destino] of indicadores) {
    const card = boton(titulo,()=>abrir(destino));
    card.append(icono(simbolo),elemento("strong",valor));
    cards.append(card);
  }
  const graficos = elemento("div");
  graficos.className = "graficos";
  const reparto = elemento("section");
  reparto.append(elemento("h2","Valor por bodega"),elemento("p","Participación en el inventario total"));
  const distribucion = elemento("div");
  distribucion.className = "distribucion";
  const anillo = elemento("div");
  anillo.className = "anillo";
  const leyenda = elemento("div");
  const total = datos.valor_total_inventario;
  let inicio = 0;
  const segmentos = [];
  for (const [i,[nombre,valor]] of Object.entries(datos.valor_por_bodega).entries()) {
    const color = ["#07549b","#54bded","#5065cb","#178995"][i%4];
    const porcentaje = total ? 100*valor/total : 0;
    segmentos.push(color+" "+inicio+"% "+(inicio+porcentaje)+"%");
    inicio += porcentaje;
    const fila = elemento("p",nombre+" · "+porcentaje.toFixed(1)+" %");
    fila.style.borderLeftColor = color;
    fila.append(elemento("strong",formatos.format(valor)));
    leyenda.append(fila);
  }
  if (total) anillo.style.background = "conic-gradient("+segmentos.join(",")+")";
  else leyenda.append(elemento("p","Sin valor registrado"));
  distribucion.append(anillo,leyenda);
  reparto.append(distribucion);
  const salidas = elemento("section");
  salidas.append(elemento("h2","Repuestos con más salidas"),elemento("p","Unidades despachadas en los últimos 30 días"));
  const filas = datos.top_mayor_rotacion.filter(item=>item.unidades_salida>0);
  if (!filas.length) salidas.append(elemento("p","Sin salidas durante este periodo."));
  for (const item of filas) {
    const fila = elemento("label",item.nombre);
    const barra = elemento("progress");
    barra.max = filas[0].unidades_salida;
    barra.value = item.unidades_salida;
    fila.append(elemento("strong",barra.value),barra);
    salidas.append(fila);
  }
  graficos.append(reparto,salidas);
  contenido.append(cards,graficos,elemento("h3","Detalle de rotación · 30 días"),tabla(datos.top_mayor_rotacion,rotacion));
}
