# src/servidor — business logic

**Rule:** the code in this folder **imports nothing from Next.js** (neither `next/*` nor React). This way it
runs the same from Next's routes, from a `worker` process or from a separate service if it is ever needed.
The routes in `src/app/` only call these functions.

Main pieces:

- `configuracion.ts` — non-secret configuration validated with Zod.
- `secretos/` — `ProveedorSecretos` (where secrets come from), `cifrado` (AES-256-GCM) and `Boveda`
  (envelope encryption: a data key wrapped with the master key).
- `bd/` — Drizzle schema, PostgreSQL connection, migrations and the data-key store.
- `http/` — the API handlers (`/api/v1`) and the route table.
- `demo/` — local demo mode (embedded PGlite, in-memory mailbox, sample data).

Migrations (SQL) live in `/drizzle`; they are generated with `npm run db:generate`. Tests use PGlite.
