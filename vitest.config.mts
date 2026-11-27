import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Configuración de las pruebas automáticas (Vitest).
export default defineConfig({
  plugins: [react()],
  test: {
    // Simula un navegador para poder probar componentes de React.
    environment: "jsdom",
    // Archivo que se ejecuta antes de las pruebas (añade comprobaciones útiles).
    setupFiles: ["./src/pruebas/preparar.ts"],
    globals: true,
    // Solo las pruebas de src/: las de e2e/ las ejecuta Playwright, no Vitest.
    include: ["src/**/*.test.{ts,tsx}"],
  },
  resolve: {
    // Permite escribir "@/..." en las importaciones, igual que en la aplicación.
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
});
