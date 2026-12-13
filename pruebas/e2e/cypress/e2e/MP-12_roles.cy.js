// MP-12 — Inicio de sesión y opciones por rol (RF07, RF08).
describe("MP-12 · Inicio de sesión y opciones por rol", () => {
  it("rechaza credenciales incorrectas con un mensaje claro", () => {
    cy.loginUI(Cypress.env("adminCorreo"), "ClaveIncorrecta1");
    cy.get("#aviso").should("contain", "Correo o contraseña incorrectos");
    cy.get("#panel").should("not.be.visible");
  });

  it("el administrador ve todas las secciones y las acciones de administración", () => {
    cy.loginAdmin();
    ["Resumen", "Catálogo", "Inventario", "Compras", "Reportes", "Usuarios"]
      .forEach((opcion) => cy.contains("nav button", opcion).should("be.visible"));
    cy.menu("Usuarios");
    cy.get("#contenido table tbody tr").should("have.length.at.least", 1);
    cy.menu("Catálogo");
    cy.accion("Registrar repuesto").should("be.visible");
    cy.menu("Inventario");
    cy.accion("Ajuste").should("be.visible");
  });

  it("el operador de bodega no ve las opciones de administración", () => {
    cy.crearOperador().then(({ correo, password }) => {
      cy.loginUI(correo, password);
      cy.get("#identidad").should("contain", "OPERADOR");
      cy.contains("nav button", "Usuarios").should("not.exist");

      cy.menu("Catálogo");
      cy.get("#contenido table tbody tr").should("have.length.at.least", 1);
      cy.contains("article .acciones button", "Registrar repuesto").should("not.exist");
      cy.contains("#contenido table button", "Editar").should("not.exist");

      // Puede registrar movimientos, pero no ajustes de inventario
      cy.menu("Inventario");
      cy.accion("Salida").should("be.visible");
      cy.contains("article .acciones button", "Ajuste").should("not.exist");

      // Aunque intente usar la API directamente, el backend lo bloquea (403)
      cy.request("POST", "/api/auth/login", { correo, password }).its("body.token").then((token) => {
        cy.request({ url: "/api/usuarios/", headers: { Authorization: `Bearer ${token}` }, failOnStatusCode: false })
          .its("status").should("eq", 403);
      });
    });
  });

  it("al cerrar sesión vuelve al login y el token deja de servir", () => {
    cy.intercept("POST", "/api/auth/login").as("login");
    cy.loginAdmin();
    cy.wait("@login").then(({ response }) => {
      const token = response.body.token;
      cy.get("#salir").click();
      cy.get("#acceso").should("be.visible");
      cy.get("#aviso").should("contain", "Sesión cerrada");
      cy.request({ url: "/api/catalogo/productos", headers: { Authorization: `Bearer ${token}` }, failOnStatusCode: false })
        .its("status").should("eq", 401);
    });
  });
});
