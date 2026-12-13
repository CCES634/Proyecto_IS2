// Comandos reutilizables para las pruebas E2E sobre la interfaz web de MotoPartes Andina.

// Inicia sesión llenando el formulario, como lo haría un usuario.
Cypress.Commands.add("loginUI", (correo, password) => {
  cy.visit("/");
  cy.get("#login input[name=correo]").clear().type(correo);
  cy.get("#login input[name=password]").clear().type(password, { log: false });
  cy.get("#login button").not(".texto").click();
});

Cypress.Commands.add("loginAdmin", () => {
  cy.loginUI(Cypress.env("adminCorreo"), Cypress.env("adminPassword"));
  cy.get("#identidad").should("contain", "ADMIN");
});

// Abre una opción del menú principal o del submenú por su texto.
Cypress.Commands.add("menu", (opcion) => cy.contains("nav button", opcion).click());
Cypress.Commands.add("submenu", (opcion) => cy.contains("#subnav button", opcion).click());

// Botón de la barra de acciones de la sección actual (no los del diálogo).
Cypress.Commands.add("accion", (texto) => cy.contains("article .acciones button", texto));

// Token de administrador por API, para preparar datos o comparar resultados.
Cypress.Commands.add("tokenAdmin", () =>
  cy.request("POST", "/api/auth/login", {
    correo: Cypress.env("adminCorreo"),
    password: Cypress.env("adminPassword"),
  }).its("body.token"));

// Crea un operador de bodega nuevo y devuelve sus credenciales.
Cypress.Commands.add("crearOperador", () => {
  const correo = `operador.e2e.${Date.now()}@motopartes.com`;
  const password = "Operador123";
  return cy.tokenAdmin().then((token) =>
    cy.request({
      method: "POST",
      url: "/api/usuarios/",
      headers: { Authorization: `Bearer ${token}` },
      body: { nombre: "Operador E2E", correo, password, rol: "OPERADOR" },
    }).then(() => ({ correo, password })));
});
