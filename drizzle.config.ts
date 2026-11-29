/**
 * Configuración de `drizzle-kit`, la herramienta que GENERA las migraciones (archivos SQL) a partir
 * del esquema de `src/servidor/bd/esquema.ts`. No se conecta a la base de datos para generar.
 *   npm run db:generate   → crea una migración nueva en la carpeta `drizzle/` (se revisa y se sube a Git)
 */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/servidor/bd/esquema.ts",
  out: "./drizzle",
});
