const { defineConfig } = require("cypress");

// URL de la interfaz web (nginx), que reenvía /api/... al API Gateway.
// Docker Compose: http://127.0.0.1:8080 · Vista previa sin Docker: python interfaz/vista_previa.py
// Kubernetes:     npx cypress run --config baseUrl=http://<ip-o-url-de-la-interfaz>
module.exports = defineConfig({
  e2e: {
    baseUrl: "http://127.0.0.1:8080",
    specPattern: "cypress/e2e/**/*.cy.js",
    supportFile: "cypress/support/e2e.js",
    viewportWidth: 1366,
    viewportHeight: 820,
    video: true,
    screenshotOnRunFailure: true,
    defaultCommandTimeout: 10000,
  },
  env: {
    adminCorreo: "admin@motopartes.com",
    adminPassword: "Admin12345",
  },
});
