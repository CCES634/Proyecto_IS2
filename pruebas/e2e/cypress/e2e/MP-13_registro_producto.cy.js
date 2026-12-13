// MP-13 — Registro de repuestos con mensajes de confirmación y error (RF01, RNF18).
describe("MP-13 · Registro de repuestos con validación", () => {
  const sku = `E2E-${Date.now().toString().slice(-8)}`;

  const abrirFormulario = () => {
    cy.loginAdmin();
    cy.menu("Catálogo");
    cy.accion("Registrar repuesto").click();
    cy.get("dialog").should("be.visible");
    cy.get("dialog select[name=modelos_ids] option").should("have.length.at.least", 1); // formulario cargado
  };
  const llenar = ({ codigo, nombre, costo, venta }) => {
    cy.get("dialog input[name=codigo_sku]").clear().type(codigo);
    cy.get("dialog input[name=nombre]").clear().type(nombre);
    cy.get("dialog input[name=precio_costo]").clear().type(costo);
    cy.get("dialog input[name=precio_venta]").clear().type(venta);
  };
  const guardar = () => cy.contains("dialog button", "Guardar").click();

  beforeEach(abrirFormulario);

  it("no deja guardar datos con formato inválido ni campos vacíos", () => {
    cy.get("dialog input[name=codigo_sku]").type("x");
    guardar();
    cy.get("dialog").should("be.visible");
    cy.get("dialog input[name=codigo_sku]").then(($i) => expect($i[0].checkValidity(), "SKU válido").to.be.false);
    cy.get("dialog input[name=nombre]").then(($i) => expect($i[0].checkValidity(), "nombre válido").to.be.false);
    cy.get("dialog input[name=precio_costo]").then(($i) => expect($i[0].checkValidity(), "costo válido").to.be.false);
  });

  it("muestra un error si el precio de venta no cubre el costo", () => {
    llenar({ codigo: `${sku}-B`, nombre: "Repuesto con precio inválido", costo: "50000", venta: "30000" });
    guardar();
    cy.get("#editor [role=alert]").should("contain", "El precio de venta debe cubrir el costo");
    cy.get("dialog").should("be.visible");
  });

  it("registra un repuesto válido, confirma y aparece en la búsqueda", () => {
    llenar({ codigo: sku, nombre: "Kit de Arrastre E2E", costo: "90000", venta: "135000" });
    cy.get("dialog select[name=unidad_medida]").select("KIT");
    cy.get("dialog select[name=modelos_ids]").select(["Yamaha FZ16"]);
    guardar();
    cy.get("dialog").should("not.be.visible");
    cy.get("#aviso").should("contain", "Operación completada");

    cy.get("form.filtros input[name=q]").type(sku);
    cy.contains("form.filtros button", "Buscar").click();
    cy.get("#contenido table tbody tr").should("have.length", 1)
      .and("contain", "Kit de Arrastre E2E").and("contain", "Yamaha FZ16");
  });

  it("avisa cuando el SKU ya existe", () => {
    llenar({ codigo: sku, nombre: "Repuesto duplicado", costo: "1000", venta: "2000" });
    guardar();
    cy.get("#editor [role=alert]").should("contain", "Ya existe un producto con ese código SKU");
  });
});
