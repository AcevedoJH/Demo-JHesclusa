/**
 * Tablas de la base de datos del panel (PostgreSQL, Drizzle). Doc 04 §B.
 * Hito 1: solo lo imprescindible; se amplía con cada hito (cada cambio = una migración nueva).
 *
 * Regla del doc 04 §C: todas las tablas con datos de usuario llevan `propietario` (owner_id), y la
 * auditoría es de SOLO AÑADIR (una migración la protege con un disparador: no se puede editar ni borrar).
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
 * La clave de datos del cifrado de sobre, YA ENVUELTA con la clave maestra (ver `secretos/boveda.ts`).
 * Hay una sola fila (`id = 'principal'`).
 */
export const clavesDatos = pgTable("claves_datos", {
  id: text("id").primaryKey(),
  claveEnvuelta: text("clave_envuelta").notNull(),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Auditoría de acciones humanas (quién, qué, cuándo, desde dónde). Doc 04 §B y doc 06.
 * NO guarda contenido (captions, medios): solo metadatos y referencias.
 */
export const auditoria = pgTable("auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  cuando: timestamp("cuando", { withTimezone: true }).notNull().defaultNow(),
  /** A quién pertenece el dato afectado (id de usuario), si procede. */
  propietario: text("propietario"),
  /** Quién hizo la acción (id de usuario o `sistema`). */
  actor: text("actor").notNull(),
  /** Qué se hizo, en forma de código estable: `publicacion.aprobar`, `token.revocar`… */
  accion: text("accion").notNull(),
  /** Servidor MCP afectado (id), si procede. */
  servidor: text("servidor"),
  /** Referencia del elemento afectado (p. ej. id de la publicación en el MCP). */
  referencia: text("referencia"),
  /** Detalles NO sensibles (campo editado, versión…). Nunca secretos ni contenido. */
  detalles: jsonb("detalles").$type<Record<string, unknown>>(),
  ip: text("ip"),
});

/* ------------------------------------------------------------------------------------------ */
/* Cuentas y sesiones — tablas que usa Better Auth (ADR-006)                                  */
/* ------------------------------------------------------------------------------------------ */
/* OJO: los NOMBRES DE LAS PROPIEDADES (name, email, emailVerified…) los exige la librería y no se  */
/* pueden cambiar; los nombres de las columnas SQL (entre comillas) sí son nuestros.               */

/** Una persona con cuenta. En el hito 1 solo existe el titular (creado por script). */
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    /** Nombre de usuario: el que se ve en el panel. NO es el nombre real (ver `nombreCompleto`). */
    name: text("name").notNull(),
    /**
     * Nombre completo real, SOLO para moderación y requerimientos legales (doc 10/18/19): no se muestra a nadie salvo
     * al titular al gestionar la cuenta. Lo declara la persona como verdadero al registrarse (`nombreDeclaradoEn`).
     * `null` en las cuentas anteriores a esta columna: se les pide completarlo en su perfil.
     */
    nombreCompleto: text("nombre_completo"),
    nombreDeclaradoEn: timestamp("nombre_declarado_en", { withTimezone: true }),
    /** Avatar prediseñado elegido (id de `lib/avatares.ts`); `null` = iniciales. No se suben fotos. */
    avatar: text("avatar"),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    /** ¿Tiene activada la verificación en dos pasos? (lo gestiona el plugin de 2FA). */
    twoFactorEnabled: boolean("two_factor_enabled").default(false),
    /** Rol: `owner` (titular, único), `admin` (delegado, se concede en `admin_grants`) o `user`. Doc 20 §3.10. */
    rol: text("rol").notNull().default("user"),
    /**
     * Cuenta suspendida por moderación (BE-16 la fijará). Con una fecha, el gateway deja de servir a sus tokens
     * (BE-6, 6.8: una cuenta suspendida no llama a servidores de terceros). `null` = en vigor.
     */
    suspendidoEn: timestamp("suspendido_en", { withTimezone: true }),
    /**
     * Estado de la cuenta (doc 11 §5.4 y §12; BE-16): `active` → `suspended` (indefinida, hasta que el titular la
     * levante) → `active` o `blocked`. Es la fuente de verdad; `suspendido_en` es la FECHA desde la que no está
     * activa y el gateway ya la respeta. Una restricción de la base de datos obliga a que vayan siempre a la par.
     */
    estado: text("estado").notNull().default("active"),
    /** Avisos vigentes (0–3, doc 11 §5.4). Cada aviso caduca a los 12 meses del último: ver `ultimoAvisoEn`. */
    avisosN: integer("avisos_n").notNull().default(0),
    ultimoAvisoEn: timestamp("ultimo_aviso_en", { withTimezone: true }),
    /**
     * Baja pedida por la propia persona (BE-14 b1, doc 20 §3.8): fecha en que se purgará la cuenta si no la cancela
     * (14 días de gracia). `null` = sin baja pedida. Una suspensión o un bloqueo la cancelan.
     */
    bajaProgramadaEn: timestamp("baja_programada_en", { withTimezone: true }),
    /**
     * Última actividad de la persona (inactividad de 12 meses, doc 20 §3.8b): se actualiza al iniciar sesión y una
     * vez al día se pone al día con su sesión o su token de gateway más recientes. NO es la «última conexión» que
     * ve el titular (esa sale de la sesión más reciente): esta sobrevive aunque se cierren las sesiones.
     */
    ultimoAccesoEn: timestamp("ultimo_acceso_en", { withTimezone: true }),
    /**
     * Cuándo se le ENTREGÓ el aviso de inactividad (a los 11 meses). Solo se rellena si el correo se entregó de
     * verdad: sin aviso entregado nunca se programa una baja por inactividad. Se borra si la persona vuelve.
     */
    avisoInactividadEn: timestamp("aviso_inactividad_en", { withTimezone: true }),
    /**
     * Correo de recuperación OPCIONAL (decisión del titular, 2026-12-11; doc 20 §3.3). Sirve para recuperar la
     * contraseña: el enlace va al correo que la persona escribe y una COPIA al otro de los dos. Hasta que se confirma
     * con un enlace (`correoRecuperacionVerificado`) NO se usa. Puede coincidir con el de acceso (responsabilidad de
     * la persona, sin aviso).
     */
    correoRecuperacion: text("correo_recuperacion"),
    correoRecuperacionVerificado: boolean("correo_recuperacion_verificado")
      .notNull()
      .default(false),
  },
  (t) => [
    check("user_estado_valido", sql`${t.estado} in ('active', 'suspended', 'blocked')`),
    check("user_avisos_rango", sql`${t.avisosN} between 0 and 3`),
    // Coherencia: «activa» ⇔ sin fecha de suspensión. Así el gateway (que mira la fecha) y la moderación (que
    // mira el estado) nunca pueden discrepar, ni siquiera por un error de código.
    check("user_estado_coherente", sql`(${t.estado} = 'active') = (${t.suspendidoEn} is null)`),
    // El titular es ÚNICO (doc 20 §3.10): la propia base de datos impide que haya dos.
    uniqueIndex("un_solo_titular")
      .on(t.rol)
      .where(sql`${t.rol} = 'owner'`),
  ],
);

/** Sesiones abiertas (una por dispositivo). La cookie lleva el `token`. */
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
   * Última vez que la PERSONA estuvo activa (no las peticiones automáticas): lo avisa el navegador con
   * `POST /me/activity`. Solo cuenta si ha elegido cerrar la sesión por inactividad. `null` = aún sin anotar.
   */
  ultimaActividad: timestamp("ultima_actividad", { withTimezone: true }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

/** Formas de entrar de una persona: contraseña (hash argon2id) y, más adelante, proveedores (Google…). */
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
  /** Hash de la contraseña (argon2id). Nunca la contraseña en claro. */
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .$onUpdate(() => new Date()),
});

/** Códigos de un solo uso de la propia librería (verificaciones temporales). */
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

/** Segundo factor (TOTP) y códigos de recuperación. `secret` y `backupCodes` van CIFRADOS por la librería. */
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
/* Ajustes de la persona (doc 30: GET/PUT /me/settings)                                       */
/* ------------------------------------------------------------------------------------------ */

/** Preferencias de cada persona: plazo de la papelera y qué acciones piden segunda confirmación. */
export const ajustesUsuario = pgTable("ajustes_usuario", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Días en la papelera antes del borrado automático (7, 14, 30, 60 o 90). */
  diasPapelera: integer("dias_papelera").notNull().default(30),
  /** `true` = pedir confirmación. Claves: revocarToken, revocarInvitacion, enviarAPapelera. */
  confirmaciones: jsonb("confirmaciones")
    .$type<Record<string, boolean>>()
    .notNull()
    .default({ revocarToken: true, revocarInvitacion: true, enviarAPapelera: true }),
  /** Idioma de los correos que recibe la persona: «es», «en» o nada (sin elegir). */
  idiomaNotificaciones: text("idioma_notificaciones"),
  /** Preferencias nuevas por temas (avisos, hora…); las valida `servidor/ajustes/preferencias.ts`. */
  preferencias: jsonb("preferencias").$type<Record<string, unknown>>().notNull().default({}),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/* ------------------------------------------------------------------------------------------ */
/* Servicios MCP de la plataforma (doc 36, F6 · 6.2b)                                         */
/* ------------------------------------------------------------------------------------------ */

/**
 * Un SERVICIO MCP compartido que opera el titular (hoy, el MCP multiuso). No es de nadie en concreto: NO lleva
 * `propietario`. Guarda UNA sola credencial de servicio para todos los servidores que vivan en él (decisión del
 * titular, «B con D»): el secreto maestro cifrado, del que el panel DERIVA un token distinto por servidor en cada
 * petición (`mcp/tokenDerivado.ts`). Rotar el token de administración es cambiar UN valor, aquí.
 */
export const serviciosMcp = pgTable(
  "servicios_mcp",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Identificador corto y estable del servicio, p. ej. `multiuso`. */
    slug: text("slug").notNull(),
    /** Dirección INTERNA de la puerta de administración, p. ej. `http://multipurpose-mcp:3001`. Nunca sale al navegador. */
    urlAdmin: text("url_admin").notNull(),
    /** Dirección INTERNA de la puerta MCP (la de los agentes), p. ej. `http://multipurpose-mcp:3000`: la usa el gateway. */
    urlMcp: text("url_mcp").notNull(),
    /** `ADMIN_TOKEN` del servicio (el secreto maestro), CIFRADO con la bóveda (el contexto lo ata a esta fila). */
    secretoMaestroCifrado: text("secreto_maestro_cifrado").notNull(),
    /** Fecha (AAAA-MM-DD) en que se estableció el secreto actual: para avisar a los 30 días. `null` = sin anotar. */
    rotadoEn: text("rotado_en"),
    /** Sube con cada cambio (concurrencia optimista). */
    version: integer("version").notNull().default(1),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("servicios_mcp_slug").on(t.slug)],
);

/* ------------------------------------------------------------------------------------------ */
/* Servidores MCP (doc 04 §B)                                                                 */
/* ------------------------------------------------------------------------------------------ */

/**
 * Un servidor MCP de la persona. Hito 1: solo servidores de la plataforma con cola de aprobación
 * (`approval-queue`, contrato del doc 05). Los externos y la declaración de confianza llegan en el hito 2.
 * Siempre se consulta por `propietario`: nadie ve ni toca los servidores de otra persona.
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
    /** `platform` (lo opera el titular) o `external` (de un tercero; hito 2). */
    origen: text("origen").notNull().default("platform"),
    /** `approval-queue` (tiene cola de aprobación) o `generic`. */
    tipo: text("tipo").notNull().default("approval-queue"),
    transporte: text("transporte").notNull().default("sse"),
    /**
     * Dirección INTERNA de la API de administración, p. ej. `http://mcp-instagram:3001`. Nunca sale al navegador.
     * `null` en los servidores EXTERNOS (BE-6): no tienen API de administración.
     */
    urlAdmin: text("url_admin"),
    /** `ADMIN_TOKEN` del servidor, CIFRADO con la bóveda (el contexto ata el valor a esta fila). `null` en los externos. */
    tokenAdminCifrado: text("token_admin_cifrado"),
    /**
     * Dirección INTERNA del propio servidor MCP (la que usan los agentes), p. ej. `http://mcp-instagram:3000`.
     * La usa el GATEWAY para reenviar las llamadas de Claude Code. Vacía en servidores anteriores al gateway.
     */
    urlMcp: text("url_mcp"),
    /** `MCP_AUTH_TOKEN` del servidor (el que acepta su endpoint MCP), CIFRADO. Va siempre junto a `urlMcp`. */
    tokenMcpCifrado: text("token_mcp_cifrado"),
    /**
     * Permisos por herramienta del GATEWAY: `null` = todas las herramientas del servidor; una lista = SOLO esas
     * (las demás ni se ven ni se pueden llamar; una herramienta nueva del servidor queda bloqueada hasta que
     * se añada); lista vacía = ninguna.
     */
    herramientasPermitidas: text("herramientas_permitidas").array(),
    versionContrato: text("version_contrato").notNull().default("1"),
    /** Fecha (AAAA-MM-DD) en que se emitió el token de Instagram (dura ~60 días): para avisar antes de que caduque. */
    tokenExternoEmitidoEn: text("token_externo_emitido_en"),
    /** Cuántos días vale el token de Instagram desde que se emitió (Meta da ~60, pero la persona puede cambiarlo). */
    tokenExternoVigenciaDias: integer("token_externo_vigencia_dias").notNull().default(60),
    /** Con cuántos días de antelación avisa de que caduca (3, 7, 14 o 30); `null` = sin aviso. */
    tokenExternoAvisoDias: integer("token_externo_aviso_dias"),
    /** Categoría (ADR-029): `social`, `correo`, `calendario`, `notas`, `mensajeria` u `otros`. */
    categoria: text("categoria").notNull().default("social"),
    /** ADR-031: `false` = DESCONECTADO por la persona (temporal): el gateway lo rechaza y no se comprueba. No es lo mismo que «sin conexión». */
    conectado: boolean("conectado").notNull().default(true),
    desconectadoEn: timestamp("desconectado_en", { withTimezone: true }),
    /** Resultado de la última comprobación de salud (`online` / `offline`) y cuándo se hizo; `null` si nunca se ha comprobado. */
    ultimoEstado: text("ultimo_estado"),
    ultimaComprobacion: timestamp("ultima_comprobacion", { withTimezone: true }),
    /** Desde cuándo está «sin conexión» de forma continua (`null` si está en línea). Lo pone la comprobación de salud. */
    caidoDesde: timestamp("caido_desde", { withTimezone: true }),
    /** Cuándo se ENTREGÓ el correo de «tu servidor está caído» de esta caída (`null` = aún no se avisó). Evita repetirlo. */
    avisoCaidaEn: timestamp("aviso_caida_en", { withTimezone: true }),
    /** Cuándo se ENTREGÓ al titular el aviso de esta caída (solo servidores de la plataforma, a los 30 min). Aparte del de la persona. */
    avisoCaidaTitularEn: timestamp("aviso_caida_titular_en", { withTimezone: true }),
    /** Herramientas que anunciaba en la última comprobación (`null` si no se conoce). */
    herramientasN: integer("herramientas_n"),
    /** Versión que dijo tener el servidor en su manifiesto (informativa). */
    versionServidor: text("version_servidor"),
    /** Sube con cada edición: concurrencia optimista (`If-Match`). */
    version: integer("version").notNull().default(1),
    /** Solo externos (BE-6): host y dirección canónica a los que se confió (y a los que viaja el token). */
    host: text("host"),
    urlCanonica: text("url_canonica"),
    /** Solo externos: huella SHA-256 de la lista de herramientas que se aceptó (nombre, descripción y esquema). */
    huellaHerramientas: text("huella_herramientas"),
    /**
     * Solo externos: lo que se aceptó al firmar, herramienta a herramienta (`n` nombre, `h` huella de su descripción y
     * esquema). Sirve para enseñar QUÉ cambió cuando el servidor pide reconfirmar (añadidas, quitadas, modificadas).
     */
    herramientasAceptadas: jsonb("herramientas_aceptadas").$type<Array<{ n: string; h: string }>>(),
    /** Solo externos: cambió la huella o la URL desde la última declaración → el gateway lo rechaza hasta reconfirmar. */
    requiereReconfirmacion: boolean("requiere_reconfirmacion").notNull().default(false),
    /** Solo externos: el titular lo desactivó para todos (BE-6, 6.8). Distinto de `conectado`, que decide la persona. */
    desactivadoPorTitular: boolean("desactivado_por_titular").notNull().default(false),
    /**
     * Solo servidores MULTIUSO (`tipo = 'multipurpose'`, F6 · 6.2c): el servicio donde viven (`servicios_mcp`, que
     * guarda la credencial de servicio) y el id de su PERFIL dentro del MCP. Un servidor del panel = un perfil del MCP.
     * `restrict`: no se puede borrar un servicio con servidores vivos.
     */
    servicioId: uuid("servicio_id").references(() => serviciosMcp.id, { onDelete: "restrict" }),
    perfilMcp: text("perfil_mcp"),
    /**
     * Solo multiuso (moderación): el MCP CONFIRMÓ que este perfil está pausado (cuenta suspendida o bloqueada) y desde
     * cuándo. `null` = no pausado. El estado DESEADO sale del estado de la persona; esta columna es lo que el MCP
     * confirmó, y el reconciliador (`moderacion/pausa.ts`) las iguala.
     */
    pausadoEn: timestamp("pausado_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("servidores_mcp_propietario_slug").on(t.propietario, t.slug),
    // El NOMBRE de un servidor multiuso es único por persona SIN distinguir mayúsculas (así «Tienda» y «tienda» no se
    // confunden en el desplegable). Solo para los multiuso: no toca a los servidores que ya existían.
    uniqueIndex("servidores_mcp_multiuso_nombre")
      .on(t.propietario, sql`lower(${t.nombre})`)
      .where(sql`${t.tipo} = 'multipurpose'`),
    // Un perfil del MCP pertenece a un solo servidor del panel.
    uniqueIndex("servidores_mcp_perfil_mcp")
      .on(t.servicioId, t.perfilMcp)
      .where(sql`${t.perfilMcp} is not null`),
  ],
);

/**
 * Declaraciones de confianza (doc 12 §4, BE-6). Tabla de SOLO AÑADIR: un disparador de la base impide
 * borrar y modificar; lo único que puede cambiar es `revocada_en` (una sola vez). NO tiene claves foráneas a
 * propósito: el registro debe sobrevivir al servidor y a la cuenta. Cada fila lleva un sello HMAC que
 * encadena con la anterior de la MISMA persona (`secuencia`, `sello_previo`): quitar o alterar una se nota.
 */
export const declaracionesConfianza = pgTable(
  "declaraciones_confianza",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuario: text("usuario").notNull(),
    /** Posición en la cadena de esa persona (1, 2, 3…). */
    secuencia: integer("secuencia").notNull(),
    servidorId: text("servidor_id").notNull(),
    servidorNombre: text("servidor_nombre").notNull(),
    urlCanonica: text("url_canonica").notNull(),
    host: text("host").notNull(),
    textoVersion: text("texto_version").notNull(),
    textoSha256: text("texto_sha256").notNull(),
    terminosVersion: text("terminos_version").notNull(),
    /** `password` o `passkey` (cómo se reautenticó). */
    confirmadoCon: text("confirmado_con").notNull(),
    sesionId: text("sesion_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    aceptadaEn: timestamp("aceptada_en", { withTimezone: true }).notNull().defaultNow(),
    huellaHerramientas: text("huella_herramientas"),
    /** `alta` o `reconfirmacion`. */
    motivo: text("motivo").notNull().default("alta"),
    /** Cuándo se quitó el servidor. Único campo modificable, y solo de `null` a una fecha. */
    revocadaEn: timestamp("revocada_en", { withTimezone: true }),
    /** `record_hmac` de la fila anterior de esta persona (`""` en la primera). */
    selloPrevio: text("sello_previo").notNull(),
    recordHmac: text("record_hmac").notNull(),
  },
  (t) => [uniqueIndex("declaraciones_usuario_secuencia").on(t.usuario, t.secuencia)],
);

/** Hosts que el titular bloquea para todos (BE-6, 6.8): ni se pueden dar de alta ni se les llama. */
export const hostsBloqueados = pgTable("hosts_bloqueados", {
  host: text("host").primaryKey(),
  motivo: text("motivo").notNull().default(""),
  bloqueadoPor: text("bloqueado_por").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Tokens de gateway (doc 04, ADR-011): la credencial de Claude Code para llegar a los servidores a través del
 * panel. Se guarda SOLO la huella (SHA-256); el valor completo se enseña una vez al crearlo.
 */
export const tokensGateway = pgTable(
  "tokens_gateway",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propietario: text("propietario")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    /** SHA-256 (hexadecimal) del token. Única: así se busca el token que llega en una petición. */
    huella: text("huella").notNull(),
    /** `true` = da acceso a TODOS los servidores de la persona (también a los que cree después). */
    todos: boolean("todos").notNull().default(false),
    /** Si `todos` es falso: los servidores concretos (ids) a los que da acceso. */
    servidores: uuid("servidores")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** `Idempotency-Key` de la petición que lo creó (si vino): un reintento no crea un segundo token. */
    claveIdempotencia: text("clave_idempotencia"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    ultimoUso: timestamp("ultimo_uso", { withTimezone: true }),
    revocadoEn: timestamp("revocado_en", { withTimezone: true }),
    /** Cuándo caduca (el gateway lo rechaza desde ese momento); `null` = no caduca. */
    expiraEn: timestamp("expira_en", { withTimezone: true }),
    /** Con cuántos días de antelación avisa de que caduca (3, 7, 14 o 30); `null` = sin aviso. */
    avisoDias: integer("aviso_dias"),
  },
  (t) => [
    uniqueIndex("tokens_gateway_huella").on(t.huella),
    uniqueIndex("tokens_gateway_idempotencia").on(t.propietario, t.claveIdempotencia),
  ],
);

/**
 * Actividad del GATEWAY: qué hizo el agente (Claude Code) y con qué resultado. SOLO metadatos: qué petición, qué
 * herramienta, cuándo, cuánto tardó y cómo acabó; NUNCA los argumentos ni lo que devolvió la herramienta (pueden
 * llevar datos personales). Se conserva 90 días (doc 10 §4). `servidor` y `token` no son claves foráneas a
 * propósito: si se borra el servidor o se revoca el token, el historial se queda.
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
    /** `tools/list`, `tools/call` o `limitado` (se rechazó por exceso de peticiones). */
    accion: text("accion").notNull(),
    /** Nombre de la herramienta (solo en `tools/call`). */
    herramienta: text("herramienta"),
    /** `ok`, `error` (falló el servidor o la herramienta), `denegado` (no permitida) o `limitado`. */
    resultado: text("resultado").notNull(),
    duracionMs: integer("duracion_ms"),
    /** Código estable del error, si lo hubo (p. ej. `tool_error`, `-32603`). Nunca texto libre. */
    codigo: text("codigo"),
  },
  (t) => [index("actividad_gateway_servidor_cuando").on(t.propietario, t.servidor, t.cuando, t.id)],
);

/**
 * BUZÓN DE AVISOS (BE-9 v2, ADR-032). Una fila por CONDICIÓN y persona (p. ej. «2FA sin activar»), no por cada vez
 * que se detecta: así no se duplica. La condición se resuelve SOLA al dejar de cumplirse (`resuelto_en`); si vuelve
 * a darse más tarde nace una fila nueva (la anterior queda como historial). El índice único parcial lo garantiza
 * en la propia base de datos: no puede haber dos filas ACTIVAS con la misma `clave` para la misma persona.
 *
 * `datos` lleva solo lo imprescindible para redactar el texto (días que quedan, nombre del servidor…): NUNCA
 * secretos, tokens ni contenido de publicaciones.
 */
export const avisos = pgTable(
  "avisos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propietario: text("propietario")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Identificador de la condición: `dos_factores`, `token_caducidad`, `token_sin_fecha`, `servidor_offline:<id>`. */
    clave: text("clave").notNull(),
    /** Tipo estable para que la interfaz elija el texto: `two_factor_missing`, `instagram_token_expiring`… */
    tipo: text("tipo").notNull(),
    /** `info` | `warn` | `critical` (solo `critical` podrá ser franja). */
    severidad: text("severidad").notNull(),
    datos: jsonb("datos").$type<Record<string, string | number>>().notNull().default({}),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    /** Cuándo abrió la persona el buzón con este aviso dentro (el numerito y el destello paran). */
    vistoEn: timestamp("visto_en", { withTimezone: true }),
    /** «Ya lo sé»: no vuelve a mostrarse mientras la condición siga activa. */
    descartadoEn: timestamp("descartado_en", { withTimezone: true }),
    /** La condición dejó de cumplirse. */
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
/* Moderación manual del titular (doc 11 §12, BE-16)                                          */
/* ------------------------------------------------------------------------------------------ */

/**
 * Historial de medidas sobre cuentas: suspender, reactivar, bloquear, borrar. De SOLO AÑADIR (un disparador de
 * la migración 0015 lo impone, como en la auditoría). Es el respaldo legal (DSA art. 17, RGPD 22): qué se decidió,
 * cuándo, por quién, con qué categoría y qué explicación se dio a la persona.
 *
 * `cuenta` NO es una clave foránea a propósito: al BORRAR la cuenta, esta fila debe sobrevivir (12 meses) como
 * prueba de la diligencia. Por eso guarda también la huella del correo, no el correo.
 * La EXPLICACIÓN es el texto que vio la persona (no contiene publicaciones ni datos de terceros);
 * la NOTA INTERNA es solo del titular y nunca se muestra a la persona.
 */
export const medidasCuenta = pgTable(
  "medidas_cuenta",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cuenta: text("cuenta").notNull(),
    huellaCorreo: text("huella_correo").notNull(),
    /** `suspend` | `reactivate` | `block` | `delete`. */
    tipo: text("tipo").notNull(),
    /** Categoría de la plantilla (`security`, `illegal`, `fraud`, `third_data`, `minor`, `other`, `spam`, `misuse`). Nula al reactivar. */
    categoria: text("categoria"),
    explicacion: text("explicacion"),
    notaInterna: text("nota_interna"),
    estadoAnterior: text("estado_anterior").notNull(),
    estadoNuevo: text("estado_nuevo"),
    /** Avisos vigentes DESPUÉS de la medida (0–3). */
    avisosN: integer("avisos_n").notNull().default(0),
    /** Quién la decidió: siempre el titular (id de usuario). Sin clave foránea, por lo mismo que `cuenta`. */
    actor: text("actor").notNull(),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
    /**
     * CONSERVAR (BE-14, doc 11 §12.4): el titular marca la medida como evidencia que NO se purga a los 12 meses
     * (posible delito, requerimiento…). Motivo de una lista cerrada; si es `other`, la nota es obligatoria.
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
 * Permisos de administrador DELEGADO (BE-13, doc 20 §3.10). De solo añadir: cambiar permisos o caducidad = REVOCAR
 * la concesión vigente y crear otra; lo único que se puede modificar de una fila es rellenar `revocada_*` una vez
 * (disparador de la migración 0028). Vigente = no revocada y no caducada, y se evalúa en CADA petición.
 * El titular (`user.rol = 'owner'`) no aparece aquí: lo crea solo el script de siembra. Sin clave foránea, para que
 * el rastro sobreviva a la baja de la cuenta (como `medidas_cuenta`).
 */
export const adminGrants = pgTable(
  "admin_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    /**
     * Permisos por ÁREA y NIVEL (mínimo privilegio, decisión A1; niveles desde el 18/12/2026, migración 0039):
     * `users_view`/`users_manage`, `moderation_view`/`moderation_manage`, `invitations_send`/`invitations_manage`.
     * «Gestionar» incluye el nivel de abajo, y así se guarda (siempre expandido).
     */
    permisos: text("permisos").array().notNull(),
    concedidaPor: text("concedida_por").notNull(),
    concedidaEn: timestamp("concedida_en", { withTimezone: true }).notNull().defaultNow(),
    /** Nula = sin caducidad. */
    caducaEn: timestamp("caduca_en", { withTimezone: true }),
    revocadaEn: timestamp("revocada_en", { withTimezone: true }),
    revocadaPor: text("revocada_por"),
    /** Motivo o trabajo concreto (opcional, ≤ 200). */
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
 * Declaraciones de una persona con la cuenta suspendida o bloqueada (DSA art. 17: poder dar su versión; RGPD 22:
 * revisión humana). Es el único canal escrito que le queda. Cuelga de la medida que la motivó (`medida`) y se borra
 * con la cuenta (son datos personales: el borrado definitivo es BE-14). Como mucho 3 por medida (lo impone el
 * manejador dentro de una transacción con la cuenta bloqueada) y entre 20 y 2000 caracteres.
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
 * Huellas (hash) de los correos de cuentas expulsadas por incumplimiento (doc 11 §7): evitan el re-registro
 * inmediato de quien fue bloqueado y borrado. NO se guarda el correo, solo su huella. Una sola fila por huella.
 */
export const correosBloqueados = pgTable("correos_bloqueados", {
  huella: text("huella").primaryKey(),
  categoria: text("categoria").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Invitaciones y registro (BE-12, doc 23)                              */
/* ------------------------------------------------------------------ */

/**
 * Invitación de la beta cerrada. Del enlace solo se guarda el HASH del token y del código solo un HMAC: nunca los
 * valores. El correo del invitado es un dato personal de alguien que aún no es usuario: se borra (`email` = null) a
 * los 30 días de usarse, caducar o revocarse (doc 23 §2.4). `estado`: `pending` → `used` | `expired` | `revoked` |
 * `locked` (5 intentos de código fallidos).
 */
export const invitaciones = pgTable(
  "invitaciones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email"),
    /** Huella HMAC del correo (con alias colapsados): permite comprobar duplicados y bloqueos sin guardar el correo. */
    huellaCorreo: text("huella_correo").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    codigoHmac: text("codigo_hmac").notNull(),
    /** `user` o `admin` (delegado). Los permisos y su caducidad pasan a `admin_grants` al activar el 2FA. */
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
    /** Intentos de código fallidos (a 5 la invitación se bloquea). */
    intentos: integer("intentos").notNull().default(0),
    /** Veces que se ha enviado el enlace (el primero cuenta; máx. 3 REenvíos). */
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
/* Acceso con proveedores: Google, Microsoft y GitHub (BE-15, ADR-026)   */
/* ------------------------------------------------------------------ */

/** Proveedores de acceso admitidos (los mismos que los botones del login). */
export const PROVEEDORES_ACCESO = ["google", "microsoft", "github"] as const;
export type ProveedorAcceso = (typeof PROVEEDORES_ACCESO)[number];

/**
 * Cuenta de un proveedor VINCULADA a una cuenta de JHesclusa (doc 20 §3.2 bis). Guarda solo lo mínimo: el identificador
 * estable de la persona en el proveedor (`idExterno`: `sub` en Google y Microsoft, id numérico en GitHub), el correo que
 * el proveedor dio (para mostrárselo a la persona en «Mi cuenta» y detectar cambios) y si venía verificado. NUNCA
 * tokens (de acceso ni de refresco), ni imagen de perfil, ni nada más. Se borra con la cuenta (cascada) y al desvincular.
 *
 * Restricciones: un mismo cuenta-de-proveedor no puede estar en dos cuentas de JHesclusa (`proveedor` + `idExterno`
 * único) y una cuenta no vincula dos veces el mismo proveedor (`userId` + `proveedor` único).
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
 * Constancia de la autodeclaración de mayoría de edad (doc 11 §3). NUNCA documentos de identidad. A quien
 * declara ser menor NO se le guarda nada (ni esta fila ni la cuenta).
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
/* Evasión de penalizaciones por IP (BE-12 a5, doc 11 §12.4)                                  */
/* ------------------------------------------------------------------------------------------ */

/**
 * Huellas (HMAC, NUNCA la IP en claro) de las IP de los últimos accesos de una cuenta al ser penalizada (suspender,
 * bloquear o borrar): la exacta y la de su red (/24 en IPv4, /64 en IPv6). Cuelgan de la medida que las originó y
 * se purgan con ella (retención de 12 meses). Sin clave foránea, igual que `medidas_cuenta`: sobreviven al borrado.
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
 * SEÑAL para que el titular la revise: una cuenta (`cuenta`) se registró o entró desde una IP o red que coincide con
 * la de una cuenta penalizada (`medida`). NUNCA bloquea nada por sí sola. `nivel`: `exact` (misma IP) o `network`
 * (solo la misma red); `motivo`: en qué momento se detectó (`register` o `login`).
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
/* Formularios públicos (BE-17, doc 11 §8)                              */
/* ------------------------------------------------------------------ */

/**
 * Mensajes del formulario de contacto (público, con o sin cuenta). Sin clave foránea: quien escribe puede no tener
 * cuenta. NO se guarda la IP. Se conservan 12 meses (propuesta provisional del doc 10, pendiente de asesor).
 */
export const mensajesContacto = pgTable(
  "contact_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `SOP-XXXXXX`: el acuse que recibe la persona para citarlo. */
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
 * Denuncias de contenido ilícito (DSA art. 16): quien avisa puede no tener cuenta. Nombre y correo son obligatorios
 * salvo en abuso sexual infantil (art. 16.2.c). NO se guarda la IP. `estado` recorre recibida → en revisión →
 * resuelta o rechazada; las abiertas y las de abuso sexual infantil no se purgan solas (12 meses para el resto).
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
    /** Decisión motivada que se comunica a quien avisó (DSA art. 16.5); obligatoria al resolver o rechazar. */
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
/* Cambio de correo (BE-2, doc 20 §3.4)                                 */
/* ------------------------------------------------------------------ */

/**
 * Cambio de la dirección de correo de una cuenta, en dos tiempos:
 *   1. `pending`: la persona lo pidió (con su contraseña); se manda un enlace al correo NUEVO (vale 24 h).
 *   2. `confirmed`: abrió ese enlace; el cambio ya vale y se avisa al correo ANTIGUO con un enlace para REVERTIRLO
 *      durante 7 días (`revertirHasta`). Pasado ese plazo (o al revertir) la fila deja de servir y se borra.
 * De los enlaces solo se guarda el hash SHA-256. Las direcciones son datos personales: la fila vive lo mínimo.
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
    /** Hasta cuándo vale el enlace de confirmación (24 h). */
    caducaEn: timestamp("caduca_en", { withTimezone: true }).notNull(),
    confirmadoEn: timestamp("confirmado_en", { withTimezone: true }),
    /** Hasta cuándo se puede revertir (7 días desde la confirmación). */
    revertirHasta: timestamp("revertir_hasta", { withTimezone: true }),
  },
  (t) => [
    check("cambios_correo_estado_valido", sql`${t.estado} in ('pending', 'confirmed')`),
    index("cambios_correo_usuario").on(t.userId),
  ],
);

/**
 * Dispositivos desde los que la persona ha entrado (aviso de «dispositivo nuevo», BE-9/doc 20). Cada navegador lleva
 * una cookie larga y aleatoria; aquí solo se guarda su HUELLA (HMAC con clave) y un resumen corto del navegador
 * («Firefox en Linux»). NUNCA la IP ni el User-Agent entero. Máx. 20 por persona (se borran los más antiguos).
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
