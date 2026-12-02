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
    // Las pruebas del servidor levantan una base PostgreSQL (PGlite) con todas las migraciones: con muchos ficheros
    // en paralelo el primer test de cada uno puede tardar más de 10 s en un ordenador cargado. No es un fallo.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
  resolve: {
    // Permite escribir "@/..." en las importaciones, igual que en la aplicación.
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
});
