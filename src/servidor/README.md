# src/servidor — lógica de negocio

**Regla (ADR-022):** el código de esta carpeta **no importa nada de Next.js** (ni de `next/*` ni de
React). Así puede ejecutarse igual desde las rutas de Next, desde un proceso `worker` o desde un
servicio aparte si algún día hace falta. Las rutas de `src/app/` solo llaman a estas funciones.

Se llena por hitos (ADR-027, doc 07). Hecho en el hito 1, paso 1:

- `configuracion.ts` — configuración no secreta validada con Zod.
- `secretos/` — `ProveedorSecretos` (de dónde salen los secretos), `cifrado` (AES-256-GCM) y `Boveda`
  (cifrado de sobre: clave de datos envuelta con la maestra).
- `bd/` — esquema de Drizzle, conexión a PostgreSQL, migraciones y el almacén de la clave de datos.

Las migraciones (SQL) están en `/drizzle`; se generan con `npm run db:generate`. Las pruebas usan PGlite.
