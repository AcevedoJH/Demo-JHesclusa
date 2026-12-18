/**
 * Tables of the panel's database (PostgreSQL, Drizzle).
 * Only what is essential at first; it grows with each milestone (each change = a new migration).
 *
 * Rule: every table with user data carries `propietario` (owner_id), and the audit trail is
 * APPEND-ONLY (a migration protects it with a trigger: it cannot be edited or deleted).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The envelope-encryption data key, ALREADY WRAPPED with the master key (see `secretos/boveda.ts`).
 * There is a single row (`id = 'principal'`).
 */
export const clavesDatos = pgTable("claves_datos", {
  id: text("id").primaryKey(),
  claveEnvuelta: text("clave_envuelta").notNull(),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Audit trail of human actions (who, what, when, from where).
 * It does NOT store content (captions, media): only metadata and references.
 */
export const auditoria = pgTable("auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  cuando: timestamp("cuando", { withTimezone: true }).notNull().defaultNow(),
  /** Whom the affected data belongs to (user id), if applicable. */
  propietario: text("propietario"),
  /** Who did the action (user id or `sistema`). */
  actor: text("actor").notNull(),
  /** What was done, as a stable code: `publicacion.aprobar`, `token.revocar`… */
  accion: text("accion").notNull(),
  /** Affected MCP server (id), if applicable. */
  servidor: text("servidor"),
  /** Reference of the affected item (e.g. the post's id in the MCP). */
  referencia: text("referencia"),
  /** NON-sensitive details (edited field, version…). Never secrets or content. */
  detalles: jsonb("detalles").$type<Record<string, unknown>>(),
  ip: text("ip"),
});

/* ------------------------------------------------------------------------------------------ */
/* Accounts and sessions: tables used by Better Auth */
/* ------------------------------------------------------------------------------------------ */
/* NOTE: the PROPERTY NAMES (name, email, emailVerified…) are required by the library and cannot */
/* be changed; the SQL column names (in quotes) are our own. */

/** A person with an account. At first only the owner exists (created by a script). */
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    /** User name: the one shown in the panel. It is NOT the real name (see `nombreCompleto`). */
    name: text("name").notNull(),
    /**
     * Real full name, ONLY for moderation and legal requests: it is shown to nobody except
     * the owner when managing the account. The person declares it true when registering (`nombreDeclaradoEn`).
     * `null` on accounts created before this column: they are asked to complete it in their profile.
     */
    nombreCompleto: text("nombre_completo"),
    nombreDeclaradoEn: timestamp("nombre_declarado_en", { withTimezone: true }),
    /** Chosen preset avatar (id from `lib/avatares.ts`); `null` = initials. Photos cannot be uploaded. */
    avatar: text("avatar"),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    /** Is two-step verification switched on? (managed by the 2FA plugin). */
    twoFactorEnabled: boolean("two_factor_enabled").default(false),
    /** Role: `owner` (the single owner), `admin` (delegate, granted in `admin_grants`) or `user`. */
    rol: text("rol").notNull().default("user"),
    /**
     * Account suspended by moderation. With a date, the gateway stops serving its tokens
     * (a suspended account does not call third-party servers). `null` = in force.
     */
    suspendidoEn: timestamp("suspendido_en", { withTimezone: true }),
    /**
     * Account state: `active` → `suspended` (indefinite, until the owner lifts it)
     * → `active` or `blocked`. It is the source of truth; `suspendido_en` is the DATE since which it has not been
     * active and the gateway already honours it. A database constraint forces them to always go together.
     */
    estado: text("estado").notNull().default("active"),
    /** Current warnings (0–3). Each warning expires 12 months after the last one: see `ultimoAvisoEn`. */
    avisosN: integer("avisos_n").notNull().default(0),
    ultimoAvisoEn: timestamp("ultimo_aviso_en", { withTimezone: true }),
    /**
     * Deletion requested by the person themselves: date on which the account will be purged unless they cancel
     * (14-day grace period). `null` = no deletion requested. A suspension or a block cancels it.
     */
    bajaProgramadaEn: timestamp("baja_programada_en", { withTimezone: true }),
    /**
     * The person's last activity (12-month inactivity rule): updated on sign-in and, once a day, brought up to date with their most
     * recent session or gateway token. It is NOT the "last connection" the owner sees (that comes from the most recent
     * session): this one survives even if sessions are closed.
     */
    ultimoAccesoEn: timestamp("ultimo_acceso_en", { withTimezone: true }),
    /**
     * When the inactivity notice was DELIVERED (at 11 months). Only filled in if the email was really delivered:
     * without a delivered notice a deletion for inactivity is never scheduled. It is cleared if the person comes back.
     */
    avisoInactividadEn: timestamp("aviso_inactividad_en", { withTimezone: true }),
    /**
     * OPTIONAL recovery email (owner's decision). It is used to recover the password: the link goes to the email
     * the person types and a COPY to the other of the two. Until it is confirmed with a link (`correoRecuperacionVerificado`)
     * it is NOT used. It may be the same as the sign-in email (the person's responsibility, no warning).
     */
    correoRecuperacion: text("correo_recuperacion"),
    correoRecuperacionVerificado: boolean("correo_recuperacion_verificado")
      .notNull()
      .default(false),
  },
  (t) => [
    check("user_estado_valido", sql`${t.estado} in ('active', 'suspended', 'blocked')`),
    check("user_avisos_rango", sql`${t.avisosN} between 0 and 3`),
    // Coherence: "active" ⇔ no suspension date. This way the gateway (which looks at the date) and moderation (which
    // looks at the state) can never disagree, not even through a code bug.
    check("user_estado_coherente", sql`(${t.estado} = 'active') = (${t.suspendidoEn} is null)`),
    // The owner is UNIQUE: the database itself prevents there being two.
    uniqueIndex("un_solo_titular")
      .on(t.rol)
      .where(sql`${t.rol} = 'owner'`),
  ],
);

/** Open sessions (one per device). The cookie carries the `token`. */
export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .$onUpdate(() => new Date()),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  /**
   * Last time the PERSON was active (not automatic requests): reported by the browser with
   * `POST /me/activity`. It only counts if they chose to sign out on inactivity. `null` = not recorded yet.
   */
  ultimaActividad: timestamp("ultima_actividad", { withTimezone: true }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

/** A person's ways of signing in: password (argon2id hash) and, later, providers (Google…). */
export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  /** Password hash (argon2id). Never the plain password. */
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .$onUpdate(() => new Date()),
});

/** One-time codes of the library itself (temporary verifications). */
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** Second factor (TOTP) and recovery codes. `secret` and `backupCodes` are ENCRYPTED by the library. */
export const twoFactor = pgTable("two_factor", {
  id: text("id").primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  verified: boolean("verified").default(true),
  failedVerificationCount: integer("failed_verification_count").default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/* ------------------------------------------------------------------------------------------ */
/* Person's settings (GET/PUT /me/settings) */
/* ------------------------------------------------------------------------------------------ */

/** Each person's preferences: trash period and which actions ask for a second confirmation. */
export const ajustesUsuario = pgTable("ajustes_usuario", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Days in the trash before automatic deletion (7, 14, 30, 60 or 90). */
  diasPapelera: integer("dias_papelera").notNull().default(30),
  /** `true` = ask for confirmation. Keys: revocarToken, revocarInvitacion, enviarAPapelera. */
  confirmaciones: jsonb("confirmaciones")
    .$type<Record<string, boolean>>()
    .notNull()
    .default({ revocarToken: true, revocarInvitacion: true, enviarAPapelera: true }),
  /** Language of the emails the person receives: "es", "en" or nothing (not chosen). */
  idiomaNotificaciones: text("idioma_notificaciones"),
  /** New preferences by topic (notices, time…); validated by `servidor/ajustes/preferencias.ts`. */
  preferencias: jsonb("preferencias").$type<Record<string, unknown>>().notNull().default({}),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/* ------------------------------------------------------------------------------------------ */
/* Platform MCP services */
/* ------------------------------------------------------------------------------------------ */

/**
 * A shared MCP SERVICE operated by the owner (today, the multipurpose MCP). It belongs to nobody in particular: it has NO
 * `propietario`. It stores ONE service credential for all the servers that live in it: the encrypted master
 * secret, from which the panel DERIVES a different token per server on each request
 * (`mcp/tokenDerivado.ts`). Rotating the administration token means changing ONE value, here.
 */
export const serviciosMcp = pgTable(
  "servicios_mcp",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Short, stable identifier of the service, e.g. `multiuso`. */
    slug: text("slug").notNull(),
    /** INTERNAL address of the administration door, e.g. `http://multipurpose-mcp:3001`. It never reaches the browser. */
    urlAdmin: text("url_admin").notNull(),
    /** INTERNAL address of the MCP door (the agents' one), e.g. `http://multipurpose-mcp:3000`: used by the gateway. */
    urlMcp: text("url_mcp").notNull(),
    /** The service's `ADMIN_TOKEN` (the master secret), ENCRYPTED with the vault (the context binds it to this row). */
    secretoMaestroCifrado: text("secreto_maestro_cifrado").notNull(),
    /** Date (YYYY-MM-DD) on which the current secret was set: to warn after 30 days. `null` = not recorded. */
    rotadoEn: text("rotado_en"),
    /** Goes up with every change (optimistic concurrency). */
    version: integer("version").notNull().default(1),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("servicios_mcp_slug").on(t.slug)],
);

/* ------------------------------------------------------------------------------------------ */
/* MCP servers */
/* ------------------------------------------------------------------------------------------ */

/**
 * A person's MCP server. At first only platform servers with an approval queue
 * (`approval-queue`). External servers and the trust declaration came later.
 * It is always queried by `propietario`: nobody sees or touches another person's servers.
 */
export const servidoresMcp = pgTable(
  "servidores_mcp",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propietario: text("propietario")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    slug: text("slug").notNull(),
    /** `platform` (operated by the owner) or `external` (a third party's). */
    origen: text("origen").notNull().default("platform"),
    /** `approval-queue` (has an approval queue) or `generic`. */
    tipo: text("tipo").notNull().default("approval-queue"),
    transporte: text("transporte").notNull().default("sse"),
    /**
     * INTERNAL address of the administration API, e.g. `http://mcp-instagram:3001`. It never reaches the browser.
     * `null` on EXTERNAL servers: they have no administration API.
     */
    urlAdmin: text("url_admin"),
    /** The server's `ADMIN_TOKEN`, ENCRYPTED with the vault (the context binds the value to this row). `null` on external ones. */
    tokenAdminCifrado: text("token_admin_cifrado"),
    /**
     * INTERNAL address of the MCP server itself (the one agents use), e.g. `http://mcp-instagram:3000`.
     * Used by the GATEWAY to forward Claude Code's calls. Empty on servers that predate the gateway.
     */
    urlMcp: text("url_mcp"),
    /** The server's `MCP_AUTH_TOKEN` (the one its MCP endpoint accepts), ENCRYPTED. Always goes together with `urlMcp`. */
    tokenMcpCifrado: text("token_mcp_cifrado"),
    /**
     * GATEWAY per-tool permissions: `null` = every tool of the server; a list = ONLY those
     * (the rest are neither visible nor callable; a new tool of the server stays blocked until it
     * is added); an empty list = none.
     */
    herramientasPermitidas: text("herramientas_permitidas").array(),
    versionContrato: text("version_contrato").notNull().default("1"),
    /** Date (YYYY-MM-DD) on which the Instagram token was issued (it lasts ~60 days): to warn before it expires. */
    tokenExternoEmitidoEn: text("token_externo_emitido_en"),
    /** How many days the Instagram token is valid from issue (Meta gives ~60, but the person can change it). */
    tokenExternoVigenciaDias: integer("token_externo_vigencia_dias").notNull().default(60),
    /** How many days ahead it warns that it expires (3, 7, 14 or 30); `null` = no warning. */
    tokenExternoAvisoDias: integer("token_externo_aviso_dias"),
    /** Category: `social`, `correo` (mail), `calendario` (calendar), `notas` (notes), `mensajeria` (messaging) or `otros` (other). */
    categoria: text("categoria").notNull().default("social"),
    /** `false` = DISCONNECTED by the person (temporary): the gateway rejects it and it is not checked. Not the same as "offline". */
    conectado: boolean("conectado").notNull().default(true),
    desconectadoEn: timestamp("desconectado_en", { withTimezone: true }),
    /** Result of the last health check (`online` / `offline`) and when it was done; `null` if it was never checked. */
    ultimoEstado: text("ultimo_estado"),
    ultimaComprobacion: timestamp("ultima_comprobacion", { withTimezone: true }),
    /** Since when it has been continuously "offline" (`null` if online). Set by the health check. */
    caidoDesde: timestamp("caido_desde", { withTimezone: true }),
    /** When the "your server is down" email for this outage was DELIVERED (`null` = not yet warned). Avoids repeating it. */
    avisoCaidaEn: timestamp("aviso_caida_en", { withTimezone: true }),
    /** When the owner was DELIVERED the notice of this outage (platform servers only, at 30 min). Separate from the person's one. */
    avisoCaidaTitularEn: timestamp("aviso_caida_titular_en", { withTimezone: true }),
    /** Tools it announced at the last check (`null` if unknown). */
    herramientasN: integer("herramientas_n"),
    /** Version the server claimed in its manifest (informational). */
    versionServidor: text("version_servidor"),
    /** Goes up with every edit: optimistic concurrency (`If-Match`). */
    version: integer("version").notNull().default(1),
    /** External only: host and canonical address that were trusted (and where the token travels). */
    host: text("host"),
    urlCanonica: text("url_canonica"),
    /** External only: SHA-256 fingerprint of the tool list that was accepted (name, description and schema). */
    huellaHerramientas: text("huella_herramientas"),
    /**
     * External only: what was accepted when signing, tool by tool (`n` name, `h` fingerprint of its description and
     * schema). Used to show WHAT changed when the server asks to be re-confirmed (added, removed, modified).
     */
    herramientasAceptadas: jsonb("herramientas_aceptadas").$type<Array<{ n: string; h: string }>>(),
    /** External only: the fingerprint or the URL changed since the last declaration → the gateway rejects it until re-confirmed. */
    requiereReconfirmacion: boolean("requiere_reconfirmacion").notNull().default(false),
    /** External only: the owner disabled it for everybody. Different from `conectado`, which the person decides. */
    desactivadoPorTitular: boolean("desactivado_por_titular").notNull().default(false),
    /**
     * MULTIPURPOSE servers only (`tipo = 'multipurpose'`): the service where they live (`servicios_mcp`, which
     * holds the service credential) and the id of their PROFILE inside the MCP. One panel server = one MCP profile.
     * `restrict`: a service with live servers cannot be deleted.
     */
    servicioId: uuid("servicio_id").references(() => serviciosMcp.id, { onDelete: "restrict" }),
    perfilMcp: text("perfil_mcp"),
    /**
     * Multipurpose only (moderation): the MCP CONFIRMED that this profile is paused (account suspended or blocked) and since
     * when. `null` = not paused. The DESIRED state comes from the person's state; this column is what the MCP
     * confirmed, and the reconciler (`moderacion/pausa.ts`) brings the two into line.
     */
    pausadoEn: timestamp("pausado_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("servidores_mcp_propietario_slug").on(t.propietario, t.slug),
    // The NAME of a multipurpose server is unique per person, CASE-INSENSITIVE (so "Shop" and "shop" are not
    // confused in the dropdown). Only for multipurpose ones: it does not affect servers that already existed.
    uniqueIndex("servidores_mcp_multiuso_nombre")
      .on(t.propietario, sql`lower(${t.nombre})`)
      .where(sql`${t.tipo} = 'multipurpose'`),
    // An MCP profile belongs to a single panel server.
    uniqueIndex("servidores_mcp_perfil_mcp")
      .on(t.servicioId, t.perfilMcp)
      .where(sql`${t.perfilMcp} is not null`),
  ],
);

/**
 * Trust declarations. APPEND-ONLY table: a database trigger prevents deleting and modifying; the only thing that can
 * change is `revocada_en` (once). It deliberately has NO foreign keys: the record must outlive the server and the
 * account. Each row carries an HMAC seal chained to the previous one of the SAME person (`secuencia`, `sello_previo`):
 * removing or altering one is detectable.
 */
export const declaracionesConfianza = pgTable(
  "declaraciones_confianza",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuario: text("usuario").notNull(),
    /** Position in that person's chain (1, 2, 3…). */
    secuencia: integer("secuencia").notNull(),
    servidorId: text("servidor_id").notNull(),
    servidorNombre: text("servidor_nombre").notNull(),
    urlCanonica: text("url_canonica").notNull(),
    host: text("host").notNull(),
    textoVersion: text("texto_version").notNull(),
    textoSha256: text("texto_sha256").notNull(),
    terminosVersion: text("terminos_version").notNull(),
    /** `password` or `passkey` (how they re-authenticated). */
    confirmadoCon: text("confirmado_con").notNull(),
    sesionId: text("sesion_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    aceptadaEn: timestamp("aceptada_en", { withTimezone: true }).notNull().defaultNow(),
    huellaHerramientas: text("huella_herramientas"),
    /** `alta` (first registration) or `reconfirmacion` (re-confirmation). */
    motivo: text("motivo").notNull().default("alta"),
    /** When the server was removed. The only modifiable field, and only from `null` to a date. */
    revocadaEn: timestamp("revocada_en", { withTimezone: true }),
    /** `record_hmac` of this person's previous row (`""` on the first). */
    selloPrevio: text("sello_previo").notNull(),
    recordHmac: text("record_hmac").notNull(),
  },
  (t) => [uniqueIndex("declaraciones_usuario_secuencia").on(t.usuario, t.secuencia)],
);

/** Hosts the owner blocks for everybody: they can neither be registered nor called. */
export const hostsBloqueados = pgTable("hosts_bloqueados", {
  host: text("host").primaryKey(),
  motivo: text("motivo").notNull().default(""),
  bloqueadoPor: text("bloqueado_por").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Gateway tokens: the credential Claude Code uses to reach the servers through the panel.
 * ONLY the fingerprint (SHA-256) is stored; the full value is shown once, when it is created.
 */
export const tokensGateway = pgTable(
  "tokens_gateway",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propietario: text("propietario")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    /** SHA-256 (hexadecimal) of the token. Unique: it is how the token arriving in a request is looked up. */
    huella: text("huella").notNull(),
    /** `true` = gives access to ALL of the person's servers (including ones created later). */
    todos: boolean("todos").notNull().default(false),
    /** If `todos` is false: the specific servers (ids) it gives access to. */
    servidores: uuid("servidores")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** `Idempotency-Key` of the request that created it (if any): a retry does not create a second token. */
    claveIdempotencia: text("clave_idempotencia"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    ultimoUso: timestamp("ultimo_uso", { withTimezone: true }),
    revocadoEn: timestamp("revocado_en", { withTimezone: true }),
    /** When it expires (the gateway rejects it from then on); `null` = never expires. */
    expiraEn: timestamp("expira_en", { withTimezone: true }),
    /** How many days ahead it warns of expiry (3, 7, 14 or 30); `null` = no warning. */
    avisoDias: integer("aviso_dias"),
  },
  (t) => [
    uniqueIndex("tokens_gateway_huella").on(t.huella),
    uniqueIndex("tokens_gateway_idempotencia").on(t.propietario, t.claveIdempotencia),
  ],
);

/**
 * GATEWAY activity: what the agent (Claude Code) did and with what result. METADATA ONLY: which request, which
 * tool, when, how long it took and how it ended; NEVER the arguments or what the tool returned (they may
 * carry personal data). Kept for 90 days. `servidor` and `token` are deliberately not foreign keys:
 * if the server is deleted or the token revoked, the history stays.
 */
export const actividadGateway = pgTable(
  "actividad_gateway",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cuando: timestamp("cuando", { withTimezone: true }).notNull().defaultNow(),
    propietario: text("propietario")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    servidor: uuid("servidor").notNull(),
    token: uuid("token").notNull(),
    /** `tools/list`, `tools/call` or `limitado` (rejected for too many requests). */
    accion: text("accion").notNull(),
    /** Name of the tool (only in `tools/call`). */
    herramienta: text("herramienta"),
    /** `ok`, `error` (the server or the tool failed), `denegado` (not allowed) or `limitado`. */
    resultado: text("resultado").notNull(),
    duracionMs: integer("duracion_ms"),
    /** Stable error code, if any (e.g. `tool_error`, `-32603`). Never free text. */
    codigo: text("codigo"),
  },
  (t) => [index("actividad_gateway_servidor_cuando").on(t.propietario, t.servidor, t.cuando, t.id)],
);

/**
 * NOTICE INBOX. One row per CONDITION and person (e.g. "2FA not enabled"), not each time it is detected: so it is
 * not duplicated. The condition resolves ITSELF when it stops holding (`resuelto_en`); if it comes back later a new
 * row is born (the previous one stays as history). The partial unique index guarantees it in the database itself:
 * there cannot be two ACTIVE rows with the same `clave` for the same person.
 *
 * `datos` carries only what is needed to write the text (days left, server name…): NEVER
 * secrets, tokens or post content.
 */
export const avisos = pgTable(
  "avisos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propietario: text("propietario")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Identifier of the condition: `dos_factores`, `token_caducidad`, `token_sin_fecha`, `servidor_offline:<id>`. */
    clave: text("clave").notNull(),
    /** Stable type so the interface picks the text: `two_factor_missing`, `instagram_token_expiring`… */
    tipo: text("tipo").notNull(),
    /** `info` | `warn` | `critical` (only `critical` can be a banner). */
    severidad: text("severidad").notNull(),
    datos: jsonb("datos").$type<Record<string, string | number>>().notNull().default({}),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    /** When the person opened the inbox with this notice inside (the little counter and the flash stop). */
    vistoEn: timestamp("visto_en", { withTimezone: true }),
    /** "I already know": it is not shown again while the condition remains active. */
    descartadoEn: timestamp("descartado_en", { withTimezone: true }),
    /** The condition stopped holding. */
    resueltoEn: timestamp("resuelto_en", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("avisos_activo_unico")
      .on(t.propietario, t.clave)
      .where(sql`${t.resueltoEn} is null`),
    index("avisos_propietario").on(t.propietario),
  ],
);

/* ------------------------------------------------------------------------------------------ */
/* Manual moderation by the owner */
/* ------------------------------------------------------------------------------------------ */

/**
 * History of measures on accounts: suspend, reactivate, block, delete. APPEND-ONLY (a trigger in
 * migration 0015 enforces it, as with the audit trail). It is the legal backing (DSA art. 17, GDPR 22): what was decided,
 * when, by whom, with what category and what explanation was given to the person.
 *
 * `cuenta` is deliberately NOT a foreign key: when the account is DELETED, this row must survive (12 months) as
 * proof of diligence. That is why it also stores the email fingerprint, not the email.
 * The EXPLANATION is the text the person saw (it contains no posts or third-party data);
 * the INTERNAL NOTE is the owner's only and is never shown to the person.
 */
export const medidasCuenta = pgTable(
  "medidas_cuenta",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cuenta: text("cuenta").notNull(),
    huellaCorreo: text("huella_correo").notNull(),
    /** `suspend` | `reactivate` | `block` | `delete`. */
    tipo: text("tipo").notNull(),
    /** Template category (`security`, `illegal`, `fraud`, `third_data`, `minor`, `other`, `spam`, `misuse`). Null when reactivating. */
    categoria: text("categoria"),
    explicacion: text("explicacion"),
    notaInterna: text("nota_interna"),
    estadoAnterior: text("estado_anterior").notNull(),
    estadoNuevo: text("estado_nuevo"),
    /** Warnings in force AFTER the measure (0–3). */
    avisosN: integer("avisos_n").notNull().default(0),
    /** Who decided it: always the owner (user id). No foreign key, for the same reason as `cuenta`. */
    actor: text("actor").notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    /**
     * KEEP: the owner marks the measure as evidence that is NOT purged at 12 months
     * (possible crime, legal request…). Reason from a closed list; if it is `other`, the note is mandatory.
     */
    conservarMotivo: text("conservar_motivo"),
    conservarNota: text("conservar_nota"),
    conservarPor: text("conservar_por"),
    conservarEn: timestamp("conservar_en", { withTimezone: true }),
  },
  (t) => [
    check(
      "medidas_conservar_valido",
      sql`${t.conservarMotivo} is null
        or (${t.conservarMotivo} in ('possible_crime', 'legal_request', 'court_order', 'ongoing_investigation', 'other')
          and (${t.conservarMotivo} <> 'other' or char_length(coalesce(${t.conservarNota}, '')) between 5 and 500))`,
    ),
    check("medidas_tipo_valido", sql`${t.tipo} in ('suspend', 'reactivate', 'block', 'delete')`),
    check(
      "medidas_estado_valido",
      sql`${t.estadoAnterior} in ('active', 'suspended', 'blocked')
        and (${t.estadoNuevo} is null or ${t.estadoNuevo} in ('active', 'suspended', 'blocked'))`,
    ),
    index("medidas_cuenta_por_cuenta").on(t.cuenta, t.creadaEn),
  ],
);

/**
 * DELEGATED administrator permissions. Append-only: changing permissions or expiry = REVOKING the current
 * grant and creating another; the only thing that can be modified on a row is filling `revocada_*` once
 * (trigger in migration 0028). In force = not revoked and not expired, and it is evaluated on EVERY request.
 * The owner (`user.rol = 'owner'`) does not appear here: it is created only by the seeding script. No foreign key, so that
 * the trail survives the account's deletion (like `medidas_cuenta`).
 */
export const adminGrants = pgTable(
  "admin_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    /**
     * Permissions by AREA and LEVEL (least privilege; levels since migration 0039):
     * `users_view`/`users_manage`, `moderation_view`/`moderation_manage`, `invitations_send`/`invitations_manage`.
     * "Manage" includes the level below, and is stored that way (always expanded).
     */
    permisos: text("permisos").array().notNull(),
    concedidaPor: text("concedida_por").notNull(),
    concedidaEn: timestamp("concedida_en", { withTimezone: true }).notNull().defaultNow(),
    /** Null = does not expire. */
    caducaEn: timestamp("caduca_en", { withTimezone: true }),
    revocadaEn: timestamp("revocada_en", { withTimezone: true }),
    revocadaPor: text("revocada_por"),
    /** Reason or specific job (optional, ≤ 200). */
    nota: text("nota"),
  },
  (t) => [
    check(
      "admin_grants_permisos_validos",
      sql`cardinality(${t.permisos}) between 1 and 6 and ${t.permisos} <@ array['users_view', 'users_manage', 'moderation_view', 'moderation_manage', 'invitations_send', 'invitations_manage']::text[]`,
    ),
    check(
      "admin_grants_revocacion_coherente",
      sql`(${t.revocadaEn} is null) = (${t.revocadaPor} is null)`,
    ),
    index("admin_grants_por_persona").on(t.userId, t.concedidaEn),
  ],
);

/**
 * Statements by a person whose account is suspended or blocked (DSA art. 17: the right to give their side; GDPR 22:
 * human review). It is the only written channel they have left. It hangs from the measure that caused it (`medida`) and is deleted
 * with the account (it is personal data). At most 3 per measure (enforced by the
 * handler inside a transaction with the account locked) and between 20 and 2000 characters.
 */
export const declaracionesCuenta = pgTable(
  "declaraciones_cuenta",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cuenta: text("cuenta")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    medida: uuid("medida").notNull(),
    texto: text("texto").notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("declaraciones_cuenta_largo", sql`char_length(${t.texto}) between 20 and 2000`),
    index("declaraciones_cuenta_por_cuenta").on(t.cuenta, t.creadaEn),
  ],
);

/**
 * Fingerprints (hashes) of the emails of accounts expelled for breaking the rules: they prevent the immediate
 * re-registration of someone who was blocked and deleted. The email is NOT stored, only its fingerprint. One row per fingerprint.
 */
export const correosBloqueados = pgTable("correos_bloqueados", {
  huella: text("huella").primaryKey(),
  categoria: text("categoria").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Invitations and registration */
/* ------------------------------------------------------------------ */

/**
 * Invitation of the closed beta. Only the HASH of the link's token and only an HMAC of the code are stored: never the
 * values. The invitee's email is personal data of someone who is not yet a user: it is erased (`email` = null)
 * 30 days after being used, expiring or being revoked. `estado`: `pending` → `used` | `expired` | `revoked` |
 * `locked` (5 failed code attempts).
 */
export const invitaciones = pgTable(
  "invitaciones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email"),
    /** HMAC fingerprint of the email (aliases collapsed): lets duplicates and blocks be checked without storing the email. */
    huellaCorreo: text("huella_correo").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    codigoHmac: text("codigo_hmac").notNull(),
    /** `user` or `admin` (delegate). Permissions and their expiry move to `admin_grants` when 2FA is activated. */
    rol: text("rol").notNull().default("user"),
    permisosAdmin: text("permisos_admin")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    adminCaducaEn: timestamp("admin_caduca_en", { withTimezone: true }),
    creadaPor: text("creada_por").notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    caducaEn: timestamp("caduca_en", { withTimezone: true }).notNull(),
    estado: text("estado").notNull().default("pending"),
    /** Failed code attempts (at 5 the invitation locks). */
    intentos: integer("intentos").notNull().default(0),
    /** Times the link has been sent (the first counts; max. 3 RE-sends). */
    envios: integer("envios").notNull().default(1),
    ultimoEnvioEn: timestamp("ultimo_envio_en", { withTimezone: true }).notNull().defaultNow(),
    usadaPor: text("usada_por"),
    usadaEn: timestamp("usada_en", { withTimezone: true }),
    nota: text("nota"),
  },
  (t) => [
    check(
      "invitaciones_estado_valido",
      sql`${t.estado} in ('pending', 'used', 'expired', 'revoked', 'locked')`,
    ),
    check("invitaciones_rol_valido", sql`${t.rol} in ('user', 'admin')`),
    check("invitaciones_nota_larga", sql`${t.nota} is null or char_length(${t.nota}) <= 200`),
    index("invitaciones_por_estado").on(t.estado, t.caducaEn),
    index("invitaciones_por_huella").on(t.huellaCorreo),
  ],
);

/* ------------------------------------------------------------------ */
/* Sign-in with providers: Google, Microsoft and GitHub */
/* ------------------------------------------------------------------ */

/** Supported sign-in providers (the same as the login buttons). */
export const PROVEEDORES_ACCESO = ["google", "microsoft", "github"] as const;
export type ProveedorAcceso = (typeof PROVEEDORES_ACCESO)[number];

/**
 * Provider account LINKED to a JHesclusa account. It stores only the minimum: the person's stable identifier at
 * the provider (`idExterno`: `sub` in Google and Microsoft, numeric id in GitHub), the email the provider gave
 * (to show it to the person in "My account" and detect changes) and whether it came verified. NEVER
 * tokens (access or refresh), profile picture, or anything else. It is deleted with the account (cascade) and when unlinked.
 *
 * Constraints: the same provider account cannot be in two JHesclusa accounts (`proveedor` + `idExterno`
 * unique) and an account does not link the same provider twice (`userId` + `proveedor` unique).
 */
export const cuentasVinculadas = pgTable(
  "cuentas_vinculadas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    proveedor: text("proveedor").notNull(),
    idExterno: text("id_externo").notNull(),
    correoProveedor: text("correo_proveedor"),
    correoVerificado: boolean("correo_verificado").notNull().default(false),
    vinculadaEn: timestamp("vinculada_en", { withTimezone: true }).notNull().defaultNow(),
    ultimoUsoEn: timestamp("ultimo_uso_en", { withTimezone: true }),
  },
  (t) => [
    check(
      "cuentas_vinculadas_proveedor_valido",
      sql`${t.proveedor} in ('google', 'microsoft', 'github')`,
    ),
    check("cuentas_vinculadas_id_largo", sql`char_length(${t.idExterno}) between 1 and 255`),
    check(
      "cuentas_vinculadas_correo_largo",
      sql`${t.correoProveedor} is null or char_length(${t.correoProveedor}) <= 320`,
    ),
    uniqueIndex("cuentas_vinculadas_proveedor_id").on(t.proveedor, t.idExterno),
    uniqueIndex("cuentas_vinculadas_usuario_proveedor").on(t.userId, t.proveedor),
  ],
);

/**
 * Record of the declaration of being of age. NEVER identity documents. Nothing is stored
 * for someone who declares being a minor (neither this row nor the account).
 */
export const declaracionesEdad = pgTable("declaraciones_edad", {
  id: uuid("id").primaryKey().defaultRandom(),
  cuenta: text("cuenta").notNull(),
  fechaNacimiento: text("fecha_nacimiento").notNull(),
  declaradaEn: timestamp("declarada_en", { withTimezone: true }).notNull().defaultNow(),
  versionTerminos: text("version_terminos").notNull(),
  versionPrivacidad: text("version_privacidad").notNull(),
});

/* ------------------------------------------------------------------------------------------ */
/* Penalty evasion by IP */
/* ------------------------------------------------------------------------------------------ */

/**
 * Fingerprints (HMAC, NEVER the plain IP) of the IPs of an account's latest sign-ins when it is penalised (suspended,
 * blocked or deleted): the exact one and that of its network (/24 in IPv4, /64 in IPv6). They hang from the measure that originated them and
 * are purged with it (12-month retention). No foreign key, like `medidas_cuenta`: they survive deletion.
 */
export const huellasPenalizacion = pgTable(
  "huellas_penalizacion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    medida: uuid("medida").notNull(),
    huellaIp: text("huella_ip").notNull(),
    huellaRed: text("huella_red").notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("huellas_penalizacion_ip").on(t.huellaIp),
    index("huellas_penalizacion_red").on(t.huellaRed),
    uniqueIndex("huellas_penalizacion_unica").on(t.medida, t.huellaIp),
  ],
);

/**
 * SIGNAL for the owner to review: an account (`cuenta`) registered or signed in from an IP or network matching that of
 * a penalised account (`medida`). It NEVER blocks anything by itself. `nivel`: `exact` (same IP) or `network`
 * (only the same network); `motivo`: at which moment it was detected (`register` or `login`).
 */
export const senalesEvasion = pgTable(
  "senales_evasion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cuenta: text("cuenta")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    medida: uuid("medida").notNull(),
    nivel: text("nivel").notNull(),
    motivo: text("motivo").notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    revisadaPor: text("revisada_por"),
    revisadaEn: timestamp("revisada_en", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("senales_evasion_unica").on(t.cuenta, t.medida),
    check("senales_nivel_valido", sql`${t.nivel} in ('exact', 'network')`),
    check("senales_motivo_valido", sql`${t.motivo} in ('register', 'login')`),
  ],
);

/* ------------------------------------------------------------------ */
/* Public forms */
/* ------------------------------------------------------------------ */

/**
 * Messages from the contact form (public, with or without an account). No foreign key: the writer may not have an
 * account. The IP is NOT stored. Kept for 12 months (provisional, pending legal advice).
 */
export const mensajesContacto = pgTable(
  "contact_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `SOP-XXXXXX`: the receipt the person gets so they can quote it. */
    referencia: text("referencia").notNull().unique(),
    tipo: text("tipo").notNull(),
    asunto: text("asunto").notNull(),
    mensaje: text("mensaje").notNull(),
    correo: text("correo").notNull(),
    estado: text("estado").notNull().default("received"),
    recibidaEn: timestamp("recibida_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("contacto_tipo_valido", sql`${t.tipo} in ('doubt', 'problem', 'suggestion')`),
    check("contacto_estado_valido", sql`${t.estado} in ('received', 'answered', 'archived')`),
    index("contact_messages_por_fecha").on(t.recibidaEn),
  ],
);

/**
 * Reports of illegal content (DSA art. 16): the reporter may not have an account. Name and email are mandatory
 * except for child sexual abuse (art. 16.2.c). The IP is NOT stored. `estado` goes received → under review →
 * resolved or rejected; open ones and those about child sexual abuse are not purged on their own (12 months for the rest).
 */
export const denuncias = pgTable(
  "abuse_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `DEN-XXXXXX`. */
    referencia: text("referencia").notNull().unique(),
    contenido: text("contenido").notNull(),
    ubicacion: text("ubicacion").notNull(),
    motivo: text("motivo").notNull(),
    nombre: text("nombre"),
    correo: text("correo"),
    buenaFe: boolean("buena_fe").notNull(),
    abusoInfantil: boolean("abuso_infantil").notNull().default(false),
    estado: text("estado").notNull().default("received"),
    recibidaEn: timestamp("recibida_en", { withTimezone: true }).notNull().defaultNow(),
    decididaEn: timestamp("decidida_en", { withTimezone: true }),
    /** Reasoned decision communicated to the reporter (DSA art. 16.5); mandatory when resolving or rejecting. */
    decision: text("decision"),
  },
  (t) => [
    check(
      "denuncias_decision_motivada",
      sql`${t.estado} in ('received', 'under_review') or char_length(coalesce(${t.decision}, '')) between 10 and 1000`,
    ),
    check(
      "denuncias_estado_valido",
      sql`${t.estado} in ('received', 'under_review', 'resolved', 'rejected')`,
    ),
    check("denuncias_buena_fe", sql`${t.buenaFe} = true`),
    check(
      "denuncias_identidad",
      sql`${t.abusoInfantil} or (${t.nombre} is not null and ${t.correo} is not null)`,
    ),
    index("abuse_reports_por_fecha").on(t.recibidaEn),
  ],
);

/* ------------------------------------------------------------------ */
/* Email change */
/* ------------------------------------------------------------------ */

/**
 * Change of an account's email address, in two steps:
 *   1. `pending`: the person asked for it (with their password); a link is sent to the NEW email (valid 24 h).
 *   2. `confirmed`: they opened that link; the change is already in force and the OLD email is warned with a link to REVERT it
 *      for 7 days (`revertirHasta`). After that period (or on reverting) the row stops being used and is deleted.
 * Only the SHA-256 hash of the links is stored. Addresses are personal data: the row lives as little as possible.
 */
export const cambiosCorreo = pgTable(
  "cambios_correo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    correoAntiguo: text("correo_antiguo").notNull(),
    correoNuevo: text("correo_nuevo").notNull(),
    tokenConfirmarHash: text("token_confirmar_hash").notNull().unique(),
    tokenRevertirHash: text("token_revertir_hash").unique(),
    estado: text("estado").notNull().default("pending"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    /** Until when the confirmation link is valid (24 h). */
    caducaEn: timestamp("caduca_en", { withTimezone: true }).notNull(),
    confirmadoEn: timestamp("confirmado_en", { withTimezone: true }),
    /** Until when it can be reverted (7 days from confirmation). */
    revertirHasta: timestamp("revertir_hasta", { withTimezone: true }),
  },
  (t) => [
    check("cambios_correo_estado_valido", sql`${t.estado} in ('pending', 'confirmed')`),
    index("cambios_correo_usuario").on(t.userId),
  ],
);

/**
 * Devices the person has signed in from ("new device" notice). Each browser carries a long random
 * cookie; only its FINGERPRINT (keyed HMAC) and a short browser summary are stored here
 * ("Firefox on Linux"). NEVER the IP nor the full User-Agent. Max. 20 per person (the oldest are deleted).
 */
export const dispositivos = pgTable(
  "dispositivos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    huella: text("huella").notNull(),
    resumen: text("resumen").notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    vistoEn: timestamp("visto_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("dispositivos_persona_huella").on(t.userId, t.huella)],
);
