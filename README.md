# JHesclusa

**Your agent proposes. You decide.**
A control panel that connects an AI agent (Claude Code, for example) to your tools through
[MCP](https://modelcontextprotocol.io) servers, **with a human approval step before anything is published or sent**.

> 🇪🇸 Resumen en español al final de este documento y en [`README.es.md`](README.es.md).

- **Live application:** <https://jhesclusa.com> (public site and legal pages; the panel, at `app.jhesclusa.com`, is invitation-only).
- **Real-world use:** the first connected server publishes to the Instagram account
  [**@recuperafit**](https://www.instagram.com/recuperafit/): the agent proposes a post, it waits in the approval inbox,
  and a person reviews and approves it before it goes out.
- **Built with Claude Code.** I designed the product, made every architectural decision and reviewed every change;
  [Claude Code](https://claude.com/claude-code) wrote most of the code under that direction, with tests as the safety net.
  The project history (over 200 commits, Nov 27 – Dec 18, 2026) shows how it grew.

## Try it locally (no accounts, no services)

Requires Node 22.

```bash
npm install
npm run demo        # first run compiles the app (a few minutes)
# open http://localhost:3000
```

This runs the **real server** (same code, same security rules) on an embedded PostgreSQL (PGlite) with sample data.
Nothing is ever sent: every email the server would send (2FA codes, invitations, password resets) shows up in a
local mailbox at **<http://localhost:3000/dev/correos>**, which also lists the sample accounts and the current 2FA
codes of the privileged ones (they use a real authenticator-app flow).

| Account (`@demo.example`) | Role            | Notes                                          |
| ------------------------- | --------------- | ---------------------------------------------- |
| `owner`                   | Owner           | everything; 2FA code shown in the mailbox page |
| `admin.users`             | Delegated admin | manages users, sends invitations               |
| `admin.moderation`        | Delegated admin | moderation only; permission expires in 5 days  |
| `alice`, `bob`, `carol`   | Users           | `carol` has one moderation warning             |

Password for all of them: `demo-password-2026`. To reset everything, stop the demo and delete `.demo-data/`.
The demo only starts when `JHESCLUSA_DEMO=1` (set by `npm run demo`) **and** it listens on `localhost`.
External integrations (Instagram, Cloudflare Access, email/forms Workers, reCAPTCHA) are not part of the demo.

## What it does

- **Approval inbox:** posts proposed by the agent wait for a human decision; approve, edit, reject, or move back to pending.
- **MCP gateway:** the agent talks to `/mcp/<server>` on the panel with a scoped, revocable token; the panel checks
  permissions per tool, records metadata-only activity and rate-limits each token.
- **Server management:** register MCP servers, per-tool allow-lists, health checks, and **external servers behind an
  explicit trust declaration** (anti-SSRF client, signed declaration chain, re-confirmation when tools change).
- **Accounts:** invitation-only registration, argon2id passwords, 2FA (authenticator app, email code, recovery codes),
  email change with 7-day revert, password recovery, new-device alerts, data export, self-service account deletion.
- **Roles and delegation:** one owner plus delegated admins with permissions **by area and level** (Users, Moderation,
  Invitations; view / manage) that expire at an exact date and time. Blocking and deleting accounts, changing roles
  and seeing evasion data are never delegated.
- **Moderation and legal:** warnings (1–3), suspension and block flows, evidence kept to a minimum, reports of illegal
  content (DSA art. 16), bilingual legal texts (ES/EN).
- **Public site:** an animated landing page with scroll effects, accessibility panel (text size, contrast, reduced motion), Spanish and English UI.

## Quality

| Check                                                             | Command                  | Result                |
| ----------------------------------------------------------------- | ------------------------ | --------------------- |
| Types (strict TypeScript)                                         | `npm run typecheck`      | clean                 |
| Lint                                                              | `npm run lint`           | clean                 |
| Unit and component tests (Vitest, real PostgreSQL via PGlite)     | `npm test`               | ≈2,200 tests          |
| End-to-end tests (Playwright) + accessibility (axe)               | `npm run e2e`            | ≈220 tests            |
| Guard: the sample data source can never reach a production bundle | `npm run check:sin-mock` | enforced in the build |

CI (GitHub Actions) runs types, lint and tests on every push, with minimal token permissions and actions pinned by hash.

## Technology

Next.js 16 · React 19 · TypeScript (strict) · Drizzle ORM · PostgreSQL (PGlite for tests and the demo) · better-auth ·
Zod · Vitest · Playwright. Almost no runtime dependencies on purpose (see [`ARCHITECTURE.md`](ARCHITECTURE.md)).

## Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md): layers, request flow, data and the main decisions.
- [`SECURITY.md`](SECURITY.md): security model and how to report a problem.
- [`GLOSSARY.md`](GLOSSARY.md): the code uses Spanish identifiers; this maps them to English.

## Commands

| Command                       | Purpose                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------- |
| `npm run demo`                | Real server + embedded database + sample data, on localhost                  |
| `npm run build:publica`       | Public demo: sample data, straight to sign-in, without administration        |
| `npm run build:estatica`      | The same public demo as static files in `out/` (for static hosting)          |
| `npm run dev`                 | Development mode against the in-browser sample data source                   |
| `npm run build` / `npm start` | Production build / run                                                       |
| `npm run check`               | Types + lint + tests                                                         |
| `npm run e2e`                 | Browser tests (Playwright, system Chrome)                                    |
| `npm run check:sin-mock`      | Production build against the real API; fails if sample data is in the bundle |
| `npm run format`              | Prettier                                                                     |

## Rights

© 2026 Javier Acevedo. All rights reserved. You can read the code and run it locally to evaluate it; see
[`LICENSE`](LICENSE).

## A note on language

Identifiers (files, functions, tables) are in **Spanish**, the language of the product's first users; comments and
documentation here are in English. See the [glossary](GLOSSARY.md). The interface is bilingual (ES/EN).

## Resumen en español

JHesclusa es un panel donde un agente de IA **propone** y una persona **decide**: conecta al agente con servidores MCP
y exige aprobación humana antes de publicar. Este repositorio es una **muestra de código** para revisar. `npm install && npm run demo` levanta el servidor
real con datos de ejemplo en local; los correos se ven en `/dev/correos`.
