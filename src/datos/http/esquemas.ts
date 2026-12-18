/**
 * ESQUEMAS de la frontera con la API del panel (doc 15), escritos con ZOD.
 *
 * Aquí se define, una sola vez, la FORMA de lo que responde el servidor (campos en snake_case,
 * fechas ISO UTC) y cómo se convierte a los tipos de la interfaz (camelCase, en español). Si el
 * servidor responde algo que no cumple el esquema, el cliente lo rechaza (`respuesta_invalida`):
 * la interfaz nunca pinta datos que no entiende.
 *
 * Las formas de cada ruta son la PROPUESTA del frontend (doc 30); cuando se construya el backend
 * se ajustan AQUÍ y en ningún otro sitio.
 */
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { z } from "zod";
import {
  DENSIDADES,
  DIAS_PAPELERA,
  ORDENES_BANDEJA,
  PESTANAS_INICIALES,
  DIAS_PAPELERA_DEFECTO,
  FORMATOS_HORA,
  MINUTOS_INACTIVIDAD,
  MODOS_SESIONES_CLAVE,
  type ModoSesionesClave,
  MODOS_CORREO_FALLO,
  TAMANOS_TEXTO,
  TIPOS_AVISO,
  ZONA_HORARIA_DEFECTO,
} from "../tipos";
import type {
  CuentasVinculadas,
  Densidad,
  OrdenBandeja,
  PestanaInicial,
  FormatoHora,
  TamanoTexto,
  ModoCorreoFallo,
  AcuseContacto,
  AcuseDenuncia,
  DenunciaRecibida,
  AjustesUsuario,
  AvisoBuzon,
  AvisosBandeja,
  CasoModeracion,
  DiasPapelera,
  EstadoCuenta,
  EventoBandeja,
  HerramientaMcp,
  PaginaActividad,
  ResumenCola,
  SeccionServidores,
  Invitacion,
  InvitacionConCodigo,
  ResultadoReenvio,
  ListaInvitaciones,
  Publicacion,
  SeccionCatalogo,
  ModuloServidor,
  CambiosServidor,
  DeclaracionFirmada,
  ExternoDePlataforma,
  HostBloqueado,
  ServidorMcp,
  TokenCreado,
  TokenGateway,
  Usuario,
  UsuarioListado,
  FichaUsuario,
} from "../tipos";

/* ------------------------------------------------------------------ */
/* Piezas reutilizables                                                */
/* ------------------------------------------------------------------ */

const Texto = z.string();
const FechaHora = z.string(); // ISO 8601 UTC («2026-11-28T10:00:00Z»)
const Fecha = z.string(); // AAAA-MM-DD
const Rol = z.enum(["owner", "admin", "user"]);
const Permiso = z.enum([
  "users_view",
  "users_manage",
  "moderation_view",
  "moderation_manage",
  "invitations_send",
  "invitations_manage",
]);
const EstadoPost = z.enum([
  "pending_approval",
  "rejected",
  "pending",
  "processing",
  "published",
  "failed",
]);
const Textos = z.object({ es: Texto, en: Texto });

/** Lista paginada por cursor (doc 15 §1). */
export const Pagina = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), next_cursor: z.string().nullable().optional() });

/* ------------------------------------------------------------------ */
/* Sesión y cuenta                                                     */
/* ------------------------------------------------------------------ */

export const EsquemaYo = z.object({
  email: Texto,
  name: Texto,
  role: Rol,
  permissions: z.array(Permiso).default([]),
  permissions_expire_at: FechaHora.nullable().default(null),
  full_name: Texto.nullable().default(null),
  full_name_declared_on: Fecha.default(""),
  avatar: Texto.nullable().default(null),
  pending_email: Texto.nullable().default(null),
  recovery_email: Texto.nullable().default(null),
  recovery_email_verified: z.boolean().default(false),
  // Un servidor que no lo diga se trata como «verificado»: no se molesta a nadie con un aviso que no podemos comprobar.
  email_verified: z.boolean().default(true),
  age_declared_on: Fecha.default(""),
  two_factor_enabled: z.boolean().default(false),
  two_factor_method: z.enum(["totp", "email"]).nullable().default(null),
  passkeys: z.array(z.object({ id: Texto, name: Texto, created_on: Fecha })).default([]),
  sessions: z
    .array(
      z.object({ id: Texto, device: Texto, last_activity_at: FechaHora, current: z.boolean() }),
    )
    .default([]),
  deletion_scheduled_for: Fecha.nullable().default(null),
  deletion_reason: z.enum(["user", "inactivity"]).nullable().default(null),
});
export type Yo = z.infer<typeof EsquemaYo>;

export const aUsuario = (d: Yo): Usuario => ({
  correo: d.email,
  nombre: d.name,
  avatar: d.avatar,
  rol: d.role,
  // Un usuario normal NUNCA lleva permisos de administración, vengan como vengan (defensa en profundidad).
  permisos: d.role === "user" ? [] : d.permissions,
  permisosCaducanEn: d.role === "user" ? null : d.permissions_expire_at,
});

export const aEstadoCuenta = (d: Yo): EstadoCuenta => ({
  nombre: d.name,
  nombreCompleto: d.full_name,
  nombreDeclaradoEl: d.full_name_declared_on,
  avatar: d.avatar,
  correo: d.email,
  correoPendiente: d.pending_email,
  correoRecuperacion: d.recovery_email,
  correoRecuperacionVerificado: d.recovery_email_verified,
  correoVerificado: d.email_verified,
  edadDeclaradaEl: d.age_declared_on,
  dosFactores: d.two_factor_enabled,
  metodoDosFactores: d.two_factor_enabled ? (d.two_factor_method ?? "totp") : null,
  passkeys: d.passkeys.map((p) => ({ id: p.id, nombre: p.name, creada: p.created_on })),
  sesiones: d.sessions.map((s) => ({
    id: s.id,
    dispositivo: s.device,
    ultimaActividad: s.last_activity_at,
    actual: s.current,
  })),
  bajaProgramadaPara: d.deletion_scheduled_for,
  bajaPorInactividad: d.deletion_reason === "inactivity",
});

/** Respuesta de `POST /auth/login`: el perfil, o «falta el código del 2FA» (no se abre sesión). */
export const EsquemaLogin = z.union([
  z.object({
    two_factor_required: z.literal(true),
    two_factor_method: z.enum(["totp", "email"]).nullable().optional(),
  }),
  EsquemaYo,
]);

export const EsquemaInvitacionPublica = z.object({ email: Texto });
/** `GET /account/status`: con la cuenta activa solo trae `status` y `warnings`; con una medida, el resto. */
export const EsquemaEstadoSuspendida = z.object({
  status: z.enum(["active", "suspended", "blocked"]),
  warnings: z.number().int().min(0),
  measure: z
    .object({
      type: z.enum(["suspend", "block"]),
      category: z.string().nullable(),
      explanation: z.string().nullable(),
      decided_at: Texto,
      decided_by_person: z.literal(true),
    })
    .nullish(),
  statements: z.array(z.object({ id: Texto, text: Texto, created_at: Texto })).default([]),
  can_submit_statement: z.boolean().default(false),
  statements_max: z.number().int().default(3),
});
export const EsquemaInicio2FA = z.object({ secret: Texto, otpauth_uri: Texto.optional() });
export const EsquemaConfirmar2FA = z.object({ recovery_codes: z.array(Texto) });
export const EsquemaCsrf = z.object({ token: Texto });

/* ------------------------------------------------------------------ */
/* Bandeja de aprobación (proxy al contrato del MCP, doc 05)           */
/* ------------------------------------------------------------------ */

export const EsquemaPost = z.object({
  id: Texto,
  status: EstadoPost,
  version: z.number().int(),
  created_at: FechaHora,
  updated_at: FechaHora,
  // Webhook y correo no tienen fecha de publicación ni autor en la vista: se rellenan con lo que haya.
  publish_at: FechaHora.optional(),
  created_by: Texto.default("agent"),
  server_name: Texto.default(""),
  server_id: Texto.optional(),
  /** Módulo de un servidor multiuso (ausente = Instagram, la cola clásica). */
  module: z.enum(["instagram", "webhook", "email"]).optional(),
  /** Solo Instagram: webhook y correo no llevan medio. */
  request: z
    .object({
      media_type: z.enum(["IMAGE", "REELS", "STORIES"]),
      media_url: Texto,
      caption: Texto.optional(),
      alt_text: Texto.optional(),
    })
    .optional(),
  reason_code: Texto.nullable().optional(),
  reason: Texto.nullable().optional(),
  result: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .nullable()
    .optional(),
  event: Texto.nullable().optional(),
  payload: z.unknown().optional(),
  to: z.array(Texto).nullable().optional(),
  subject: Texto.nullable().optional(),
  text: Texto.nullable().optional(),
  recipients_count: z.number().int().optional(),
  content_erased: z.boolean().optional(),
  media_check: z
    .object({
      ok: z.boolean(),
      problems: z.array(z.object({ code: Texto, message: Texto })).default([]),
      warnings: z.array(z.object({ code: Texto, message: Texto })).default([]),
      info: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
      unverified: z.array(Texto).default([]),
      checked_at: FechaHora,
    })
    .optional(),
  approved_by: Texto.optional(),
  rejected_by: Texto.optional(),
  rejection_reason: Texto.optional(),
  edits: z
    .array(
      z.object({
        at: FechaHora,
        by: Texto,
        field: z.enum(["caption", "alt_text", "publish_at"]),
        from: Texto.nullable(),
        to: Texto.nullable(),
      }),
    )
    .default([]),
  error: Texto.optional(),
  trashed_at: FechaHora.optional(),
  trashed_from_status: EstadoPost.optional(),
});
export type Post = z.infer<typeof EsquemaPost>;

const CAMPO_EDITABLE = {
  caption: "texto",
  alt_text: "textoAlt",
  publish_at: "publicarEn",
} as const;

export const aPublicacion = (d: Post): Publicacion => ({
  id: d.id,
  estado: d.status,
  version: d.version,
  creadaEn: d.created_at,
  actualizadaEn: d.updated_at,
  // Sin fecha de publicación (webhook/correo): se usa la de creación para ordenar.
  publicarEn: d.publish_at ?? d.created_at,
  creadaPor: d.created_by,
  servidor: d.server_name,
  ...(d.server_id ? { servidorId: d.server_id } : {}),
  ...(d.module !== undefined ? { modulo: d.module } : {}),
  // Webhook y correo no tienen medio: un marcador vacío (la miniatura cae al degradado).
  medio: d.request
    ? { tipo: d.request.media_type, url: d.request.media_url }
    : { tipo: "IMAGE", url: "" },
  ...(d.module === "webhook" || d.module === "email"
    ? {
        datosModulo: {
          ...(d.event ? { evento: d.event } : {}),
          ...(d.payload !== undefined ? { carga: JSON.stringify(d.payload, null, 2) } : {}),
          ...(d.to ? { para: d.to } : {}),
          ...(d.subject ? { asunto: d.subject } : {}),
          ...(d.text ? { cuerpo: d.text } : {}),
          ...(d.recipients_count !== undefined ? { numDestinatarios: d.recipients_count } : {}),
          ...(d.content_erased ? { contenidoBorrado: true } : {}),
          ...(d.result ? { resultado: d.result } : {}),
        },
      }
    : {}),
  ...(d.reason_code && d.reason
    ? { motivoServidor: { codigo: d.reason_code, texto: d.reason } }
    : {}),
  ...(d.media_check !== undefined
    ? {
        comprobacionMedio: {
          ok: d.media_check.ok,
          problemas: d.media_check.problems.map((p) => ({ codigo: p.code, mensaje: p.message })),
          avisos: d.media_check.warnings.map((p) => ({ codigo: p.code, mensaje: p.message })),
          medidas: d.media_check.info,
          sinVerificar: d.media_check.unverified,
          comprobadoEn: d.media_check.checked_at,
        },
      }
    : {}),
  // El título de la lista: pie de foto (Instagram), asunto (correo) o evento (webhook).
  ...(d.request?.caption !== undefined ? { texto: d.request.caption } : {}),
  ...(d.module === "email" && d.subject ? { texto: d.subject } : {}),
  ...(d.module === "webhook" && d.event ? { texto: d.event } : {}),
  ...(d.request?.alt_text !== undefined ? { textoAlt: d.request.alt_text } : {}),
  ...(d.approved_by !== undefined ? { aprobadaPor: d.approved_by } : {}),
  ...(d.rejected_by !== undefined ? { rechazadaPor: d.rejected_by } : {}),
  ...(d.rejection_reason !== undefined ? { rechazoMotivo: d.rejection_reason } : {}),
  ediciones: d.edits.map((e) => ({
    cuando: e.at,
    quien: e.by,
    campo: CAMPO_EDITABLE[e.field],
    de: e.from,
    a: e.to,
  })),
  ...(d.error !== undefined ? { error: d.error } : {}),
  // Papelera: solo si el servidor la marca (con el estado que tenía).
  ...(d.trashed_at !== undefined
    ? { enPapelera: { desde: d.trashed_at, estadoAnterior: d.trashed_from_status ?? d.status } }
    : {}),
});

export const EsquemaEventoPost = z.object({ job: EsquemaPost });
export const aEventoBandeja = (
  tipo: EventoBandeja["tipo"],
  d: z.infer<typeof EsquemaEventoPost>,
): EventoBandeja => ({
  tipo,
  publicacion: aPublicacion(d.job),
});

export const EsquemaEstadisticas = z.object({
  token_expires_in_days: z.number().int().nullable().default(null),
  token_date_missing: z.boolean().default(false),
});
export const aAvisos = (d: z.infer<typeof EsquemaEstadisticas>): AvisosBandeja => ({
  tokenCaducaEnDias: d.token_expires_in_days,
  tokenSinFecha: d.token_date_missing,
});

export const EsquemaVaciado = z.object({ deleted: z.number().int() });

/* ------------------------------------------------------------------ */
/* Servidores MCP, catálogo y tokens                                   */
/* ------------------------------------------------------------------ */

export const EsquemaServidor = z.object({
  id: Texto,
  name: Texto,
  slug: Texto,
  origin: z.enum(["platform", "external"]),
  type: z.enum(["generic", "approval-queue", "multipurpose"]),
  transport: z.enum(["sse", "streamable-http"]),
  status: z.enum(["online", "offline"]),
  down_since: FechaHora.nullable().optional(),
  category: z.enum(CATEGORIAS_SERVIDOR).default("social"),
  connected: z.boolean().default(true),
  version: z.number().int().default(1),
  server_version: Texto.nullable().optional(),
  contract_version: Texto.optional(),
  tools_count: z.number().int().nullable().default(null),
  last_checked_at: FechaHora,
  token_issued_on: Texto.nullable().optional(),
  token_days_left: z.number().int().nullable().optional(),
  token_valid_days: z.number().int().optional(),
  token_warning_days: z.number().int().nullable().optional(),
  trust_declaration: z.object({ accepted_at: FechaHora, host: Texto, version: Texto }).optional(),
  requires_reconfirmation: z.boolean().optional(),
  disabled_by_owner: z.boolean().optional(),
  host_blocked: z.boolean().optional(),
});
export const EsquemaCambiosServidor = z.object({
  requires_reconfirmation: z.boolean(),
  host: Texto,
  url: Texto,
  tools_count: z.number().int(),
  added: z.array(Texto),
  removed: z.array(Texto),
  modified: z.array(Texto),
});
export const EsquemaDeclaraciones = z.object({
  items: z.array(
    z.object({
      id: Texto,
      sequence: z.number().int(),
      server_id: Texto,
      server_name: Texto,
      host: Texto,
      url: Texto,
      text_version: Texto,
      reason: z.enum(["alta", "reconfirmacion"]),
      accepted_at: Texto,
      revoked_at: Texto.nullable(),
    }),
  ),
});
export const EsquemaExternos = z.object({
  items: z.array(
    z.object({
      id: Texto,
      name: Texto,
      slug: Texto,
      host: z.string(),
      owner_email: Texto,
      connected: z.boolean(),
      status: z.enum(["online", "offline"]),
      tools_count: z.number().int().nullable(),
      requires_reconfirmation: z.boolean(),
      disabled_by_owner: z.boolean(),
      host_blocked: z.boolean(),
      created_at: Texto,
    }),
  ),
});
export const aExternos = (d: z.infer<typeof EsquemaExternos>): ExternoDePlataforma[] =>
  d.items.map((x) => ({
    id: x.id,
    nombre: x.name,
    slug: x.slug,
    host: x.host,
    propietarioCorreo: x.owner_email,
    conectado: x.connected,
    estado: x.status,
    herramientas: x.tools_count,
    requiereReconfirmacion: x.requires_reconfirmation,
    desactivadoPorTitular: x.disabled_by_owner,
    hostBloqueado: x.host_blocked,
    creadoEn: x.created_at,
  }));
export const EsquemaHostBloqueado = z.object({
  host: Texto,
  reason: z.string(),
  created_at: Texto,
});
export const EsquemaHostsBloqueados = z.object({ items: z.array(EsquemaHostBloqueado) });
export const aHostBloqueado = (d: z.infer<typeof EsquemaHostBloqueado>): HostBloqueado => ({
  host: d.host,
  motivo: d.reason,
  creadoEn: d.created_at,
});
export const aDeclaraciones = (d: z.infer<typeof EsquemaDeclaraciones>): DeclaracionFirmada[] =>
  d.items.map((x) => ({
    id: x.id,
    secuencia: x.sequence,
    servidorId: x.server_id,
    servidorNombre: x.server_name,
    host: x.host,
    url: x.url,
    textoVersion: x.text_version,
    motivo: x.reason,
    aceptadaEn: x.accepted_at,
    revocadaEn: x.revoked_at,
  }));
export const aCambiosServidor = (d: z.infer<typeof EsquemaCambiosServidor>): CambiosServidor => ({
  requiere: d.requires_reconfirmation,
  host: d.host,
  url: d.url,
  herramientas: d.tools_count,
  anadidas: d.added,
  quitadas: d.removed,
  modificadas: d.modified,
});
export const aServidor = (d: z.infer<typeof EsquemaServidor>): ServidorMcp => ({
  id: d.id,
  nombre: d.name,
  slug: d.slug,
  origen: d.origin,
  tipo: d.type,
  transporte: d.transport,
  estado: d.status,
  ...(d.down_since !== undefined ? { caidoDesde: d.down_since } : {}),
  categoria: d.category,
  conectado: d.connected,
  version: d.version,
  ...(d.server_version ? { versionServidor: d.server_version } : {}),
  ...(d.contract_version ? { versionContrato: d.contract_version } : {}),
  ...(d.token_issued_on !== undefined ? { tokenEmitidoEn: d.token_issued_on } : {}),
  ...(d.token_days_left !== undefined ? { tokenDiasRestantes: d.token_days_left } : {}),
  ...(d.token_valid_days !== undefined ? { tokenValidoDias: d.token_valid_days } : {}),
  ...(d.token_warning_days !== undefined ? { tokenAvisoDias: d.token_warning_days } : {}),
  herramientas: d.tools_count,
  ultimaComprobacion: d.last_checked_at,
  ...(d.requires_reconfirmation ? { requiereReconfirmacion: true } : {}),
  ...(d.disabled_by_owner ? { desactivadoPorTitular: true } : {}),
  ...(d.host_blocked ? { hostBloqueado: true } : {}),
  ...(d.trust_declaration
    ? {
        declaracion: {
          aceptadaEn: d.trust_declaration.accepted_at,
          host: d.trust_declaration.host,
          version: d.trust_declaration.version,
        },
      }
    : {}),
});

export const EsquemaActividad = z.object({
  items: z.array(
    z.object({
      id: Texto,
      at: Texto,
      token_id: Texto.nullable(),
      token_name: Texto.nullable(),
      action: Texto,
      tool: Texto.nullable(),
      result: Texto,
      duration_ms: z.number().int().nullable(),
      code: Texto.nullable(),
    }),
  ),
  next_cursor: Texto.nullable(),
});
export const aActividad = (d: z.infer<typeof EsquemaActividad>): PaginaActividad => ({
  items: d.items.map((i) => ({
    id: i.id,
    cuando: i.at,
    tokenId: i.token_id,
    tokenNombre: i.token_name,
    accion: i.action,
    herramienta: i.tool,
    resultado: i.result,
    duracionMs: i.duration_ms,
    codigo: i.code,
  })),
  siguiente: d.next_cursor,
});
export const EsquemaResumenCola = z.object({
  pending_approval: z.number().int(),
  queued: z.number().int(),
  published: z.number().int(),
  rejected: z.number().int(),
  failed: z.number().int(),
  trashed: z.number().int(),
  next_publish_at: Texto.nullable(),
});
export const aResumenCola = (d: z.infer<typeof EsquemaResumenCola>): ResumenCola => ({
  pendientes: d.pending_approval,
  enCola: d.queued,
  publicadas: d.published,
  rechazadas: d.rejected,
  conError: d.failed,
  papelera: d.trashed,
  proximaPublicacion: d.next_publish_at,
});

export const EsquemaSecciones = z.object({
  items: z.array(
    z.object({
      category: z.enum(CATEGORIAS_SERVIDOR),
      pending_approval: z.number().int().nullable(),
      servers: z.array(
        z.object({
          id: Texto,
          name: Texto,
          slug: Texto,
          origin: z.enum(["platform", "external"]),
          type: z.enum(["approval-queue", "generic", "multipurpose"]),
          status: z.enum(["online", "offline"]),
          down_since: FechaHora.nullable().optional(),
          pending_approval: z.number().int().nullable(),
        }),
      ),
    }),
  ),
});
export const aSecciones = (d: z.infer<typeof EsquemaSecciones>): SeccionServidores[] =>
  d.items.map((s) => ({
    categoria: s.category,
    pendientes: s.pending_approval,
    servidores: s.servers.map((x) => ({
      id: x.id,
      nombre: x.name,
      slug: x.slug,
      origen: x.origin,
      tipo: x.type,
      estado: x.status,
      ...(x.down_since !== undefined ? { caidoDesde: x.down_since } : {}),
      pendientes: x.pending_approval,
    })),
  }));

export const EsquemaImpactoEliminar = z.object({
  pending_approval: z.number().int().nullable(),
  queued: z.number().int().nullable(),
  tokens_revoked: z.array(z.object({ id: Texto, name: Texto })).default([]),
  tokens_trimmed: z.array(z.object({ id: Texto, name: Texto })).default([]),
});
export const EsquemaServidorEliminado = z.object({
  deleted: z.literal(true),
  tokens_revoked: z.number().int(),
  tokens_trimmed: z.number().int(),
});

export const EsquemaPolitica = z.object({ allowed: z.array(Texto).nullable() });

export const EsquemaHerramientas = z.object({
  items: z.array(
    z.object({
      name: Texto,
      description: Texto,
      input_schema: z.record(z.string(), z.unknown()),
      allowed: z.boolean().default(true),
    }),
  ),
});
export const aHerramienta = (
  d: z.infer<typeof EsquemaHerramientas>["items"][number],
): HerramientaMcp => ({
  nombre: d.name,
  descripcion: d.description,
  permitida: d.allowed,
  esquema: d.input_schema,
});

export const EsquemaToken = z.object({
  id: Texto,
  name: Texto,
  scope: z.union([z.literal("all"), z.array(Texto)]),
  created_at: FechaHora,
  last_used_at: FechaHora.nullable(),
  status: z.enum(["active", "revoked", "expired"]),
  expires_at: FechaHora.nullable().default(null),
  warn_days: z.number().int().nullable().default(null),
});
export const aToken = (d: z.infer<typeof EsquemaToken>): TokenGateway => ({
  id: d.id,
  nombre: d.name,
  alcance: d.scope,
  creadoEn: d.created_at,
  ultimoUso: d.last_used_at,
  caducaEn: d.expires_at,
  avisoDias: d.warn_days,
  estado: d.status,
});
export const EsquemaTokenCreado = z.object({ token: Texto, record: EsquemaToken });
export const aTokenCreado = (d: z.infer<typeof EsquemaTokenCreado>): TokenCreado => ({
  token: d.token,
  registro: aToken(d.record),
});

/** Un módulo de un servidor multiuso (`GET /servers/:id/modules`). Un campo secreto trae `stored`, nunca valor. */
export const EsquemaModulo = z.object({
  id: Texto,
  name: Texto,
  description: Texto,
  enabled: z.boolean(),
  tools: z.array(z.object({ name: Texto, description: Texto })).default([]),
  // Opcional: un MCP anterior no lo manda (entonces el módulo no tiene botones).
  buttons: z.array(z.object({ id: Texto, label: Texto })).optional(),
  fields: z.array(
    z.object({
      name: Texto,
      type: z.enum(["texto", "url", "booleano", "numero"]),
      secret: z.boolean(),
      required: z.boolean(),
      max: z.number().nullable(),
      label: Texto,
      allowed_host: Texto.nullable(),
      group: z.object({ id: Texto, label: Texto }).nullable().optional(),
      action: z.object({ id: Texto, label: Texto }).nullable().optional(),
      stored: z.boolean().optional(),
      value: z.union([z.string(), z.number(), z.boolean()]).nullable().optional(),
    }),
  ),
});
export const EsquemaResultadoAccion = z.object({ result: z.record(z.string(), z.string()) });
export const EsquemaModulos = z.object({ modules: z.array(EsquemaModulo) });
export const aModulo = (d: z.infer<typeof EsquemaModulo>): ModuloServidor => ({
  id: d.id,
  nombre: d.name,
  descripcion: d.description,
  activado: d.enabled,
  herramientas: d.tools.map((h) => ({ nombre: h.name, descripcion: h.description })),
  botones: (d.buttons ?? []).map((b) => ({ id: b.id, etiqueta: b.label })),
  campos: d.fields.map((f) => ({
    nombre: f.name,
    tipo: f.type,
    secreto: f.secret,
    obligatorio: f.required,
    max: f.max,
    etiqueta: f.label,
    hostPermitido: f.allowed_host,
    grupo: f.group ? { id: f.group.id, etiqueta: f.group.label } : null,
    accion: f.action ? { id: f.action.id, etiqueta: f.action.label } : null,
    guardado: f.stored === true,
    // Un secreto jamás lleva valor, aunque el servidor lo mandara por error.
    valor: f.secret ? null : (f.value ?? null),
  })),
});

export const EsquemaCatalogo = z.object({
  sections: z.array(
    z.object({
      id: Texto,
      title: Textos,
      servers: z.array(
        z.object({
          id: Texto,
          name: Texto,
          description: Textos,
          activated: z.boolean(),
          configurable: z.boolean().optional(),
          example: z.boolean().optional(),
        }),
      ),
    }),
  ),
});
export const aCatalogo = (d: z.infer<typeof EsquemaCatalogo>): SeccionCatalogo[] =>
  d.sections.map((s) => ({
    id: s.id,
    titulo: s.title,
    servidores: s.servers.map((x) => ({
      id: x.id,
      nombre: x.name,
      descripcion: x.description,
      activado: x.activated,
      ...(x.configurable !== undefined ? { configurable: x.configurable } : {}),
      ...(x.example !== undefined ? { ejemplo: x.example } : {}),
    })),
  }));

/* ------------------------------------------------------------------ */
/* Administración: usuarios, invitaciones y moderación                 */
/* ------------------------------------------------------------------ */

/**
 * `GET /admin/users` (BE-16 b2): lo mínimo de cada cuenta. Los permisos y la caducidad del rol de administrador
 * llegarán con BE-13 (`admin_grants`); hasta entonces vienen vacíos.
 */
export const EsquemaUsuarioListado = z.object({
  id: Texto,
  name: Texto,
  full_name: Texto.nullable().default(null),
  email: Texto,
  role: Rol,
  permissions: z.array(Permiso).default([]),
  role_expires_at: FechaHora.nullable().default(null),
  status: z.enum(["active", "suspended", "blocked"]),
  warnings: z.number().int().min(0).default(0),
  last_seen_at: FechaHora.nullable().default(null),
  joined_at: FechaHora,
  two_factor_enabled: z.boolean(),
  two_factor_method: z.enum(["totp", "email"]).nullable().default(null),
  pending_evasion_signals: z.number().int().min(0).default(0),
});
export const aUsuarioListado = (d: z.infer<typeof EsquemaUsuarioListado>): UsuarioListado => ({
  id: d.id,
  nombre: d.name,
  nombreCompleto: d.full_name,
  correo: d.email,
  rol: d.role,
  permisos: d.role === "user" ? [] : d.permissions,
  caducaRol: d.role_expires_at,
  estado: d.status,
  avisos: d.warnings,
  ultimaConexion: d.last_seen_at,
  alta: d.joined_at.slice(0, 10),
  tiene2FA: d.two_factor_enabled,
  metodo2FA: d.two_factor_enabled ? (d.two_factor_method ?? "totp") : null,
  senalesPendientes: d.pending_evasion_signals,
});

const EstadoMod = z.enum(["active", "suspended", "blocked"]);
/** `GET /me/security-activity`: lo que la persona ve de su propia cuenta (sin IP, sin intentos fallidos). */
export const EsquemaActividadPropia = z.object({
  entries: z.array(z.object({ id: z.string(), at: z.string(), action: z.string() })),
});

/** `GET /admin/users/{id}`: la ficha con el historial de medidas y las declaraciones de la persona. */
export const EsquemaRegistroCuenta = z.object({
  entries: z.array(
    z.object({
      id: z.string(),
      at: z.string(),
      action: z.string(),
      actor: z.enum(["self", "owner", "system", "unknown", "other"]),
      ip: z.string().nullable(),
      server: z.string().nullable(),
      reference: z.string().nullable(),
      details: z.record(z.string(), z.unknown()).nullable(),
    }),
  ),
});

export const EsquemaFichaUsuario = EsquemaUsuarioListado.extend({
  is_self: z.boolean(),
  // Un servidor que no lo diga se trata como «gestionable» (el servidor lo vuelve a comprobar en cada acción).
  manageable: z.boolean().default(true),
  inactivity_notice_at: Texto.nullable().default(null),
  measures: z
    .array(
      z.object({
        id: Texto,
        type: z.enum(["suspend", "reactivate", "block", "delete"]),
        category: z.string().nullable(),
        explanation: z.string().nullable(),
        internal_note: z.string().nullable(),
        from_status: EstadoMod,
        to_status: EstadoMod.nullable(),
        warnings: z.number().int(),
        created_at: Texto,
        retention: z
          .object({
            reason: z.enum([
              "possible_crime",
              "legal_request",
              "court_order",
              "ongoing_investigation",
              "other",
            ]),
            note: z.string().nullable(),
            since: z.string().nullable(),
          })
          .nullable()
          .default(null),
      }),
    )
    .default([]),
  statements: z
    .array(z.object({ id: Texto, measure_id: Texto, text: Texto, created_at: Texto }))
    .default([]),
  evasion_signals: z
    .array(
      z.object({
        id: Texto,
        level: z.enum(["exact", "network"]),
        reason: z.enum(["register", "login"]),
        measure_id: Texto,
        measure_type: z.enum(["suspend", "reactivate", "block", "delete"]),
        source_account_id: Texto,
        hours_after_measure: z.number().int().optional(),
        created_at: Texto,
        reviewed_at: Texto.nullable(),
      }),
    )
    .default([]),
  evasion_context: z
    .object({
      distinct_sources: z.number().int().min(0),
      invited_by_me: z.boolean().nullable(),
    })
    .nullable()
    .default(null),
});
export const aFichaUsuario = (d: z.infer<typeof EsquemaFichaUsuario>): FichaUsuario => ({
  ...aUsuarioListado(d),
  esUno: d.is_self,
  gestionable: d.manageable,
  avisoInactividadEn: d.inactivity_notice_at,
  medidas: d.measures.map((m) => ({
    id: m.id,
    tipo: m.type,
    categoria: m.category,
    explicacion: m.explanation,
    notaInterna: m.internal_note,
    de: m.from_status,
    a: m.to_status,
    avisos: m.warnings,
    creadaEn: m.created_at,
    conservar: m.retention
      ? { motivo: m.retention.reason, nota: m.retention.note, desde: m.retention.since }
      : null,
  })),
  declaraciones: d.statements.map((x) => ({
    id: x.id,
    medida: x.measure_id,
    texto: x.text,
    creadaEn: x.created_at,
  })),
  contextoSenales: d.evasion_context
    ? {
        origenesDistintos: d.evasion_context.distinct_sources,
        invitadaPorMi: d.evasion_context.invited_by_me,
      }
    : null,
  senales: d.evasion_signals.map((s) => ({
    id: s.id,
    nivel: s.level,
    momento: s.reason,
    medida: s.measure_id,
    tipoMedida: s.measure_type,
    cuentaOrigen: s.source_account_id,
    horasTrasMedida: s.hours_after_measure ?? null,
    creadaEn: s.created_at,
    revisadaEn: s.reviewed_at,
  })),
});
/** Respuesta de una medida: el estado nuevo (o `deleted`) y los servidores sin confirmar. */
export const EsquemaResultadoMedida = z.object({
  status: EstadoMod.optional(),
  deleted: z.boolean().optional(),
  warnings: z.number().int().optional(),
  servers_pending: z.number().int().optional(),
  notified: z.boolean().optional(),
});

export const EsquemaInvitacion = z.object({
  id: Texto,
  email: Texto,
  note: Texto.default(""),
  status: z.enum(["pending", "used", "expired", "revoked"]),
  expires_on: Fecha,
  sends: z.number().int(),
  role: z.enum(["user", "admin"]),
  permissions: z.array(Permiso).default([]),
  role_expires_at: FechaHora.nullable().default(null),
});
export const aInvitacion = (d: z.infer<typeof EsquemaInvitacion>): Invitacion => ({
  id: d.id,
  correo: d.email,
  nota: d.note,
  estado: d.status,
  caduca: d.expires_on,
  envios: d.sends,
  rol: d.role,
  permisos: d.role === "user" ? [] : d.permissions,
  caducaRol: d.role_expires_at,
});
export const EsquemaListaInvitaciones = z.object({
  invitations: z.array(EsquemaInvitacion),
  active_users: z.number().int(),
});
export const aListaInvitaciones = (
  d: z.infer<typeof EsquemaListaInvitaciones>,
): ListaInvitaciones => ({
  invitaciones: d.invitations.map(aInvitacion),
  usuariosActivos: d.active_users,
});
/** Crear y regenerar. `link` solo llega si el correo NO se entregó (BE-12 a2); al regenerar no hay envío. */
export const EsquemaInvitacionConCodigo = z.object({
  invitation: EsquemaInvitacion,
  code: Texto,
  delivered: z.boolean().optional(),
  link: Texto.optional(),
});
export const aInvitacionConCodigo = (
  d: z.infer<typeof EsquemaInvitacionConCodigo>,
): InvitacionConCodigo => ({
  invitacion: aInvitacion(d.invitation),
  codigo: d.code,
  enlace: d.delivered === false && d.link !== undefined ? d.link : null,
});
/** Revocar: `{invitation}`. */
export const EsquemaInvitacionSola = z.object({ invitation: EsquemaInvitacion });
/** Reenviar: `{invitation, delivered, link?}`. */
export const EsquemaReenvio = z.object({
  invitation: EsquemaInvitacion,
  delivered: z.boolean(),
  link: Texto.optional(),
});
export const aReenvio = (d: z.infer<typeof EsquemaReenvio>): ResultadoReenvio => ({
  invitacion: aInvitacion(d.invitation),
  enlace: !d.delivered && d.link !== undefined ? d.link : null,
});

export const EsquemaCaso = z.object({
  id: Texto,
  user_email: Texto,
  category: z.enum(["third_party_data", "phishing", "spam"]),
  severity: z.enum(["critical", "grave", "light"]),
  detected_at: FechaHora,
  due_at: FechaHora,
  rule: Texto,
  warnings: z.number().int(),
  excerpt: Texto.nullable(),
  statement: Texto.nullable(),
  status: z.enum(["open", "statement", "done"]),
  decision: z.enum(["reactivate", "reactivate_no_warning", "block"]).optional(),
});
const CATEGORIA = {
  third_party_data: "thirdPartyData",
  phishing: "phishing",
  spam: "spam",
} as const;
/** Decisiones: nombre de la interfaz ↔ nombre de la API. */
export const DECISION_A_API = {
  reactivate_clear: "reactivate_no_warning",
  reactivate_warn: "reactivate",
  block: "block",
} as const;
const DECISION_DE_API = {
  reactivate_no_warning: "reactivate_clear",
  reactivate: "reactivate_warn",
  block: "block",
} as const;
export const aCaso = (d: z.infer<typeof EsquemaCaso>): CasoModeracion => ({
  id: d.id,
  usuario: d.user_email,
  categoria: CATEGORIA[d.category],
  severidad: d.severity,
  detectado: d.detected_at,
  vence: d.due_at,
  regla: d.rule,
  avisos: d.warnings,
  extracto: d.excerpt,
  declaracion: d.statement,
  estado: d.status,
  ...(d.decision !== undefined ? { decision: DECISION_DE_API[d.decision] } : {}),
});

/* ------------------------------------------------------------------ */
/* Formularios públicos                                                */
/* ------------------------------------------------------------------ */

export const EsquemaDenunciaRecibida = z.object({
  id: Texto,
  reference: Texto,
  content: z.string(),
  location: z.string(),
  reason: z.string(),
  reporter_name: z.string().nullable(),
  reporter_email: z.string().nullable(),
  reporter_reachable: z.boolean().optional(),
  child_abuse: z.boolean(),
  status: z.enum(["received", "under_review", "resolved", "rejected"]),
  received_at: Texto,
  decided_at: Texto.nullable(),
  decision: z.string().nullable(),
});
export const EsquemaListaDenunciasRecibidas = z.object({ items: z.array(EsquemaDenunciaRecibida) });
export const EsquemaDecisionDenuncia = EsquemaDenunciaRecibida.extend({ notified: z.boolean() });
export const aDenunciaRecibida = (
  d: z.infer<typeof EsquemaDenunciaRecibida>,
): DenunciaRecibida => ({
  id: d.id,
  referencia: d.reference,
  contenido: d.content,
  ubicacion: d.location,
  motivo: d.reason,
  nombre: d.reporter_name,
  correo: d.reporter_email,
  contestable: d.reporter_reachable ?? d.reporter_email !== null,
  abusoInfantil: d.child_abuse,
  estado: d.status,
  recibidaEn: d.received_at,
  decididaEn: d.decided_at,
  decision: d.decision,
});

export const EsquemaAcuse = z.object({ reference: Texto, received_at: FechaHora });
export const aAcuseContacto = (d: z.infer<typeof EsquemaAcuse>): AcuseContacto => ({
  referencia: d.reference,
  recibidoEn: d.received_at,
});
export const aAcuseDenuncia = (d: z.infer<typeof EsquemaAcuse>): AcuseDenuncia => ({
  referencia: d.reference,
  recibidaEn: d.received_at,
});

/** Ajustes de la persona: `GET/PUT /me/settings` (doc 30). Un plazo desconocido se trata como el de por defecto. */
export const EsquemaAjustes = z.object({
  trash_retention_days: z.number().int(),
  /** Idioma de los correos; ausente o desconocido = sin elegir. */
  notification_language: z
    .string()
    .nullish()
    .transform((v) => (v === "es" || v === "en" ? v : null)),
  /** Qué acciones piden confirmación; lo que falte se trata como «pedir» (valor por defecto). */
  confirmations: z
    .object({
      revoke_token: z.boolean().default(true),
      revoke_invitation: z.boolean().default(true),
      trash: z.boolean().default(true),
      disconnect_server: z.boolean().default(true),
    })
    .default({
      revoke_token: true,
      revoke_invitation: true,
      trash: true,
      disconnect_server: true,
    }),
  /** Preferencias por temas; lo que falte o no se reconozca vale el valor por defecto. */
  preferences: z
    .object({
      notices: z
        .object({
          muted_types: z.array(z.string()).default([]),
          token_alerts: z
            .object({ instagram: z.boolean().default(false), gateway: z.boolean().default(false) })
            .default({ instagram: false, gateway: false }),
          email_server_down: z.boolean().default(true),
          email_server_down_servers: z.array(z.string()).nullable().default(null),
          publication_failed_email: z.string().default("instant"),
        })
        .default({
          muted_types: [],
          token_alerts: { instagram: false, gateway: false },
          email_server_down: true,
          email_server_down_servers: null,
          publication_failed_email: "instant",
        }),
      display: z
        .object({
          time_zone: z.string().default(ZONA_HORARIA_DEFECTO),
          time_format: z.string().default("auto"),
        })
        .default({ time_zone: ZONA_HORARIA_DEFECTO, time_format: "auto" }),
      security: z
        .object({
          idle_timeout_minutes: z.number().nullable().default(null),
          new_device_alert: z.boolean().default(true),
          password_change_sessions: z.string().default("all"),
        })
        .default({
          idle_timeout_minutes: null,
          new_device_alert: true,
          password_change_sessions: "all",
        }),
      appearance: z
        .object({
          theme: z.string().nullable().default(null),
          language: z.string().nullable().default(null),
        })
        .default({ theme: null, language: null }),
      tokens: z
        .object({
          gateway_expiry_days: z.number().nullable().default(90),
          gateway_warn_days: z.number().nullable().default(null),
          instagram_valid_days: z.number().default(60),
        })
        .default({ gateway_expiry_days: 90, gateway_warn_days: null, instagram_valid_days: 60 }),
      inbox: z
        .object({
          sort: z.string().default("auto"),
          initial_tab: z.string().default("pending_approval"),
          remember_server: z.boolean().default(true),
          favorite_server: z.string().nullable().default(null),
        })
        .default({
          sort: "auto",
          initial_tab: "pending_approval",
          remember_server: true,
          favorite_server: null,
        }),
      accessibility: z
        .object({
          reduce_motion: z.boolean().default(false),
          high_contrast: z.boolean().default(false),
          text_size: z.string().default("normal"),
          density: z.string().default("comfortable"),
        })
        .default({
          reduce_motion: false,
          high_contrast: false,
          text_size: "normal",
          density: "comfortable",
        }),
      pause: z
        .object({ active: z.boolean().default(false), until: z.string().nullable().default(null) })
        .default({ active: false, until: null }),
    })
    .default({
      notices: {
        muted_types: [],
        token_alerts: { instagram: false, gateway: false },
        email_server_down: true,
        email_server_down_servers: null,
        publication_failed_email: "instant",
      },
      display: { time_zone: ZONA_HORARIA_DEFECTO, time_format: "auto" },
      security: {
        idle_timeout_minutes: null,
        new_device_alert: true,
        password_change_sessions: "all",
      },
      pause: { active: false, until: null },
      appearance: { theme: null, language: null },
      accessibility: {
        reduce_motion: false,
        high_contrast: false,
        text_size: "normal",
        density: "comfortable",
      },
      inbox: {
        sort: "auto",
        initial_tab: "pending_approval",
        remember_server: true,
        favorite_server: null,
      },
      tokens: { gateway_expiry_days: 90, gateway_warn_days: null, instagram_valid_days: 60 },
    }),
});
export const aAjustes = (d: z.infer<typeof EsquemaAjustes>): AjustesUsuario => ({
  diasPapelera: (DIAS_PAPELERA as readonly number[]).includes(d.trash_retention_days)
    ? (d.trash_retention_days as DiasPapelera)
    : DIAS_PAPELERA_DEFECTO,
  idiomaNotificaciones: d.notification_language,
  confirmaciones: {
    revocarToken: d.confirmations.revoke_token,
    revocarInvitacion: d.confirmations.revoke_invitation,
    enviarAPapelera: d.confirmations.trash,
    desconectarServidor: d.confirmations.disconnect_server,
  },
  avisos: {
    silenciados: TIPOS_AVISO.filter((t) => d.preferences.notices.muted_types.includes(t)),
    alertasToken: d.preferences.notices.token_alerts,
    correoServidorCaido: d.preferences.notices.email_server_down,
    correoServidorCaidoServidores: d.preferences.notices.email_server_down_servers,
    correoFalloPublicacion: (MODOS_CORREO_FALLO as readonly string[]).includes(
      d.preferences.notices.publication_failed_email,
    )
      ? (d.preferences.notices.publication_failed_email as ModoCorreoFallo)
      : "instant",
  },
  seguridad: {
    cierreInactividadMin: (MINUTOS_INACTIVIDAD as readonly unknown[]).includes(
      d.preferences.security.idle_timeout_minutes,
    )
      ? d.preferences.security.idle_timeout_minutes
      : null,
    avisoDispositivoNuevo: d.preferences.security.new_device_alert,
    sesionesAlCambiarClave: (MODOS_SESIONES_CLAVE as readonly string[]).includes(
      d.preferences.security.password_change_sessions,
    )
      ? (d.preferences.security.password_change_sessions as ModoSesionesClave)
      : "all",
  },
  aspecto: {
    tema: ["light", "dark", "system"].includes(d.preferences.appearance.theme ?? "")
      ? (d.preferences.appearance.theme as "light" | "dark" | "system")
      : null,
    idioma: ["es", "en"].includes(d.preferences.appearance.language ?? "")
      ? (d.preferences.appearance.language as "es" | "en")
      : null,
  },
  tokens: {
    gatewayDias: d.preferences.tokens.gateway_expiry_days,
    gatewayAvisoDias: d.preferences.tokens.gateway_warn_days,
    instagramDias: d.preferences.tokens.instagram_valid_days,
  },
  bandeja: {
    orden: (ORDENES_BANDEJA as readonly string[]).includes(d.preferences.inbox.sort)
      ? (d.preferences.inbox.sort as OrdenBandeja)
      : "auto",
    pestanaInicial: (PESTANAS_INICIALES as readonly string[]).includes(
      d.preferences.inbox.initial_tab,
    )
      ? (d.preferences.inbox.initial_tab as PestanaInicial)
      : "pending_approval",
    recordarServidor: d.preferences.inbox.remember_server,
    servidorFavorito: d.preferences.inbox.favorite_server,
  },
  accesibilidad: {
    reducirMovimiento: d.preferences.accessibility.reduce_motion,
    contrasteAlto: d.preferences.accessibility.high_contrast,
    tamanoTexto: (TAMANOS_TEXTO as readonly string[]).includes(
      d.preferences.accessibility.text_size,
    )
      ? (d.preferences.accessibility.text_size as TamanoTexto)
      : "normal",
    densidad: (DENSIDADES as readonly string[]).includes(d.preferences.accessibility.density)
      ? (d.preferences.accessibility.density as Densidad)
      : "comfortable",
  },
  pausa: { activa: d.preferences.pause.active, hasta: d.preferences.pause.until },
  pantalla: {
    zonaHoraria: d.preferences.display.time_zone,
    formatoHora: (FORMATOS_HORA as readonly string[]).includes(d.preferences.display.time_format)
      ? (d.preferences.display.time_format as FormatoHora)
      : "auto",
  },
});

/* ---- Buzón de avisos (BE-9): GET /notices y los eventos notice.* ---- */
export const EsquemaAviso = z.object({
  id: Texto,
  key: Texto,
  type: z.enum([
    "two_factor_missing",
    "instagram_token_expiring",
    "instagram_token_no_date",
    "server_offline",
    "jobs_failed",
    "mcp_admin_token_old",
    "mcp_admin_token_no_date",
    "mcp_rotation_unfinished",
    "inactivity_unnotified",
    "gateway_token_expiring",
    "gateway_token_expiring",
  ]),
  severity: z.enum(["info", "warn", "critical"]),
  data: z.record(z.string(), z.union([z.string(), z.number()])),
  created_at: Texto,
  seen: z.boolean(),
});
export const EsquemaAvisos = z.object({ items: z.array(EsquemaAviso), unseen: z.number().int() });
export const aAviso = (d: z.infer<typeof EsquemaAviso>): AvisoBuzon => ({
  id: d.id,
  clave: d.key,
  tipo: d.type,
  severidad: d.severity,
  datos: d.data,
  visto: d.seen,
});
/** Cuerpo de `notice.created` y `notice.updated`. */
export const EsquemaEventoAviso = z.object({ notice: EsquemaAviso });
/** Cuerpo de `notice.resolved`. */
export const EsquemaAvisoResuelto = z.object({ id: Texto, key: Texto });
/** Respuestas de `POST /notices/seen` y `POST /notices/:id/dismiss` (no hace falta leerlas, solo validarlas). */
export const EsquemaAvisosVistos = z.object({ marked: z.number().int() });
export const EsquemaAvisoDescartado = z.object({ dismissed: z.boolean() });

/* ------------------------------ acceso con proveedores (BE-15) ------------------------------ */
const ProveedorApi = z.enum(["google", "microsoft", "github"]);

/** `GET /auth/social/providers`: los proveedores que el servidor tiene activos. */
export const EsquemaProveedoresSociales = z.object({ providers: z.array(ProveedorApi) });
/** `POST /auth/social/start`: la dirección del proveedor a la que se lleva al navegador. */
export const EsquemaInicioSocial = z.object({ url: z.string().url() });
/** `GET /auth/social/identity`: lo que el proveedor demostró (para el registro). */
export const EsquemaIdentidadSocial = z.object({
  provider: ProveedorApi,
  email: z.string().nullable(),
  email_verified: z.boolean(),
});
/** `GET /me/linked-accounts`. */
export const EsquemaCuentasVinculadas = z.object({
  accounts: z.array(
    z.object({
      provider: ProveedorApi,
      email: z.string().nullable(),
      email_verified: z.boolean(),
      linked_at: z.string(),
      last_used_at: z.string().nullable(),
    }),
  ),
  has_password: z.boolean(),
  available: z.array(ProveedorApi),
});
export const aCuentasVinculadas = (
  d: z.infer<typeof EsquemaCuentasVinculadas>,
): CuentasVinculadas => ({
  cuentas: d.accounts.map((a) => ({
    proveedor: a.provider,
    correo: a.email,
    correoVerificado: a.email_verified,
    vinculadaEn: a.linked_at,
    ultimoUsoEn: a.last_used_at,
  })),
  tieneContrasena: d.has_password,
  disponibles: d.available,
});
