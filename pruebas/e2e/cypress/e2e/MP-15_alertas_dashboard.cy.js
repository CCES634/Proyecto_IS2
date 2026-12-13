// MP-15 — Alertas de stock bajo visibles en el panel (RF09, RF14).
describe("MP-15 · Alertas de stock en el panel de inventario", () => {
  beforeEach(() => {
    // Fuente de verdad: lo que reporta el servicio de Inventario
    cy.tokenAdmin().then((token) => {
      cy.request({
        url: "/api/inventario/existencias/alertas?solo_stock_bajo=true&limit=500",
        headers: { Authorization: `Bearer ${token}` },
      }).then(({ body }) => {
        cy.wrap(body.total_registros).as("totalAlertas");
        cy.wrap(body.data.filter((a) => a.estado_alerta === "AGOTADO").length).as("agotados");
      });
    });
  });

  const indicador = (titulo) => cy.contains(".metricas button", titulo).find("strong");

  it("los indicadores del panel coinciden con Inventario y llevan al detalle", () => {
    cy.loginAdmin();
    cy.get("#titulo").should("have.text", "Panel de inventario");
    indicador("Valor del inventario").should("contain", "$");
    cy.get("@totalAlertas").then((total) => indicador("Productos en alerta").should("have.text", String(total)));
    cy.get("@agotados").then((n) => indicador("Agotados").should("have.text", String(n)));

    cy.contains(".metricas button", "Productos en alerta").click();
    cy.get("#titulo").should("have.text", "Alertas");
    cy.get("@totalAlertas").then((total) => {
      cy.get("#contenido table tbody tr").should("have.length", Math.min(total, 20));
    });
    cy.get("#contenido table tbody tr").each((fila) => {
      cy.wrap(fila).invoke("text").should("match", /AGOTADO|CRITICO|BAJO/);
    });
  });

  it("el operador de bodega también ve las alertas", () => {
    cy.crearOperador().then(({ correo, password }) => {
      cy.loginUI(correo, password);
      cy.get("@totalAlertas").then((total) => indicador("Productos en alerta").should("have.text", String(total)));
      cy.menu("Inventario");
      cy.submenu("Alertas");
      cy.get("#contenido table tbody tr").should("have.length.at.least", 1);
    });
  });
});
