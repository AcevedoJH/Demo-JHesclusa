import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    ".demo-estatica/**",
    "build/**",
    "next-env.d.ts",
    // Lo generado al empaquetar los scripts de administración no se revisa (se revisa su fuente).
    "dist-scripts/**",
  ]),
]);

export default eslintConfig;
