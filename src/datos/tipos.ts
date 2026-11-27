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

/* ------------------------------------------------------------------ */
/* Servidores MCP, catálogo y tokens de gateway                        */
/* ------------------------------------------------------------------ */

/** Un texto con una versión por idioma (los datos que vienen del servidor, p. ej. el catálogo). */
export type TextoLocalizado = Record<"es" | "en", string>;

/** Quién opera el servidor: el titular (plataforma) o un tercero que añade el usuario (doc 12). */
export type OrigenServidor = "platform" | "external";

/** Tipo de servidor: con bandeja de aprobación (doc 05) o genérico. */
export type TipoServidor = "generic" | "approval-queue";

/** Transporte MCP del servidor: el antiguo SSE o Streamable HTTP (doc 02 y doc 26). */
export type TransporteServidor = "sse" | "streamable-http";

/** Constancia de que el usuario declaró confiar en un servidor externo (doc 12 §3–4). */
export interface DeclaracionConfianza {
  aceptadaEn: string;
  /** Dominio del servidor en que declaró confiar. */
  host: string;
  /** Versión del texto de la declaración que aceptó. */
  version: string;
}

/** Un servidor MCP registrado en la cuenta. */
export interface ServidorMcp {
  id: string;
  nombre: string;
  /** Parte de la dirección del gateway: /mcp/<slug>. */
  slug: string;
  origen: OrigenServidor;
  tipo: TipoServidor;
  transporte: TransporteServidor;
  estado: "online" | "offline";
  /** Número de herramientas que anuncia (null si no se conoce, p. ej. sin conexión). */
  herramientas: number | null;
  ultimaComprobacion: string;
  /** Solo los externos: la declaración firmada al añadirlos. */
  declaracion?: DeclaracionConfianza;
}

/** Una herramienta que anuncia un servidor MCP (lo escribe el servidor: no se traduce). */
export interface HerramientaMcp {
  nombre: string;
  descripcion: string;
  /** Esquema JSON de los argumentos. */
  esquema: Record<string, unknown>;
}

/** Datos para añadir un servidor externo. */
export interface SolicitudServidor {
  nombre: string;
  /** Dirección HTTPS del servidor. */
  url: string;
  /** Token con el que el panel se autentica ante ese servidor (se guarda cifrado). */
  token: string;
  /** La declaración de confianza: casilla marcada y contraseña de reautenticación (doc 12 §3.3). */
  confianza: { aceptada: boolean; clave: string };
}

/** Un token de gateway: la credencial que usa Claude Code para llegar a los servidores a través del panel. */
export interface TokenGateway {
  id: string;
  nombre: string;
  /** Nombres de los servidores a los que da acceso, o «all» para todos. */
  alcance: string[] | "all";
  creadoEn: string;
  ultimoUso: string | null;
  estado: "active" | "revoked";
}

/** Resultado de crear un token: el valor completo SOLO se devuelve esta vez (en BD solo queda su huella). */
export interface TokenCreado {
  token: string;
  registro: TokenGateway;
}

/** Un servidor de la plataforma ofrecido en el catálogo. */
export interface ElementoCatalogo {
  id: string;
  nombre: string;
  descripcion: TextoLocalizado;
  activado: boolean;
  /** Servidor multiuso: se configura por módulos (doc 28). */
  configurable?: boolean;
  /** Solo de ejemplo: aún no existe el servidor real (proyecto futuro). */
  ejemplo?: boolean;
}

/** Sección del catálogo: agrupa servidores por tarea. */
export interface SeccionCatalogo {
  id: string;
  titulo: TextoLocalizado;
  servidores: ElementoCatalogo[];
}
