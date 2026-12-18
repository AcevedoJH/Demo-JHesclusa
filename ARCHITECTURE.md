# Architecture

## Shape of the system

```
 Browser ──────────────► Next.js app (this repo) ──────────────► PostgreSQL
 (React UI, i18n ES/EN)   ├─ src/app/api/v1/*  thin route files        (PGlite in tests and demo)
                          └─ src/servidor/*    ALL business logic
                                   │
 AI agent (Claude Code) ──► /mcp/<server> gateway ──► MCP servers (e.g. Instagram publisher)
```

- **One app, three doors:** the UI, the JSON API (`/api/v1`) and the MCP gateway (`/mcp/<slug>`) live in the same
  Next.js process. The browser only talks to this server (a _backend for frontend_); it never calls an MCP server.
- **The MCP servers own the queue.** A proposed post lives in the MCP server, not in the panel's database. The panel
  shows it, and a human decision (approve / edit / reject) is sent back. The panel stores accounts, permissions,
  encrypted server credentials, gateway tokens, moderation records and an audit trail.

## Layers and the rules that keep them apart

| Folder                             | Role                                                                        | Rule                                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                         | Next.js routes and pages                                                    | Route files are one-liners that call the route table; no logic.                                                           |
| `src/servidor/`                    | Business logic (auth, permissions, moderation, gateway, crypto, mail, jobs) | **Imports nothing from Next.js or React** (ADR-022), so it runs unchanged from tests, scripts or another process.         |
| `src/servidor/http/rutas.ts`       | The single route table                                                      | Routes, tests and the isolation suite all read this one table: no untested route can exist.                               |
| `src/datos/`                       | Data-source interface for the UI                                            | Two implementations: `mock/` (sample, browser only) and `http/` (real API, validated with Zod). Chosen at **build time**. |
| `src/componentes/`, `src/estilos/` | UI                                                                          | `tokens.css` is the only place with colours and sizes.                                                                    |
| `src/i18n/`                        | Spanish / English texts                                                     | Every visible string exists in both languages.                                                                            |
| `drizzle/`                         | SQL migrations                                                              | Applied on start; tests and demo run the same migrations on PGlite.                                                       |

## Request flow (API)

1. `enrutador.ts` receives the request: origin check, **CSRF** double-submit token, body-size cap (256 KiB), rate limits.
2. The handler authenticates the session (better-auth), loads **current** permissions from the database (nothing is
   cached in the session, so revoking or expiring a permission takes effect on the next request).
3. The business function runs inside a transaction; sensitive actions require recent **re-authentication** and, for
   external servers or gateway tokens, the strong second factor (authenticator app).
4. Errors leave as **RFC 9457** problem documents; the audit log records who did what, never secrets or content.

## Data and secrets

- **Envelope encryption (AES-256-GCM):** server tokens and similar secrets are encrypted with a data key, itself
  wrapped by a master key that comes from a `SecretsProvider` (environment/file today; designed to be swapped for a
  remote guardian). The data key lives only in memory after start.
- **Append-only tables** for the audit trail, trust declarations and permission grants: rows are added, never edited.
- **Constraints in the database** back the rules the code enforces (single owner, coherent account state, valid
  permission sets), so a bug cannot silently break an invariant.

## Permissions model

Roles: `owner` (exactly one, enforced by a unique index), `admin` (delegated), `user`. Delegated permissions come in
pairs per area, and "manage" implies "view": Users, Moderation, Invitations. A grant can expire at an exact date and
time. Owner-only forever: blocking and deleting accounts, changing admin roles, evasion data (IP and fingerprints),
touching other admins.

## The MCP gateway

`/mcp/<slug>` authenticates a **gateway token** (only its hash is stored), checks the token's server scope and the
per-tool allow-list, applies a per-token rate limit, and translates Streamable HTTP ⇄ SSE through the official SDK
(sessionless, one shared upstream connection per server, safe retries). Activity is stored as metadata only, for 90 days.

## Testing strategy

- **Unit and component tests** run against **real PostgreSQL semantics (PGlite)** with the production migrations, so
  constraints and SQL are exercised, not mocked.
- **Isolation suite:** walks the whole route table and asserts one person can never read or change another's data.
- **End-to-end (Playwright)** with accessibility checks (axe), keyboard navigation and layout checks.
- **Build guard:** `check:sin-mock` fails the build if the sample data source (which accepts any password) is found
  in a production bundle.

## The local demo

`npm run demo` swaps exactly three things and nothing else: the database (PGlite on disk instead of PostgreSQL), the
mail sender (an in-memory mailbox instead of an email Worker) and secrets (random, generated once). It refuses to
start unless `JHESCLUSA_DEMO=1` **and** the address is `localhost`.

## Decisions worth reading

Zero-cost runtime and minimal dependencies · business logic free of the framework (ADR-022) · server-side permission
checks on every request · human approval as the main control against agent mistakes and prompt injection · explicit
trust declarations for third-party MCP servers · closed registration (invitation only).
