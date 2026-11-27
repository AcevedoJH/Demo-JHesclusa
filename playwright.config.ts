import { defineConfig } from "@playwright/test";

// Configuración de las pruebas de extremo a extremo (se ejecuta un navegador real).
// Usa el Chrome ya instalado en el sistema (channel "chrome"): no hace falta descargar navegadores.
export default defineConfig({
  testDir: "./e2e",
  // Arranca la aplicación ya compilada (npm run build antes) y espera a que responda.
  webServer: {
    command: "npm run start -- -p 3100",
    url: "http://localhost:3100/login",
    reuseExistingServer: true,
    timeout: 60_000,
  },
  use: {
    baseURL: "http://localhost:3100",
    channel: "chrome",
    // Sin grabaciones de traza por defecto (consumen CPU); se activan al depurar un fallo.
    trace: "off",
  },
});
