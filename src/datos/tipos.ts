/**
 * Data types the interface exchanges with "the server".
 * These shapes are defined with Zod schemas at the boundary. Today they are used by the sample
 * implementation (mock).
 */
import type { Idioma } from "@/lib/preferencias";

/** What the sign-up form sends. */
export interface SolicitudRegistro {
  /** Token of the invitation link (null if the person did not arrive from the link). */
  tokenInvitacion: string | null;
  /** Invitation code the owner delivered through another channel. */
  codigo: string;
  correo: string;
  clave: string;
  /** Declared date of birth (YYYY-MM-DD). */
  fechaNacimiento: string;
  /** Express declaration of being 18 or older. */
  declaraMayorEdad: boolean;
  /** Acceptance of terms and privacy policy. */
  aceptaTerminos: boolean;
  /** User name (the one visible in the panel). */
  nombreUsuario: string;
  /** Real full name (only for moderation). */
  nombreCompleto: string;
  /** Signed declaration that the email and full name are true and their own. */
  declaraIdentidad: boolean;
}

/**
 * Sign-up result. Invitation failures share ONE neutral message
 * ("invalid invitation or code") so as not to reveal what failed.
 */
export type ResultadoRegistro =
  | { ok: true }
  | { ok: false; motivo: "invitacion"; intentosRestantes: number | null }
  | { ok: false; motivo: "bloqueada" }
  | { ok: false; motivo: "menor" }
  | { ok: false; motivo: "datos" };

/** State of an account with a limited session: active, suspended or blocked. */
export type EstadoModeracion = "active" | "suspended" | "blocked";

/** The measure behind the state, as communicated to the person (DSA art. 17). The internal note NEVER reaches them. */
export interface MedidaComunicada {
  tipo: "suspend" | "block";
  /** General category (`security`, `third_data`…); `null` if not recorded. */
  categoria: string | null;
  /** The explanation the owner wrote. */
  explicacion: string | null;
  /** Date and time (ISO) of the decision. */
  decididaEn: string;
}

/** A statement the person already sent for the human review. */
export interface DeclaracionEnviada {
  id: string;
  texto: string;
  /** Date and time (ISO). */
  creadaEn: string;
}

/** What the person sees with the suspended or blocked account (`GET /account/status`). */
export interface EstadoCuentaSuspendida {
  estado: EstadoModeracion;
  /** Standing warnings (0–3). */
  avisos: number;
  /** `null` if the account is active. */
  medida: MedidaComunicada | null;
  declaraciones: DeclaracionEnviada[];
  /** Statements remain to be sent for this measure. */
  puedeDeclarar: boolean;
  maxDeclaraciones: number;
}

/**
 * User's statement for the human review. Text only: if they want to be contacted by
 * another means, they write it there and ask for it expressly (while the measure lasts they cannot change their contact details).
 */
export interface DeclaracionUsuario {
  texto: string;
}

/* ------------------------------------------------------------------ */
/* Session */
/* ------------------------------------------------------------------ */

/** Signed-in person (on the real server, defined by the account). */
export interface Usuario {
  correo: string;
  /** User name: the one shown in the sidebar (it is not the full name). */
  nombre: string;
  /** Id of the chosen predesigned avatar (see `lib/avatares.ts`) or `null` = initials. */
  avatar?: string | null;
  /**
   * `owner` = the owner (unique); `admin` = delegated administrator with the permissions
   * in `permisos`; `user` = regular user.
   */
  rol: RolUsuario;
  /** Standing administration permissions (only a delegated administrator carries them). */
  permisos: PermisoAdmin[];
  /** Exact moment (ISO) the delegated permissions expire; `null` = they do not expire or not a delegate. */
  permisosCaducanEn?: string | null;
}

/** Roles of an account. */
export type RolUsuario = "owner" | "admin" | "user";

/**
 * Permissions the owner can give a delegated administrator, by AREA and LEVEL:
 * users, moderation and invitations, each with "view only / invite only" and "manage". "Manage" includes
 * the level below. Never delegated: blocking and deleting accounts, changing administrator roles, inviting
 * administrators, seeing evasion data or touching other administrators (owner only).
 */
export type PermisoAdmin =
  | "users_view"
  | "users_manage"
  | "moderation_view"
  | "moderation_manage"
  | "invitations_send"
  | "invitations_manage";

/* ------------------------------------------------------------------ */
/* Users (owner only) */
/* ------------------------------------------------------------------ */

/**
 * Account as the owner sees it in "Users". For privacy it does NOT include what the person
 * does on the platform (publications, servers...): only who they are, their role and their last connection.
 */
export interface UsuarioListado {
  id: string;
  nombre: string;
  /** Declared real full name (only the owner sees it, for moderation); `null` if not given yet. */
  nombreCompleto?: string | null;
  correo: string;
  rol: RolUsuario;
  permisos: PermisoAdmin[];
  /** Exact moment (ISO, with time) the administrator role expires; null = does not expire. */
  caducaRol: string | null;
  /** Account state with respect to moderation: active, suspended or blocked. */
  estado: EstadoModeracion;
  /** Standing warnings (0–3). */
  avisos: number;
  /** Date and time (ISO) of the last connection; `null` if they never signed in. */
  ultimaConexion: string | null;
  /** Sign-up date (YYYY-MM-DD). */
  alta: string;
  /** Two-step verification enabled (mandatory to be an administrator). */
  tiene2FA: boolean;
  /** How they have it: authenticator app (`totp`, strong factor) or email code (`email`); `null` if they do not have it. */
  metodo2FA: "totp" | "email" | null;
  /**
   * (moderation: detail omitted in the public copy)
   * that of a penalised account. Only a notice for the owner; it never limits anything.
   */
  senalesPendientes: number;
}

/** The four measures the owner can apply to an account. */
export type TipoMedida = "suspend" | "reactivate" | "block" | "delete";

/** Reasons (closed list) to keep a measure as evidence; only `other` asks for a note. */
export const MOTIVOS_CONSERVACION = [
  "possible_crime",
  "legal_request",
  "court_order",
  "ongoing_investigation",
  "other",
] as const;
export type MotivoConservacion = (typeof MOTIVOS_CONSERVACION)[number];

/** A line of an account's measures history (append-only on the server). */
export interface MedidaHistorial {
  id: string;
  tipo: TipoMedida;
  categoria: string | null;
  /** What the person saw. */
  explicacion: string | null;
  /** The owner's internal note: the person never sees it. */
  notaInterna: string | null;
  de: EstadoModeracion;
  a: EstadoModeracion | null;
  avisos: number;
  creadaEn: string;
  /** Marked as evidence: neither it nor that account's history is purged 12 months after the lifting. */
  conservar: { motivo: MotivoConservacion; nota: string | null; desde: string | null } | null;
}

/** What the person wrote from their suspended or blocked account, for the human review. */
export interface DeclaracionRecibida {
  id: string;
  /** The measure it replies to. */
  medida: string;
  texto: string;
  creadaEn: string;
}

/** (moderation: detail omitted in the public copy) */
export interface SenalEvasion {
  id: string;
  /** (moderation: detail omitted in the public copy) */
  nivel: "exact" | "network";
  /** When it was detected: on signing up or in their first sign-ins. */
  momento: "register" | "login";
  /** The penalised account's measure that originated the signal, and who it was. */
  medida: string;
  tipoMedida: TipoMedida;
  cuentaOrigen: string;
  /** Hours between the penalised account's measure and this account's sign-up (negative = it already existed); `null` = not recorded. */
  horasTrasMedida: number | null;
  creadaEn: string;
  /** Date and time (ISO) when the owner marked it as reviewed; `null` = pending. */
  revisadaEn: string | null;
}

/** A line of an account's activity log (ONLY the owner sees it). */
export interface EntradaRegistro {
  id: string;
  /** Date and time (ISO). */
  en: string;
  /** Stable action code (`acceso.login_fallido`, `password.cambiar`…). */
  accion: string;
  /** Who did it: the person themself, the owner, the system, an unknown person (sign-in attempts) or another. */
  actor: "self" | "owner" | "system" | "unknown" | "other";
  ip: string | null;
  servidor: string | null;
  referencia: string | null;
  detalles: Record<string, unknown> | null;
}

/** An account's profile: the list entry plus its measures history and statements. */
export interface FichaUsuario extends UsuarioListado {
  /** It is the owner's own account: no measures are offered on themself. */
  esUno: boolean;
  /**
   * Can the viewer (owner or delegate) suspend, reactivate or reset the 2FA of this account? A delegate cannot
   * with other administrators nor the owner. Only so as not to offer what the server would reject.
   */
  gestionable: boolean;
  /** Date and time (ISO) when the 12-month inactivity notice was delivered; `null` = none. */
  avisoInactividadEn: string | null;
  medidas: MedidaHistorial[];
  declaraciones: DeclaracionRecibida[];
  /** (moderation: detail omitted in the public copy) */
  senales: SenalEvasion[];
  /**
   * Leads to decide whether the signal is real, without new data: how many different penalised accounts
   * match (several = probably a shared network) and whether you invited them (`null` = no invitation). `null` = no signals.
   */
  contextoSenales: { origenesDistintos: number; invitadaPorMi: boolean | null } | null;
}

/**
 * A measure on an account. `clave` is the owner's password: it is re-confirmed with EACH measure (there is no 2FA
 * code: the owner's account already requires it to sign in). `confirmarCorreo` only on block and delete.
 */
export type SolicitudMedida =
  | { tipo: "suspend"; categoria: string; explicacion: string; nota?: string; clave: string }
  | {
      tipo: "block";
      categoria: string;
      explicacion: string;
      confirmarCorreo: string;
      nota?: string;
      clave: string;
    }
  | {
      tipo: "reactivate";
      resultado: "clear" | "warn";
      explicacion: string;
      nota?: string;
      clave: string;
    }
  | { tipo: "delete"; categoria: string; confirmarCorreo: string; nota?: string; clave: string };

/** Result of a measure. `servidoresPendientes` > 0: the MCP has not yet confirmed the pause (it retries by itself). */
export interface ResultadoMedida {
  estado: EstadoModeracion | "deleted";
  avisos: number;
  servidoresPendientes: number;
  /** Did the notice email reach the person? `false`: they will see it on signing in (no email provider or a failure). */
  personaAvisada: boolean;
}

/* ------------------------------------------------------------------ */
/* Contact with technical support */
/* ------------------------------------------------------------------ */

export type TipoContacto = "doubt" | "problem" | "suggestion";

/** Message to technical support. Anybody can write, with or without an account. */
export interface SolicitudContacto {
  tipo: TipoContacto;
  asunto: string;
  mensaje: string;
  /** Email to reply to (mandatory: otherwise it cannot be answered). */
  correo: string;
  /** Anti-spam honeypot field (people do not see it; robots do fill it in). */
  web: string;
  /** Screen language: the email acknowledgement arrives in it (default, Spanish). */
  idioma?: "es" | "en";
}

/** Acknowledgement of receipt of a support message. */
export interface AcuseContacto {
  referencia: string;
  recibidoEn: string;
}

/* ------------------------------------------------------------------ */
/* Third-party reports (DSA art. 16) */
/* ------------------------------------------------------------------ */

/**
 * Notice of unlawful content sent by ANY person, without signing in. It gathers what the
 * DSA notification mechanism (art. 16) asks for: what content it is, where it is, why it is unlawful,
 * name and email of the reporter (mandatory except for child sexual abuse, DSA art. 16.2.c) and a good-faith declaration.
 */
export interface SolicitudDenuncia {
  /** What content it is (brief description). */
  contenido: string;
  /** Where it is: link or exact identifier. */
  ubicacion: string;
  /** Why it is unlawful. */
  motivo: string;
  /** Reporter's name (mandatory except `abusoInfantil`, DSA art. 16.2.c). */
  nombre: string;
  /** Reporter's email (mandatory except `abusoInfantil`): it receives the acknowledgement and the decision. */
  correo: string;
  /** Good-faith declaration: the information is accurate and complete (DSA art. 16.2.d). */
  buenaFe: boolean;
  /**
   * The notice concerns child sexual abuse (offences of arts. 3 to 7 of Directive
   * 2011/93/EU): only in that case may name and email be omitted (DSA art. 16.2.c).
   */
  abusoInfantil: boolean;
  /** Anti-spam honeypot field: people neither see nor fill it; robots do. */
  web: string;
  /** Screen language: the email acknowledgement arrives in it (default, Spanish). */
  idioma?: "es" | "en";
}

/** State of a report in the owner's inbox: received → under review → resolved or rejected (final). */
export type EstadoDenuncia = "received" | "under_review" | "resolved" | "rejected";

/** A received report, as the owner sees it (DSA art. 16). */
export interface DenunciaRecibida {
  id: string;
  referencia: string;
  contenido: string;
  ubicacion: string;
  motivo: string;
  /** The reporter: null only in child-sexual-abuse notices. */
  nombre: string | null;
  correo: string | null;
  /**
   * Did they leave a way to receive the reply? A delegate sees neither name nor email (personal data: owner
   * only), but does see whether the reply will reach them.
   */
  contestable: boolean;
  abusoInfantil: boolean;
  estado: EstadoDenuncia;
  recibidaEn: string;
  decididaEn: string | null;
  /** Reasoned decision communicated to the reporter (mandatory on closing). */
  decision: string | null;
}

/** Result of deciding: the updated report and whether the notice to the reporter actually went out by email. */
export interface ResultadoDecisionDenuncia {
  denuncia: DenunciaRecibida;
  avisado: boolean;
}

/** Acknowledgement of receipt of a report. */
export interface AcuseDenuncia {
  /** Reference so the reporter can quote it (e.g. DEN-7K4Q9M). */
  referencia: string;
  /** Date and time of receipt (ISO). */
  recibidaEn: string;
}

/* ------------------------------------------------------------------ */
/* My account and Privacy and data */
/* ------------------------------------------------------------------ */

/** The person's open session on a device. */
export interface SesionAbierta {
  id: string;
  dispositivo: string;
  /** Last activity (ISO). */
  ultimaActividad: string;
  /** true = the one in use right now. */
  actual: boolean;
}

/** Passwordless access key (WebAuthn). */
export interface Passkey {
  id: string;
  nombre: string;
  creada: string;
}

/** State of the account of the person holding the open session. */
export interface EstadoCuenta {
  /** User name (visible in the panel). */
  nombre: string;
  /** Real full name, only for moderation (shown to nobody but the owner). `null` = not given yet. */
  nombreCompleto: string | null;
  /** Date (YYYY-MM-DD) when they declared the full name true, or `""`. */
  nombreDeclaradoEl: string;
  /** Id of the predesigned avatar or `null` (initials). */
  avatar: string | null;
  correo: string;
  /** New email pending confirmation (confirmed with a link sent to it), or null. */
  correoPendiente: string | null;
  /** Optional recovery email and whether it is already confirmed with its link (an unconfirmed one is not used). */
  correoRecuperacion: string | null;
  correoRecuperacionVerificado: boolean;
  /** Have they already confirmed their email with the link sent to them? (if not, resending is offered) */
  correoVerificado: boolean;
  /** Date (YYYY-MM-DD) when they declared being of age (kept as a record). */
  edadDeclaradaEl: string;
  dosFactores: boolean;
  /** How they have it (`null` if they do not). The email factor is NOT valid for sensitive actions. */
  metodoDosFactores: MetodoDosFactores | null;
  passkeys: Passkey[];
  sesiones: SesionAbierta[];
  /** Date (YYYY-MM-DD) when the account will be deleted if the deletion is not cancelled, or null. */
  bajaProgramadaPara: string | null;
  /** The deletion was scheduled by the system for 12 months of inactivity (the person did not ask for it). */
  bajaPorInactividad: boolean;
}

/** Profile changes (all optional; at least one). */
export interface CambiosPerfil {
  /** User name (the visible one). */
  nombre?: string;
  /** Real full name (moderation only). Requires `declaraIdentidad: true`. */
  nombreCompleto?: string;
  declaraIdentidad?: boolean;
  /** Id of the predesigned avatar, or `null` to go back to initials. */
  avatar?: string | null;
}

/** What the server shows when starting to enable two-step verification. */
export interface InicioDosFactores {
  /** Key entered (or scanned as a QR) in the authenticator app. */
  secreto: string;
  /** `otpauth://` address drawn as a QR code (same key as `secreto`). */
  uriOtpauth?: string;
}

/* ------------------------------------------------------------------ */
/* Moderation */
/* ------------------------------------------------------------------ */

export type SeveridadCaso = "critical" | "grave" | "light";
export type CategoriaCaso = "thirdPartyData" | "phishing" | "spam";
/** `open` = pending review · `statement` = with user statement · `done` = resolved. */
export type EstadoCaso = "open" | "statement" | "done";
/** Decisions of the human review: false positive, reactivate with a warning or block. */
export type DecisionCaso = "reactivate_clear" | "reactivate_warn" | "block";

/**
 * Moderation case: an automatic detection that suspended the account temporarily and awaits
 * a person's review. For minimisation it only stores a minimal EXCERPT (and only in
 * serious or critical cases), never the full content.
 */
export interface CasoModeracion {
  id: string;
  /** Email of the affected account. */
  usuario: string;
  categoria: CategoriaCaso;
  severidad: SeveridadCaso;
  /** When it was detected (ISO). */
  detectado: string;
  /** Until when it must be reviewed (ISO): critical 24 h, the rest 3 working days. */
  vence: string;
  /** Rule that fired and its version. */
  regla: string;
  /** Warnings the account already has (0–3). */
  avisos: number;
  extracto: string | null;
  /** What the affected person wrote, if they already sent their statement. */
  declaracion: string | null;
  estado: EstadoCaso;
  decision?: DecisionCaso;
}

/* ------------------------------------------------------------------ */
/* Invitations */
/* ------------------------------------------------------------------ */

export type EstadoInvitacion = "pending" | "used" | "expired" | "revoked";

/** Sign-up invitation. The code is NEVER part of it: it is only seen on creating or regenerating. */
export interface Invitacion {
  id: string;
  correo: string;
  nota: string;
  estado: EstadoInvitacion;
  /** Date (YYYY-MM-DD) when the link and the code to sign up expire. */
  caduca: string;
  /** Times the link was sent (maximum 3). */
  envios: number;
  /** Type of account it will have on signing up; the permission takes effect on enabling 2FA. */
  rol: "user" | "admin";
  permisos: PermisoAdmin[];
  /** Exact moment (ISO, with time) the administrator role expires; null = does not expire. */
  caducaRol: string | null;
}

/** Invitation list with the beta caps. */
export interface ListaInvitaciones {
  invitaciones: Invitacion[];
  usuariosActivos: number;
}

/** What the owner fills in when inviting. */
export interface SolicitudInvitacion {
  correo: string;
  nota: string;
  /** Days of validity of the link and code: from 1 to 7. */
  dias: number;
  rol: "user" | "admin";
  permisos: PermisoAdmin[];
  caducaRol: string | null;
}

/** Result of creating or regenerating: the invitation and its code (shown ONLY once). */
export interface InvitacionConCodigo {
  invitacion: Invitacion;
  codigo: string;
  /**
   * Sign-up link, ONLY if the email could not be delivered (the server has no email provider yet):
   * the owner must get it to the person through another channel. `null` = the server already sent it by email.
   */
  enlace: string | null;
}

/** Result of resending the link (the token is new and the previous stops working). */
export interface ResultadoReenvio {
  invitacion: Invitacion;
  /** As in `InvitacionConCodigo`: only if the email could not be delivered. */
  enlace: string | null;
}

/** Role change requested by the owner. */
export interface CambioRol {
  rol: "user" | "admin";
  /** Only for `admin`: at least one. */
  permisos: PermisoAdmin[];
  /** Only for `admin`: exact moment (ISO, with time) of expiry, or null for no expiry. */
  caduca: string | null;
  /** The owner's password: the server asks for it again for each permission change (it is spent). */
  clave: string;
}

/* ------------------------------------------------------------------ */
/* Approval inbox */
/* ------------------------------------------------------------------ */

/** States of a publication (the same ones as the MCP server). */
export type EstadoPublicacion =
  "pending_approval" | "rejected" | "pending" | "processing" | "published" | "failed";

export type TipoMedio = "IMAGE" | "REELS" | "STORIES";

/** Fields a person can edit before approving. */
export type CampoEditable = "texto" | "textoAlt" | "publicarEn";

/** A human edit: who, when, which field and its previous and later value. */
export interface EdicionPublicacion {
  cuando: string;
  quien: string;
  campo: CampoEditable;
  de: string | null;
  a: string | null;
}

/** A publication proposed by the agent (what the inbox shows). */
/** Result of the file inspection by the MCP server. */
export interface ComprobacionMedio {
  /** Will Instagram accept it? If false, it cannot be approved. */
  ok: boolean;
  problemas: { codigo: string; mensaje: string }[];
  avisos: { codigo: string; mensaje: string }[];
  /** What was measured: size_mb, width, height, aspect, duration_s, fps, video_codec, audio_codec… */
  medidas: Record<string, string | number | boolean>;
  /** What Instagram requires and the server cannot check without decoding the video. */
  sinVerificar: string[];
  comprobadoEn: string;
}

/** Module of a multipurpose server that generated the proposal (Instagram is the classic one). */
export type ModuloCola = "instagram" | "webhook" | "email";

/**
 * What is specific to a proposal that is NOT Instagram (read-only: to change anything it is rejected and the agent
 * proposes another). Of an email the content is never stored after sending (`contenidoBorrado`).
 */
export interface DatosModulo {
  /** Webhook: event name and payload (JSON already serialised, for display only). */
  evento?: string;
  carga?: string;
  /** Email: subject, text, recipients (may come as a number if the server hides them). */
  para?: string[];
  asunto?: string;
  cuerpo?: string;
  numDestinatarios?: number;
  contenidoBorrado?: boolean;
  /** Result of the send (HTTP code, identifier…), as returned by the module. */
  resultado?: Record<string, string | number | boolean | null>;
}

export interface Publicacion {
  id: string;
  /** Source module. Absent = Instagram (classic queue server). */
  modulo?: ModuloCola;
  /** Module data when it is not Instagram. */
  datosModulo?: DatosModulo;
  /** Reason explained by the server (why it was rejected, expired or failed) in the person's language. */
  motivoServidor?: { codigo: string; texto: string };
  estado: EstadoPublicacion;
  /** Increases with each change; sent on edit/approve to detect conflicts (If-Match). */
  version: number;
  creadaEn: string;
  actualizadaEn: string;
  /** Publication instant (ISO UTC). */
  publicarEn: string;
  creadaPor: string;
  /** Name of the source MCP server (history column). */
  servidor: string;
  /**
   * Identifier of the source MCP server. It tells which server each publication belongs to
   * (names can repeat). Optional: in old sample data it may be missing.
   */
  servidorId?: string;
  medio: { tipo: TipoMedio; url: string };
  /** Reels only: will it also show in the profile feed? Absent = the agent did not say (Instagram decides). */
  enFeed?: boolean;
  /** File inspection done by the server on proposing (absent in old proposals). */
  comprobacionMedio?: ComprobacionMedio;
  texto?: string;
  textoAlt?: string;
  aprobadaPor?: string;
  rechazadaPor?: string;
  rechazoMotivo?: string;
  ediciones: EdicionPublicacion[];
  /** Error message if the publication failed. */
  error?: string;
  /**
   * If it is in the TRASH: since when (ISO) and in what state it was. A publication in the trash
   * is not published, does not count in the counters and can only be restored or deleted for good.
   */
  enPapelera?: { desde: string; estadoAnterior: EstadoPublicacion };
  /** Sample source only: index of the thumbnail's colour (the real media is referenced by URL). */
  muestraColor?: number;
}

/** Changes that can be requested on a publication pending approval. */
export interface CambiosPublicacion {
  /** "" removes the text. */
  texto?: string;
  /** "" removes the alternative text. */
  textoAlt?: string;
  /** ISO instant (UTC). */
  publicarEn?: string;
}

/** Real-time event (the real server sends them over SSE). */
export interface EventoBandeja {
  tipo: "job.created" | "job.updated" | "job.status_changed" | "job.deleted";
  publicacion: Publicacion;
}

/** General notices shown above the inbox. */
export interface AvisosBandeja {
  /** Days left on the Instagram token (null if unknown). */
  tokenCaducaEnDias: number | null;
  /** Some server with a queue has no token issue date recorded: expiry cannot be warned about. */
  tokenSinFecha: boolean;
}

/* ------------------------------------------------------------------ */
/* Notice inbox */
/* ------------------------------------------------------------------ */

/** Stable notice type: the interface chooses the text (and translates it) from this type; the server sends no phrases. */
export type TipoAviso =
  | "two_factor_missing"
  | "instagram_token_expiring"
  | "instagram_token_no_date"
  | "server_offline"
  | "jobs_failed"
  | "mcp_admin_token_old"
  | "mcp_admin_token_no_date"
  | "mcp_rotation_unfinished"
  | "inactivity_unnotified"
  | "gateway_token_expiring";

/** An inbox notice as the interface sees it. `datos` only carries what the text needs (no secrets). */
export interface AvisoBuzon {
  id: string;
  /** Identifier of the condition (unique per person while active). */
  clave: string;
  tipo: TipoAviso;
  severidad: "info" | "warn" | "critical";
  datos: Record<string, string | number>;
  /** `true` if the person already opened the inbox with this notice inside. */
  visto: boolean;
}

/** Real-time inbox changes (over the events channel). */
export type EventoAvisos =
  { tipo: "creado" | "actualizado"; aviso: AvisoBuzon } | { tipo: "resuelto"; id: string };

/* ------------------------------------------------------------------ */
/* MCP servers, catalogue and gateway tokens */
/* ------------------------------------------------------------------ */

/** A text with one version per language (data coming from the server, e.g. the catalogue). */
export type TextoLocalizado = Record<"es" | "en", string>;

/** Who operates the server: the owner (platform) or a third party the user adds. */
export type OrigenServidor = "platform" | "external";

/** Server type: with an approval inbox or generic. */
export type TipoServidor = "generic" | "approval-queue" | "multipurpose";

/** MCP transport of the server: the old SSE or Streamable HTTP. */
export type TransporteServidor = "sse" | "streamable-http";

import type { CategoriaServidor } from "@/lib/categoriasServidor";
export type { CategoriaServidor };

/** Record that the user declared trusting an external server. */
export interface DeclaracionConfianza {
  aceptadaEn: string;
  /** Domain of the server they declared trusting. */
  host: string;
  /** Version of the declaration text they accepted. */
  version: string;
}

/**
 * A signed trust declaration: one for each registration or re-confirmation. The register is append-only:
 * if the server is removed, the declaration remains and gets `revocadaEn`.
 */
export interface DeclaracionFirmada {
  id: string;
  /** Position in the person's record (1, 2, 3…). */
  secuencia: number;
  servidorId: string;
  /** Name the server had when signed. */
  servidorNombre: string;
  host: string;
  url: string;
  /** `<version>/<language>` of the text that was accepted. */
  textoVersion: string;
  motivo: "alta" | "reconfirmacion";
  aceptadaEn: string;
  /** When the server was removed (`null` = still in force). */
  revocadaEn: string | null;
}

/** An external server as seen by the owner (of any person). */
export interface ExternoDePlataforma {
  id: string;
  nombre: string;
  slug: string;
  host: string;
  propietarioCorreo: string;
  conectado: boolean;
  estado: "online" | "offline";
  herramientas: number | null;
  requiereReconfirmacion: boolean;
  /** The owner disabled it for everybody. */
  desactivadoPorTitular: boolean;
  /** Its domain is on the block list. */
  hostBloqueado: boolean;
  creadoEn: string;
}

/** A domain blocked by the owner (it also blocks its subdomains). */
export interface HostBloqueado {
  host: string;
  motivo: string;
  creadoEn: string;
}

/** An MCP server registered on the account. */
/** A configuration field of a multipurpose-server module. A secret NEVER carries a value: only `guardado`. */
export interface CampoModulo {
  nombre: string;
  tipo: "texto" | "url" | "booleano" | "numero";
  secreto: boolean;
  obligatorio: boolean;
  max: number | null;
  etiqueta: string;
  /** `url` only: if present, only that domain is accepted. */
  hostPermitido: string | null;
  /** Channel the field belongs to (e.g. Telegram / ntfy); `null` = always shown. Groups are alternatives. */
  grupo: { id: string; etiqueta: string } | null;
  /** Help next to the field (e.g. "Detect my chat"): a button that fills in the field; `null` = none. */
  accion: { id: string; etiqueta: string } | null;
  /** Secrets only: one is already stored (to change it another is sent; to keep it, nothing is sent). */
  guardado: boolean;
  /** Non-secrets only: current value (`null` = no value). */
  valor: string | number | boolean | null;
}

/** A multipurpose-server module (Instagram, webhook, notices…) with its schema and state. */
export interface ModuloServidor {
  id: string;
  nombre: string;
  descripcion: string;
  activado: boolean;
  herramientas: { nombre: string; descripcion: string }[];
  campos: CampoModulo[];
  /** Module action buttons (e.g. "Send test notice"); they only make sense with the module active. */
  botones: { id: string; etiqueta: string }[];
}

/** What is sent when saving a module: `{ field: value }`. A secret that is not sent is kept. */
export type ValoresModulo = Record<string, string | number | boolean>;

export interface ServidorMcp {
  id: string;
  nombre: string;
  /** Part of the gateway address: /mcp/<slug>. */
  slug: string;
  origen: OrigenServidor;
  tipo: TipoServidor;
  transporte: TransporteServidor;
  /** Result of the last check. It is not the same as being DISCONNECTED (`conectado: false`). */
  estado: "online" | "offline";
  /** Since when it has been continuously offline (ISO); `null`/absent if online. */
  caidoDesde?: string | null;
  /** Category: decides which section it appears in. */
  categoria: CategoriaServidor;
  /** `false` = disconnected by the person (temporary): the gateway rejects it and it is not checked. */
  conectado: boolean;
  /** Increases with each edit (optimistic concurrency, `If-Match`). */
  version: number;
  /** Version the server said it had in its manifest and contract version (informative). */
  versionServidor?: string;
  versionContrato?: string;
  /** Only on servers with a queue: date (YYYY-MM-DD) the Instagram token was issued (`null` = not noted). */
  tokenEmitidoEn?: string | null;
  /** Days left on that token (`null` = unknown because the date is missing). */
  tokenDiasRestantes?: number | null;
  /** Days that token is valid from issue ("valid for"; default 60). */
  tokenValidoDias?: number;
  /** How many days ahead it warns that it expires (3, 7, 14 or 30); `null` = no warning. */
  tokenAvisoDias?: number | null;
  /** Number of tools it advertises (null if unknown, e.g. offline). */
  herramientas: number | null;
  ultimaComprobacion: string;
  /** External ones only: the declaration signed when adding them. */
  declaracion?: DeclaracionConfianza;
  /** External ones only: what was signed (tools) changed and it cannot be used until re-confirmed. */
  requiereReconfirmacion?: boolean;
  /** External ones only: the owner disabled it for everybody (it cannot be used). */
  desactivadoPorTitular?: boolean;
  /** External ones only: its domain is blocked by the owner (it cannot be used). */
  hostBloqueado?: boolean;
}

/** What an external server changed since it was signed (tool NAMES only: the rest is a third party's text). */
export interface CambiosServidor {
  requiere: boolean;
  /** Address it connects to (to show it again when signing). */
  host: string;
  url: string;
  herramientas: number;
  anadidas: string[];
  quitadas: string[];
  modificadas: string[];
}

/** Re-confirm: the password (re-authentication) and the language in which the declaration text was shown. */
export interface SolicitudReconfirmar {
  clave: string;
  idioma: Idioma;
}

/** An entry of the gateway activity on a server ("Activity" tab). */
export interface EntradaActividad {
  id: string;
  /** When it happened (ISO). */
  cuando: string;
  /** Token it was done with (identifier and name as it was then). */
  tokenId: string | null;
  tokenNombre: string | null;
  /** What was done: `tools/list`, `tools/call`, `limitado` or `acceso`. */
  accion: string;
  herramienta: string | null;
  /** Result: `ok`, `error`, `denegado` or `limitado`. */
  resultado: string;
  duracionMs: number | null;
  codigo: string | null;
}
/** A page of activity; `siguiente` is the opaque cursor of the next one (null if there is no more). */
export interface PaginaActividad {
  items: EntradaActividad[];
  siguiente: string | null;
}
/** A server inside its menu section (server selector). */
export interface ServidorDeSeccion {
  id: string;
  nombre: string;
  slug: string;
  origen: OrigenServidor;
  tipo: TipoServidor;
  estado: "online" | "offline";
  /** Since when it has been continuously offline (ISO); `null`/absent if online. */
  caidoDesde?: string | null;
  /** Publications pending approval (servers with a queue only); `null` = unknown or not applicable. */
  pendientes: number | null;
}
/** A daily-use menu section: it exists only if there are connected servers of that category. */
export interface SeccionServidores {
  categoria: CategoriaServidor;
  /** Sum of the category's pending; `null` if no server in it has a counter. */
  pendientes: number | null;
  servidores: ServidorDeSeccion[];
}
/** Counters of ONE server's approval queue ("Inbox" tab). */
export interface ResumenCola {
  pendientes: number;
  enCola: number;
  publicadas: number;
  rechazadas: number;
  conError: number;
  papelera: number;
  /** Next scheduled publication (ISO) or null. */
  proximaPublicacion: string | null;
}

/** Rotation of an own server's encrypted credentials ("Settings" tab). At least one token. */
export interface SolicitudRotarCredenciales {
  tokenAdmin?: string;
  tokenMcp?: string;
  /** The person's password (recent re-authentication). */
  clave: string;
}

/** What would happen on DELETING a server (first confirmation window). */
export interface ImpactoEliminarServidor {
  /** Publications pending approval (`null` = the server does not respond and it is unknown). */
  pendientes: number | null;
  /** Approved publications queued or being published (`null` = unknown). */
  enCola: number | null;
  /** Gateway tokens that would be REVOKED (their scope was only this server). */
  tokensRevocados: { id: string; nombre: string }[];
  /** Gateway tokens that would lose this server from their scope (they had several). */
  tokensRecortados: { id: string; nombre: string }[];
}

/** Result of deleting a server. */
export interface ResultadoEliminarServidor {
  tokensRevocados: number;
  tokensRecortados: number;
}

/** A tool an MCP server advertises (written by the server: not translated). */
export interface HerramientaMcp {
  nombre: string;
  descripcion: string;
  /** May agents use it? (the server's per-tool permissions). `false` = blocked. */
  permitida: boolean;
  /** JSON schema of the arguments. */
  esquema: Record<string, unknown>;
}

/** Data to add an external server. */
export interface SolicitudServidor {
  nombre: string;
  /** HTTPS address of the server. */
  url: string;
  /** Token the panel authenticates with to that server (stored encrypted). */
  token: string;
  /** The trust declaration: ticked checkbox and re-authentication password. */
  confianza: {
    aceptada: boolean;
    clave: string;
    /** Language in which the declaration text was shown (THAT text is signed). */
    idioma: Idioma;
  };
}

/** Registering an OWN platform server (the owner's): internal addresses and tokens (stored encrypted). */
export interface SolicitudServidorPropio {
  nombre: string;
  /** Internal address of the administration API, e.g. `http://mcp-instagram:3001`. */
  urlAdmin: string;
  /** The server's `ADMIN_TOKEN` (minimum 32 characters). */
  tokenAdmin: string;
  /** Internal address of the MCP itself (the agents' one) and its `MCP_AUTH_TOKEN`: they go together or neither goes. */
  urlMcp?: string;
  tokenMcp?: string;
  /** Short address (`/mcp/<slug>`); if not given, it comes from the name. */
  slug?: string;
  categoria: CategoriaServidor;
  /** Date (YYYY-MM-DD) the Instagram token was issued, if known. */
  tokenEmitidoEn?: string;
  /** "Valid for" (days) and expiry-warning lead time (`null`/absent = no warning). */
  tokenValidoDias?: number;
  tokenAvisoDias?: number | null;
  /** The person's password: asked again before registering (recent re-authentication). */
  clave: string;
}

/** A gateway token: the credential Claude Code uses to reach the servers through the panel. */
export interface TokenGateway {
  id: string;
  nombre: string;
  /** Names of the servers it gives access to, or "all" for all. */
  alcance: string[] | "all";
  creadoEn: string;
  ultimoUso: string | null;
  /** When it expires; `null` = does not expire. */
  caducaEn: string | null;
  /** How many days ahead it warns that it expires (3, 7, 14 or 30); `null` = no warning. */
  avisoDias: number | null;
  estado: "active" | "revoked" | "expired";
}

/** Permissions an application (e.g. ChatGPT) can ask for on a server: read, or propose publications. */
export type AlcanceOauth = "mcp:read" | "mcp:propose";

/** A tool shown on the consent screen. */
export interface HerramientaConsentimiento {
  nombre: string;
  descripcion: string;
  /** `true` = query only (comes with the "Read" permission); `false` = acts or proposes ("Propose" permission). */
  soloLectura: boolean;
}

/** What a server grants, grouped: a module of the multipurpose one (Instagram, email…) or a single group. */
export interface GrupoConsentimiento {
  id: string;
  /** Empty = "other tools" (they belong to no active module). */
  nombre: string;
  herramientas: HerramientaConsentimiento[];
}

/** What an application asks for when connecting (consent screen): who, to which server and with what permissions. */
export interface ConsentimientoOauth {
  aplicacion: { nombre: string; dominio: string };
  servidor: {
    id: string;
    nombre: string;
    slug: string;
    /** `external` = a third party's: the descriptions of its tools are written by them. */
    origen: "platform" | "external";
    host: string | null;
    /** `true` = what the agent proposes stays in the inbox until the person approves it. */
    conCola: boolean;
    /** What the agent will really be able to use on THIS server; `null` = could not be queried now (neutral texts). */
    grupos: GrupoConsentimiento[] | null;
  };
  alcances: AlcanceOauth[];
  /** `false` = the person has no strong 2FA: they cannot accept (same as when creating a token). */
  dosFactoresOk: boolean;
}

/** An OAuth connection: an application the person gave access to ONE server. */
export interface ConexionOauth {
  id: string;
  aplicacion: string;
  dominio: string;
  servidorNombre: string;
  alcances: string[];
  creadaEn: string;
  ultimoUso: string | null;
  /** `null` = alive. */
  revocadaEn: string | null;
}

/** Warning lead times offered (days before expiry): 3, 7, 14 or 30 (a month). */
export const ANTELACIONES_AVISO = [3, 7, 14, 30] as const;
/** Default lead time the interface proposes when ticking "warn me". */
export const ANTELACION_AVISO_DEFECTO = 7;
/** "Valid for" options of the Instagram token (days); besides "custom". */
export const VIGENCIAS_INSTAGRAM = [30, 60, 90, 180] as const;
/** Default "valid for" of the Instagram token (Instagram gives about 2 months). */
export const VIGENCIA_INSTAGRAM_DEFECTO = 60;
/** Expiry options of a gateway token (days), besides "does not expire" and "custom". */
export const VIGENCIAS_GATEWAY = [30, 90, 180, 365] as const;
/** Maximum days accepted in a custom expiry. */
export const MAX_VIGENCIA_DIAS = 3650;

/** Expiry of a gateway token on creation. */
export interface CaducidadNuevoToken {
  /** Days it is valid; `null` = does not expire. */
  dias: number | null;
  /** Warning lead time (3, 7, 14 or 30); `null` = no warning. */
  avisoDias: number | null;
}

/** Expiry of a server's Instagram token (only what changes is sent). */
export interface CaducidadInstagram {
  emitidoEn?: string | null;
  validoDias?: number;
  avisoDias?: number | null;
}

/** Result of creating a token: the full value is ONLY returned this time (only its fingerprint stays in the DB). */
export interface TokenCreado {
  token: string;
  registro: TokenGateway;
}

/** A platform server offered in the catalogue. */
export interface ElementoCatalogo {
  id: string;
  nombre: string;
  descripcion: TextoLocalizado;
  activado: boolean;
  /** Multipurpose server: configured by modules. */
  configurable?: boolean;
  /** Sample only: the real server does not exist yet (future project). */
  ejemplo?: boolean;
}

/** Catalogue section: groups servers by task. */
export interface SeccionCatalogo {
  id: string;
  titulo: TextoLocalizado;
  servidores: ElementoCatalogo[];
}

/* ------------------------------------------------------------------ */
/* The person's settings */
/* ------------------------------------------------------------------ */

/** Periods the person can choose for the automatic deletion of their trash. */
export const DIAS_PAPELERA = [7, 14, 30, 60, 90] as const;
export type DiasPapelera = (typeof DIAS_PAPELERA)[number];
/** Default period. There is no "never" option: data is not kept indefinitely (GDPR art. 5.1.e). */
export const DIAS_PAPELERA_DEFECTO: DiasPapelera = 30;

/**
 * Actions that ask for a second confirmation and that the person can stop confirming
 * (checkbox "Do not show this window again"). Actions that CANNOT be undone (delete
 * for good, empty the trash, delete the account, change an administrator role) always
 * ask for confirmation and are not in this list.
 */
export const CLAVES_CONFIRMACION = [
  "revocarToken",
  "revocarInvitacion",
  "enviarAPapelera",
  "desconectarServidor",
] as const;
export type ClaveConfirmacion = (typeof CLAVES_CONFIRMACION)[number];
/** `true` = ask for confirmation (default for all). */
export type Confirmaciones = Record<ClaveConfirmacion, boolean>;

/** Which token-expiry alerts the account has enabled (off by default; they switch on by themselves when asking "warn me"). */
export interface AlertasToken {
  instagram: boolean;
  gateway: boolean;
}

/** When the "a publication or send failed" email arrives. */
export const MODOS_CORREO_FALLO = ["instant", "off"] as const;
export type ModoCorreoFallo = (typeof MODOS_CORREO_FALLO)[number];

/** All the inbox notice types (the mutable ones). */
/** (Token-expiry ones are not muted here: they are governed by the token alerts.) */
export const TIPOS_AVISO: readonly TipoAviso[] = [
  "two_factor_missing",
  "server_offline",
  "jobs_failed",
  "mcp_admin_token_old",
  "mcp_admin_token_no_date",
  "mcp_rotation_unfinished",
  "inactivity_unnotified",
];
/** Those that only appear to the OWNER (who administers the multipurpose service and the accounts). */
export const TIPOS_AVISO_TITULAR: readonly TipoAviso[] = [
  "mcp_admin_token_old",
  "mcp_admin_token_no_date",
  "mcp_rotation_unfinished",
  "inactivity_unnotified",
];

/** Notice preferences (Preferences → Notices). Critical things are always seen, even if their type is muted. */
export interface PreferenciasAvisos {
  /** Notice types the person does not want to see in the inbox. */
  silenciados: TipoAviso[];
  /** Token expiry alerts (Instagram and gateway). */
  alertasToken: AlertasToken;
  /** Email when one of their servers has been down for ≥ 60 min? */
  correoServidorCaido: boolean;
  /** For which servers: `null` = all (also those added later) or the list of chosen ids (never empty). */
  correoServidorCaidoServidores: string[] | null;
  /** Email when a publication or send fails: instantly, daily digest or never. */
  correoFalloPublicacion: ModoCorreoFallo;
}

/** Time format: by language, 24 h or 12 h (AM/PM). */
export const FORMATOS_HORA = ["auto", "24h", "12h"] as const;
export type FormatoHora = (typeof FORMATOS_HORA)[number];
/** Default time zone (the panel's usual one). */
export const ZONA_HORARIA_DEFECTO = "Europe/Madrid";

/** How the person sees dates: their time zone (IANA) and the time format. */
export interface PreferenciasPantalla {
  zonaHoraria: string;
  formatoHora: FormatoHora;
}

/** Minutes without activity after which the session is closed (the person chooses; `null` = never). */
export const MINUTOS_INACTIVIDAD = [15, 30, 60, 480, 720, 1440] as const;
/** What to do with sessions when changing the password: close all (this one too), close the others or keep them. */
export const MODOS_SESIONES_CLAVE = ["all", "others", "none"] as const;
export type ModoSesionesClave = (typeof MODOS_SESIONES_CLAVE)[number];

export interface PreferenciasSeguridad {
  /** What comes ticked when changing the password (the person confirms it at that moment). */
  sesionesAlCambiarClave: ModoSesionesClave;
  cierreInactividadMin: number | null;
  /** Email when signing in from a new device? (yes by default) */
  avisoDispositivoNuevo: boolean;
}

/** Providers one can sign in with. Apple is left out. */
export type ProveedorSocial = "google" | "microsoft" | "github";
export const PROVEEDORES_SOCIALES: readonly ProveedorSocial[] = ["google", "microsoft", "github"];

/** What the person wants to do when pressing a provider's button. */
export type IntencionSocial = "login" | "register" | "link";

/** A provider account linked to the person's account (it never carries the provider's tokens). */
export interface CuentaVinculada {
  proveedor: ProveedorSocial;
  /** Email the provider gave on linking (there may be none). */
  correo: string | null;
  correoVerificado: boolean;
  /** Linking date (ISO) and last time they signed in with it (ISO or `null`). */
  vinculadaEn: string;
  ultimoUsoEn: string | null;
}

/** What "Linked accounts" shows in My account. */
export interface CuentasVinculadas {
  cuentas: CuentaVinculada[];
  /** Do they have a password? If not, the last linked account cannot be removed (they would be left with no way in). */
  tieneContrasena: boolean;
  /** Providers the server has active (with keys set); the rest are offered as "coming soon". */
  disponibles: ProveedorSocial[];
}

/** What the provider already proved about the person, to pre-fill sign-up (the email is fixed). */
export interface IdentidadSocial {
  proveedor: ProveedorSocial;
  correo: string | null;
  correoVerificado: boolean;
}

/** A line of "My account activity": what the person sees of THEIR own account (no IP or failed attempts). */
export interface ActividadCuentaEntrada {
  id: string;
  /** Date and time (ISO). */
  en: string;
  /** Stable action code (`acceso.login`, `cuenta.cambiar_correo`…). */
  accion: string;
}

/** General pause ("holiday mode"): `hasta` = last day of the pause (YYYY-MM-DD) or `null` = until they lift it. */
export interface PreferenciasPausa {
  activa: boolean;
  hasta: string | null;
}

/** Chosen look stored on the account (`null` = nothing stored: the device's applies). */
export interface PreferenciasAspecto {
  tema: "light" | "dark" | "system" | null;
  idioma: "es" | "en" | null;
}

/** Accessibility stored on the account: fewer animations, high contrast, text size and density. */
export const TAMANOS_TEXTO = ["normal", "large", "xlarge"] as const;
export const DENSIDADES = ["comfortable", "compact"] as const;
export type TamanoTexto = (typeof TAMANOS_TEXTO)[number];
export type Densidad = (typeof DENSIDADES)[number];
export interface PreferenciasAccesibilidad {
  reducirMovimiento: boolean;
  contrasteAlto: boolean;
  tamanoTexto: TamanoTexto;
  densidad: Densidad;
}

/** Approval inbox: list order, the tab it opens on and whether the last server is remembered. */
export const ORDENES_BANDEJA = [
  "auto",
  "publish_asc",
  "publish_desc",
  "created_desc",
  "created_asc",
] as const;
export const PESTANAS_INICIALES = [
  "pending_approval",
  "pending",
  "published",
  "rejected",
  "failed",
  "all",
] as const;
export type OrdenBandeja = (typeof ORDENES_BANDEJA)[number];
export type PestanaInicial = (typeof PESTANAS_INICIALES)[number];
export interface PreferenciasBandeja {
  orden: OrdenBandeja;
  pestanaInicial: PestanaInicial;
  recordarServidor: boolean;
  /** Id of the favourite server (with which sections open) or `null`. */
  servidorFavorito: string | null;
}

/** Default values of NEW tokens (they only fill in the registration form; `null` = no expiry / no warning). */
export interface PreferenciasTokens {
  gatewayDias: number | null;
  gatewayAvisoDias: number | null;
  instagramDias: number;
}

export interface AjustesUsuario {
  /** Days a publication stays in the trash before being deleted for good. */
  diasPapelera: DiasPapelera;
  /** Which actions ask for confirmation (by default, all). */
  confirmaciones: Confirmaciones;
  /** Language of the emails the person receives; `null` = not chosen. */
  idiomaNotificaciones: "es" | "en" | null;
  avisos: PreferenciasAvisos;
  pantalla: PreferenciasPantalla;
  seguridad: PreferenciasSeguridad;
  pausa: PreferenciasPausa;
  aspecto: PreferenciasAspecto;
  accesibilidad: PreferenciasAccesibilidad;
  bandeja: PreferenciasBandeja;
  tokens: PreferenciasTokens;
}

/** Partial settings changes (only what changes is sent). */
export interface CambiosAjustes {
  diasPapelera?: DiasPapelera;
  confirmaciones?: Partial<Confirmaciones>;
  idiomaNotificaciones?: "es" | "en" | null;
  avisos?: Partial<PreferenciasAvisos>;
  pantalla?: Partial<PreferenciasPantalla>;
  seguridad?: Partial<PreferenciasSeguridad>;
  pausa?: Partial<PreferenciasPausa>;
  aspecto?: Partial<PreferenciasAspecto>;
  accesibilidad?: Partial<PreferenciasAccesibilidad>;
  bandeja?: Partial<PreferenciasBandeja>;
  tokens?: Partial<PreferenciasTokens>;
}

/* ------------------------------------------------------------------ */
/* Two-step sign-in */
/* ------------------------------------------------------------------ */

/** Result of sending email and password. With 2FA enabled the password alone does NOT open a session. */
export type ResultadoInicioSesion =
  | { tipo: "ok"; usuario: Usuario }
  /** Email and password correct, but the code is missing (from the app or, if chosen, the one that arrives by email). */
  | { tipo: "dos_factores"; metodo?: MetodoDosFactores }
  /** Invalid credentials (without saying whether the email or the password failed). */
  | { tipo: "credenciales" };

/** Second step: the 6-digit code from the app or a recovery code. */
/** How the person has their second factor: authenticator app (strong) or email code. */
export type MetodoDosFactores = "totp" | "email";
export type CodigoDosFactores =
  | { codigo: string }
  | { recuperacion: string }
  /** The 6-digit code that arrived by email. */
  | { codigoCorreo: string };
