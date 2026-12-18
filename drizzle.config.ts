/**
 * Configuration for `drizzle-kit`, the tool that GENERATES migrations (SQL files) from the schema in
 * `src/servidor/bd/esquema.ts`. It does not connect to the database to generate.
 *   npm run db:generate   → creates a new migration in the `drizzle/` folder (reviewed and committed to Git)
 */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/servidor/bd/esquema.ts",
  out: "./drizzle",
});
