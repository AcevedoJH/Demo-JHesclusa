# JHesclusa

🇬🇧 English (default) · [🇪🇸 Español](README.es.md)

Web panel to **connect and supervise MCP servers** and to **review, edit and approve** what an AI agent
(Claude Code) proposes to publish. Nothing is published until a person approves it. Private repository;
the design, rules and mock-up live outside it, in `../planificacion-proyecto/` (start with its `README.md`;
frontend plan in document 25).

> **Current state:** the **frontend is complete** and **backend milestone 1 is closed** (sign-in with 2FA, the real inbox against the MCP, the gateway for Claude Code, human approval on, Instagram media checks). Milestone 2 (servers and gateway) is next: see the “Backend” list below and doc 32.

## Progress checklist

Tick marks are updated as work is completed. Frontend phases (**FE-n**) follow doc 25; project phases follow doc 07.

### Frontend (this repository)

- [x] **FE-1 — Visual foundations**
  - [x] Next.js + strict TypeScript, lint, formatting and quality scripts
  - [x] Mock-up styles ported without changing values (`tokens.css`, `componentes.css`, `app.css`)
  - [x] Light / dark / system theme without flicker
  - [x] Spanish and English interface (typed dictionaries, parity checked by a test)
  - [x] Base components (button, card, field, pill, alert, tabs, accessible modal, toasts…)
  - [x] Sign-in screen and a component gallery (development only)
- [x] **FE-2 — Public and access screens**
  - [x] Registration by invitation (link + code, age ≥ 18, lock after 5 attempts)
  - [x] Temporarily suspended account (notices 1/2/3) with the user's statement form
  - [x] Legal pages (ES/EN) with direct links to every cited law
  - [x] 404 and unexpected-error screens, sample data source and demo mode
- [x] **FE-3 — Panel structure and approval inbox**
  - [x] Sidebar, header, accessible mobile menu, "skip to content", simulated session and protected routes
  - [x] Inbox: counters, filters, list, Instagram-style preview, edit, approve / approve now / reject
  - [x] Edit conflicts (version check) without losing what was typed, real-time updates
  - [x] History and alignment with the real MCP server contract (v1.1.0)
- [x] **FE-4 — Servers, catalog and tokens**
  - [x] Servers list with Platform / External badge and status
  - [x] Add a server with the trust warning and signed declaration (password re-check)
  - [x] Tool explorer
  - [x] Catalog of platform servers by task
  - [x] Gateway tokens (shown only once) and "Connect Claude Code"
  - [x] Tests (unit, end-to-end and accessibility)
- [x] **FE-5 — Account and administration**
  - [x] Undo an approval: "Move back to pending" for approved posts still in the queue (MCP-06 done in the MCP server v1.2.0)
  - [x] My account and privacy (2FA, sessions, my declarations, export and delete data)
  - [x] Administration visible only to the owner and delegated admins; owner screen to grant, time-limit and revoke admin permission
  - [x] Users section (owner only): alphabetical list, search, show 10/20/50/200/all, manage permissions, last connection
  - [x] Invitations (invite by email, one-time code (1–7 days), account type, resend / regenerate / revoke)
  - [x] Moderation queue
  - [x] Public report form
- [x] **Help and support** (extra after FE-5)
  - [x] Searchable Help section (keyword search, topics by permission) and Support contact page
  - [x] Secret fields (tokens, signing keys) with a "Show" button that hides them again after 3 seconds
  - [x] Contact page with FAQ on the left and the form on the right (accept-terms checkbox, reCAPTCHA v3 notice), public FAQ page, "Back to JHesclusa" buttons
  - [x] Collapsible side menu (double arrow: icons only and the content takes the full width; it does not open on hover)
  - [x] Inbox tabs Pending · Queued · Published · All · Trash; send to the trash (with confirmation), restore, delete forever and empty the trash (MCP-07 is now in the server, v1.3.0; the panel still has to be connected to the real server)
  - [x] Tool lists of several servers can be open at once, each with its close button
- [x] **FE-6 — Quality, accessibility and mock-up comparison**
  - [x] Accessibility sweep with axe (WCAG 2.x AA + best practices) over 21 screens × desktop/mobile × light/dark × ES/EN: 0 issues, 0 horizontal overflow
  - [x] Keyboard, focus trap/return, skip-to-content, reduced motion; mock-up and app compared screen by screen
- [x] **FE-7 — Backend preparation**
  - [x] HTTP data source (`src/datos/http/`) implementing every data source of the interface with the same contract as the sample one
  - [x] Zod schemas at the boundary: a response that breaks the contract is never rendered
  - [x] Error handling for 401 / 403 / 404 / 412 / 422 / 429 / 5xx and network failures; automatic CSRF renewal; `If-Match` and `Idempotency-Key`
  - [x] Loading and error states with a "Retry" button on every screen; a 401 closes the local session, a suspended account goes to its screen
  - [x] Build-time source selection (`NEXT_PUBLIC_FUENTE_DATOS`) and `npm run check:sin-mock`: the sample source can never reach a production bundle
  - [x] Hand-over document for the backend (doc 30): endpoints per screen, error table, what is missing
- [x] **Living home page** (17/12, doc 35): soft moving light and dot grid behind the page, animated flow diagram (the action waits at JHesclusa until it is approved), light waves between sections, services orbiting the JHesclusa robot avatar, glass cards that fade in, a roadmap line that lights up as you scroll, and section images (the lock gate behind “How it works”, the shield behind “Principles”). All decorative, no external resources, and fully still with reduced motion (system setting or the panel's own option). Pending: the third image, for the roadmap
- [x] **Floating accessibility button** on every public page (17/12, doc 35): bottom-right, opens text size, high contrast, reduce animations and compact view; applied at once, saved on the device and, when signed in, to the account
- [x] **Spotlight effect on every card** of the public site (17/12, doc 35): now also on the services orbit, the «Principles» panel, the accessibility panel and the documentation lists; one shared piece, `linterna.ts`
- [x] **Mobile menu on its side and controls side** (17/12, doc 35): on mobile the menu is a box next to the ☰ button with the options aligned to its side; a switch (in the menu and in the accessibility panel) moves the menu, the brand and the accessibility button to the left; remembered on the device (`jah-menu-lado`). «Principles» on mobile shows the shield, with the text boxless and readable
- [x] **Mobile scroll effects on the landing page** (17/12, doc 35): «What it includes» becomes a pile of tilted cards that land one on top of the other, and «Roadmap» pins the section and walks through the cards one by one (points appear one at a time, with a pause, and the cards recede along the line like a rope). Only ≤800 px and without reduced motion; maths in `lib/apilado.ts`, hooks in `EfectosScroll.tsx`

### Backend (BE-n, doc 32; milestones from ADR-027)

> Last updated: 2026-12-02. **Milestone 1 is closed: deployed and verified on the owner's server** (panel at `jhesclusa.acevedojavier.dev`, behind Cloudflare Access; 2FA on; Instagram MCP registered). What is missing, in order, is ticked below; each block is detailed in doc 32.

> **Permissions by area and level (2026-12-18, ADR-051):** delegated admins get six permissions by area — Users (view / manage), Moderation (view / manage) and Invitations (send / manage) — with expiry at an exact date **and time**. A delegate can suspend and reactivate, but **never block or delete accounts, change roles, invite admins or see evasion data**; those stay owner-only. Migration 0039 (applies on deploy).

> **Progress since then (2026-12-10, local commits, not pushed yet; details in docs 15, 20 and 32):** password recovery by email (30 min, single use; closes **all** sessions by default, with an opt-out checkbox) · email change with 7-day revert · **BE-18** owner-isolation suite over the whole route table + 256 KiB JSON body cap · **BE-13** delegated admins (`admin_grants`, append-only; `moderation` and `invitations` permissions separately; checked on every request, 2FA required; `PUT /admin/users/{id}/admin-role`; expiry notice 7 days before) · **new-device sign-in email** (cookie fingerprint, no IP stored) · **`GET /me/export`** (download my data, no secrets) · security headers and CSP in `next.config.mjs`. Migrations 0027–0029 apply on deploy. Still pending for BE-13: Cloudflare Access JWT validation.

**Milestone 1 — Owner's real panel**

- [x] **BE-1 — Database and encryption** (PostgreSQL + Drizzle, AES-256-GCM envelope encryption, append-only audit)
- [ ] **BE-2 — Sign-in and account** (partial)
  - [x] argon2id passwords, closed registration, 2FA with recovery codes, CSRF, attempt limits, RFC 9457 errors
  - [x] Email change · password recovery · export my data (`GET /me/export`) · new-device notice _(2026-12-10)_
  - [ ] Real passkeys · list/close **one** session
- [x] **BE-3 — Real inbox against the MCP** (14 routes; one SSE connection per server; 2FA required; content-free audit)
  - [x] “Rejected” tab and “Move back to pending” button (reopen a rejection; MCP v1.4.0, MCP-08)
- [x] **BE-4 — Milestone 1 deployment** _(milestone 1 closed on 2026-12-02)_
  - [x] Guide executed: image published by GitHub Actions to GHCR, panel and database up, owner created, 2FA on, MCP registered with the script, MCP joined to `mcp_internal` (MCP-02, part 1), Cloudflare Access (Google) and tunnel
  - [x] **`REQUIRE_APPROVAL=true` on the MCP** and the agent (Claude Code) connected through the gateway: what it proposes lands in the inbox pending approval
  - [x] Emergency command `restablecer-clave` (owner password, optional `--quitar-2fa`) and Instagram token expiry notice with the `token-instagram` command to record the issue date
  - [ ] **First real publication** (Wednesday 2/12/2026 09:30): check `published` and that it shows on Instagram · stop publishing the MCP's ports (MCP-02, part 2)

**Milestone 2 — Servers and gateway** _(next)_

- [ ] **BE-7 — MCP gateway** (Claude Code goes through the panel) — _in progress_
  - [x] 7.1 Model and registration: the MCP's address and token (encrypted), checked when registering
  - [x] 7.2 Gateway tokens (create with 2FA, value shown once, per-server scope, revoke, max 20 active)
  - [x] 7.3 The `/mcp/<slug>` door (checks the token, scope and records last use)
  - [x] 7.4 Streamable HTTP ⇄ SSE translator (official SDK, sessionless, one shared connection per server, safe retries)
  - [x] 7.5 Per-tool permissions (allow-list per server), agent activity (metadata only, 90 days) and a 120 requests/minute limit per token. _The tools and activity screens arrive with BE-5._
  - [x] 7.6 Cloudflare Access service token for `/mcp/*` only (verified)
  - [x] 7.7 “Connect Claude Code”: real command in the UI; end-to-end test with the subscription done
- [ ] **BE-5 — Full MCP server management**: add from the UI, category, connect / disconnect / delete, real tool explorer, periodic health _(today a server is added with the `sembrar` script)_
- [ ] **BE-6 — External servers and trust declaration** (doc 12). Done in code: anti-SSRF client, signed declaration chain, re-confirmation on tool changes, personal registry + export, owner controls (disable server / block host / suspended accounts), per-person limit (60 req/min) and egress-isolation scripts (`despliegue/aplicar-aislamiento.sh`, `verificar-aislamiento.sh`). **Pending (operator, not code): apply and verify the network isolation on the server (doc 08) before inviting anyone**; step 6.10 (closing + legal text review) remains
- [ ] **BE-8 — Categories and sections** · [ ] **BE-9 — Notice inbox** · [ ] **BE-10 — Platform server catalog**

**Milestone 3 — Invitation-only beta**

- [ ] BE-11 transactional mail · BE-12 invitations and registration · BE-13 users, roles and delegates · BE-14 account lifecycle · BE-15 sign-in providers · BE-16 moderation · BE-17 contact and report · BE-18 quotas and isolation · BE-19 automatic trash · BE-20 technical compliance
  - BE-15 (sign-in with Google, Microsoft and GitHub): built and tested with a simulated provider (server rules, buttons, linked accounts in “My account”); **not active** until the owner creates the OAuth apps and sets the `OAUTH_*` variables. Without them every button says the provider is not enabled yet and password sign-in is unaffected.
  - [x] BE-16 bis (17/12): **lift the block on a deleted account's email, owner only**. The block is detected automatically when inviting: only the owner gets the category and date in the `409 email_blocked`, and only then does “Lift the block and invite again” appear (reason + password, spent each time; audited without the email). Delegates, even with every permission, get `403` (`POST /admin/blocked-emails/unblock`).

**Milestone 4 — Operations and hardening**

- [ ] BE-21 secrets guardian (Worker) · BE-22 R2 backups · BE-23 observability · BE-25 final security · BE-26 performance
- [ ] **BE-24 — CI/CD** (partial)
  - [x] GitHub Actions workflow: types, lint and tests; image build and publish to GHCR; keep only the last 3 versions
  - [ ] `npm audit`, secret scanning, Dependabot, tests against real PostgreSQL, e2e in CI

### Project (all phases, doc 07)

- [x] **Phase 0 — Planning and mock-up** (owner's final review pending)
- [x] **Phase 1 — MCP approval and admin API** (deployed with GitLab CI/CD; `REQUIRE_APPROVAL=true` active; MCP v1.6.0 with media inspection)
- [ ] **Phase 2 — Panel base** (real login, database, CI, hardened image) — _in progress: see “Backend”_
- [ ] **Phase 3 — Approval inbox with the real MCP server**
- [ ] **Phase 4 — MCP server management**
- [ ] **Phase 5 — MCP gateway** (Claude Code goes through the panel)
- [ ] **Phase 6 — Hardening and operations** (backups, alerts, secrets guardian)
- [ ] **Phase 7 — Legal compliance and invitation-only beta**

## Project rules

- Code is **commented for a junior programmer** (brief, per block: what it does and why).
- **Zero cost**: minimal, free dependencies.
- The owner makes all commits and pushes; Cloudflare is managed only by the owner.

## Updating the panel on the server (manual, every time)

**Rule:** every time the GitHub Actions workflow finishes green with a new version, **the server does NOT update itself**. Updating is your decision (ADR-037). On the server, in the panel folder (`~/jhesclusa`):

```bash
cd ~/jhesclusa
docker compose pull          # 1) download the new image from GHCR (nothing changes yet)
docker compose up -d         # 2) recreate the panel with the new image (runs database migrations on start)
docker compose ps            # 3) check both services are "healthy"
curl -s http://127.0.0.1:3100/api/healthz     # 4) must answer {"ok":true}
```

- **When:** after GitHub → _Actions_ shows the "Build and publish the image" job green. If the workflow failed there is **no new image** and the server keeps the previous one.
- **Which version is running:** `docker inspect jhesclusa-panel --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'` prints the commit; compare it with GitHub. (If empty: `docker compose images`.)
- **Roll back:** set `PANEL_VERSION=sha-xxxxxxx` (an older tag, visible in GitHub → _Packages_) in `~/jhesclusa/.env` and run `docker compose up -d`. **Careful:** database migrations only move forward; if the new version changed the database, restore the backup first.
- **The Instagram MCP is different:** it deploys **by itself** with GitLab CI/CD on every push to `main` (ADR-035). The panel does not.
- **Why it is not automatic:** an automatic update would deploy to production any image that reaches GHCR, and migrations cannot be undone. Keeping this step manual is a safety gate. Details and alternatives: doc 08 in the planning folder.

## Emergency: reset the owner's password

If you lose the panel password, run this **on the server** (it only works from there: it needs access to the panel container, and no web route triggers it). It contains no secrets, so it is safe to keep in a public repository:

```bash
cd ~/jhesclusa
docker compose run --rm -it panel node dist-scripts/sembrar.mjs restablecer-clave --correo your@email.example
```

- It asks for the **new password** (at least 12 characters) **twice**, without showing it. Do **not** type the password in the command line (it would stay in the shell history). If you prefer a file: `--clave-file /path/file`, created with `chmod 600` and wiped afterwards (`shred -u`).
- It stores the new argon2id hash, **closes every open session** of the owner and logs it in the audit trail (no secrets). The **2FA is kept**: sign in with the new password and your code.
- Lost your phone and recovery codes too? Add `--quitar-2fa`: it turns 2FA off and the panel will make you enable it again when you sign in.
- Only the **owner** can be reset this way. It does not touch Cloudflare Access (Google sign-in), gateway tokens or the MCP tokens.
- If the panel says “too many attempts”, wait a few minutes or run `docker compose restart panel`.
- The command lives in the deployed image, so it is available after `docker compose pull && docker compose up -d`.
- **What can really lock you out is losing server access or the secrets, not this command.** Keep SSH access and the panel `.env` (above all `ENCRYPTION_KEY`) in your password manager. Details: doc 08 in the planning folder.

## Demo mode

In development (or building with `NEXT_PUBLIC_MODO_DEMO=1`) helper links and test codes are shown
(invitation `demo-token`, code `JAH-7K4Q-9M2X`). Sign-in accepts any valid-looking email and any password;
an email starting with `usuario` signs in without administration rights. Disabled in real production.

## Commands (Node 22)

| Command                       | Purpose                                                                 |
| ----------------------------- | ----------------------------------------------------------------------- |
| `npm install`                 | Install dependencies                                                    |
| `npm run dev`                 | Development mode (http://localhost:3000)                                |
| `npm run build` / `npm start` | Build and run the production version                                    |
| `npm run typecheck`           | Type check (strict TypeScript)                                          |
| `npm run lint`                | ESLint                                                                  |
| `npm test`                    | Unit and component tests (Vitest)                                       |
| `npm run e2e`                 | Builds in demo mode and runs browser tests (Playwright, system Chrome)  |
| `npm run build:http`          | Production build against the real API (`NEXT_PUBLIC_FUENTE_DATOS=http`) |
| `npm run check:sin-mock`      | `build:http` + fails if the sample source is inside the bundle          |
| `npm run check`               | Types + lint + tests                                                    |
| `npm run format`              | Format the code (Prettier)                                              |

## Structure (`src/`)

- `app/` — screens (Next.js routes): `(publico)` access, registration, suspended, legal; `(panel)` signed-in panel; `dev/` development only.
- `componentes/ui/` — reusable pieces. `componentes/estructura/` — app frame. `componentes/pantallas/` and `componentes/panel/` — full screens.
- `contenido/` — legal texts and the register of laws with official links. `configuracion/` — owner data and demo mode.
- `datos/` — data source: interface, sample implementation (`mock/`), real HTTP implementation (`http/`: client, errors, Zod schemas) and the build-time selection (`seleccion.ts`).
- `estilos/` — `tokens.css` (the only place with colors and sizes), `componentes.css`, `app.css`.
- `i18n/` — Spanish and English texts and the language/theme provider.
- `servidor/` — business logic **without importing anything from Next.js** (ADR-022); empty until the backend.
- `lib/` — utilities. `pruebas/` — unit tests. `e2e/` (project root) — browser tests.
