// MP-14 — Búsqueda de repuestos compatibles con una moto (RF12, RF15).
describe("MP-14 · Repuestos compatibles por modelo de moto", () => {
  const buscar = (campos) => {
    Object.entries(campos).forEach(([nombre, valor]) => {
      if (nombre === "categoria_id") cy.get("form.filtros select[name=categoria_id]").select(valor);
      else cy.get(`form.filtros input[name=${nombre}]`).clear().type(valor);
    });
    cy.contains("form.filtros button", "Buscar").click();
  };

  beforeEach(() => {
    cy.loginAdmin();
    cy.menu("Catálogo");
    cy.get("form.filtros select[name=categoria_id] option").should("have.length.at.least", 2);
  });

  it("lista solo repuestos compatibles con una Yamaha FZ16", () => {
    buscar({ compatible: "FZ16" });
    cy.get("#contenido table tbody tr").should("have.length.at.least", 1);
    cy.get("#contenido table").should("contain", "Filtro de Aceite Yamaha FZ16");
    cy.get("#contenido table tbody tr").each((fila) => cy.wrap(fila).should("contain", "FZ16"));
  });

  it("combina la moto con la categoría", () => {
    buscar({ compatible: "FZ16", categoria_id: "Filtros de aceite" });
    cy.get("#contenido table tbody tr").should("have.length.at.least", 1).each((fila) => {
      cy.wrap(fila).should("contain", "Filtros de aceite").and("contain", "FZ16");
    });
  });

  it("informa cuando no hay repuestos para esa moto", () => {
    buscar({ compatible: "MotoQueNoExiste" });
    cy.get("#contenido").should("contain", "No se encontraron registros");
  });
});
