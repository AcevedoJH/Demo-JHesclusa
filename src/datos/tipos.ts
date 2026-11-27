/**
 * Tipos de datos que intercambia la interfaz con «el servidor».
 * Cuando exista el backend real, estas formas se definirán con esquemas Zod en la frontera
 * (doc 15). Hoy los usa la implementación de ejemplo (mock).
 */

/** Lo que el formulario de registro envía. */
export interface SolicitudRegistro {
  /** Token del enlace de invitación (null si la persona no llegó desde el enlace). */
  tokenInvitacion: string | null;
  /** Código de invitación que entregó el titular por otro canal. */
  codigo: string;
  correo: string;
  clave: string;
  /** Fecha de nacimiento declarada (AAAA-MM-DD). */
  fechaNacimiento: string;
  /** Declaración expresa de tener 18 años o más. */
  declaraMayorEdad: boolean;
  /** Aceptación de términos y política de privacidad. */
  aceptaTerminos: boolean;
}

/**
 * Resultado del registro. Los fallos de la invitación comparten UN mensaje neutro
 * («invitación o código no válidos») para no revelar qué falló (doc 23 §2.3).
 */
export type ResultadoRegistro =
  | { ok: true }
  | { ok: false; motivo: "invitacion"; intentosRestantes: number | null }
  | { ok: false; motivo: "bloqueada" }
  | { ok: false; motivo: "menor" }
  | { ok: false; motivo: "datos" };

/** Estado de una cuenta suspendida: número de aviso (1 a 3). */
export interface EstadoCuentaSuspendida {
  aviso: 1 | 2 | 3;
}

/** Declaración del usuario para la revisión humana (doc 11 §5.4). */
export interface DeclaracionUsuario {
  texto: string;
  correo: string;
}

/* ------------------------------------------------------------------ */
/* Sesión                                                              */
/* ------------------------------------------------------------------ */

/** Persona con sesión iniciada (en el servidor real, la define la cuenta). */
export interface Usuario {
  correo: string;
  /** Nombre que se muestra en la barra lateral. */
  nombre: string;
  rol: "admin" | "user";
}

/* ------------------------------------------------------------------ */
/* Bandeja de aprobación                                               */
/* ------------------------------------------------------------------ */

/** Estados de una publicación (los mismos que el servidor MCP; doc 04). */
export type EstadoPublicacion =
  "pending_approval" | "rejected" | "pending" | "processing" | "published" | "failed";

export type TipoMedio = "IMAGE" | "REELS" | "STORIES";

/** Campos que una persona puede editar antes de aprobar. */
export type CampoEditable = "texto" | "textoAlt" | "publicarEn";

/** Una edición humana: quién, cuándo, qué campo y su valor anterior y posterior. */
export interface EdicionPublicacion {
  cuando: string;
  quien: string;
  campo: CampoEditable;
  de: string | null;
  a: string | null;
}

/** Una publicación propuesta por el agente (lo que muestra la bandeja). */
export interface Publicacion {
  id: string;
  estado: EstadoPublicacion;
  /** Sube con cada cambio; se envía al editar/aprobar para detectar conflictos (If-Match). */
  version: number;
  creadaEn: string;
  actualizadaEn: string;
  /** Instante de publicación (ISO UTC). */
  publicarEn: string;
  creadaPor: string;
  /** Nombre del servidor MCP de origen (columna del historial). */
  servidor: string;
  medio: { tipo: TipoMedio; url: string };
  texto?: string;
  textoAlt?: string;
  aprobadaPor?: string;
  rechazadaPor?: string;
  rechazoMotivo?: string;
  ediciones: EdicionPublicacion[];
  /** Mensaje de error si la publicación falló. */
  error?: string;
  /** Solo en la fuente de ejemplo: índice del color de la miniatura (el medio real se referencia por URL). */
  muestraColor?: number;
}

/** Cambios que se pueden pedir sobre una publicación pendiente de aprobación. */
export interface CambiosPublicacion {
  /** "" quita el texto. */
  texto?: string;
  /** "" quita el texto alternativo. */
  textoAlt?: string;
  /** Instante ISO (UTC). */
  publicarEn?: string;
}

/** Evento en tiempo real (el servidor real los envía por SSE). */
export interface EventoBandeja {
  tipo: "job.created" | "job.updated" | "job.status_changed";
  publicacion: Publicacion;
}

/** Avisos generales que se muestran sobre la bandeja. */
export interface AvisosBandeja {
  /** Días que le quedan al token de Instagram (null si no se conoce). */
  tokenCaducaEnDias: number | null;
}
