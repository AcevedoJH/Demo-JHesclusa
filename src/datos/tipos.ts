/**
 * Tipos de datos que intercambia la interfaz con «el servidor».
 * Cuando exista el backend real, estas formas se definirán con esquemas Zod en la frontera
 * (doc 15). Hoy los usa la implementación de ejemplo (mock).
 */
import type { Idioma } from "@/lib/preferencias";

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
  /** Nombre de usuario (el visible en el panel). */
  nombreUsuario: string;
  /** Nombre completo real (solo para moderación). */
  nombreCompleto: string;
  /** Declaración firmada de que el correo y el nombre completo son verdaderos y propios. */
  declaraIdentidad: boolean;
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

/** Estado de una cuenta con sesión limitada (BE-16 b5): activa, suspendida o bloqueada. */
export type EstadoModeracion = "active" | "suspended" | "blocked";

/** La medida que motiva el estado, tal como se le comunicó a la persona (DSA art. 17). La nota interna NO llega nunca. */
export interface MedidaComunicada {
  tipo: "suspend" | "block";
  /** Categoría general (`security`, `third_data`…); `null` si no consta. */
  categoria: string | null;
  /** La explicación que escribió el titular. */
  explicacion: string | null;
  /** Fecha y hora (ISO) de la decisión. */
  decididaEn: string;
}

/** Una declaración que la persona ya envió para la revisión humana. */
export interface DeclaracionEnviada {
  id: string;
  texto: string;
  /** Fecha y hora (ISO). */
  creadaEn: string;
}

/** Lo que ve la persona con la cuenta suspendida o bloqueada (`GET /account/status`). */
export interface EstadoCuentaSuspendida {
  estado: EstadoModeracion;
  /** Avisos vigentes (0–3). */
  avisos: number;
  /** `null` si la cuenta está activa. */
  medida: MedidaComunicada | null;
  declaraciones: DeclaracionEnviada[];
  /** Quedan declaraciones por enviar para esta medida. */
  puedeDeclarar: boolean;
  maxDeclaraciones: number;
}

/**
 * Declaración del usuario para la revisión humana (doc 11 §5.4 y §12.4). Solo texto: si quiere que lo contacten por
 * otro medio, lo escribe ahí y lo pide expresamente (mientras dure la medida no puede cambiar sus datos de contacto).
 */
export interface DeclaracionUsuario {
  texto: string;
}

/* ------------------------------------------------------------------ */
/* Sesión                                                              */
/* ------------------------------------------------------------------ */

/** Persona con sesión iniciada (en el servidor real, la define la cuenta). */
export interface Usuario {
  correo: string;
  /** Nombre de usuario: el que se muestra en la barra lateral (no es el nombre completo). */
  nombre: string;
  /** Id del avatar prediseñado elegido (ver `lib/avatares.ts`) o `null` = iniciales. */
  avatar?: string | null;
  /**
   * `owner` = el titular (único, doc 20 §3.10); `admin` = administrador delegado con los permisos
   * de `permisos`; `user` = usuario normal.
   */
  rol: RolUsuario;
  /** Permisos de administración vigentes (solo un administrador delegado los lleva). */
  permisos: PermisoAdmin[];
  /** Momento exacto (ISO) en que caducan los permisos delegados; `null` = no caducan o no es delegado. */
  permisosCaducanEn?: string | null;
}

/** Roles de una cuenta. */
export type RolUsuario = "owner" | "admin" | "user";

/**
 * Permisos que el titular puede dar a un administrador delegado (doc 20 §3.10), por ÁREA y NIVEL:
 * usuarios, moderación e invitaciones, cada una con «solo ver / solo invitar» y «gestionar». «Gestionar» incluye
 * el nivel de abajo. Nunca se delegan: bloquear y borrar cuentas, cambiar roles de administrador, invitar a
 * administradores, ver datos de evasión ni tocar a otros administradores (solo el titular).
 */
export type PermisoAdmin =
  | "users_view"
  | "users_manage"
  | "moderation_view"
  | "moderation_manage"
  | "invitations_send"
  | "invitations_manage";

/* ------------------------------------------------------------------ */
/* Usuarios (solo el titular; doc 20 §3.10)                            */
/* ------------------------------------------------------------------ */

/**
 * Cuenta tal y como la ve el titular en «Usuarios». Por privacidad NO incluye lo que la persona
 * hace en la plataforma (publicaciones, servidores...): solo quién es, su rol y su última conexión.
 */
export interface UsuarioListado {
  id: string;
  nombre: string;
  /** Nombre completo real declarado (solo lo ve el titular, para moderar); `null` si aún no lo ha dado. */
  nombreCompleto?: string | null;
  correo: string;
  rol: RolUsuario;
  permisos: PermisoAdmin[];
  /** Momento exacto (ISO, con hora) en que caduca el rol de administrador; null = no caduca. */
  caducaRol: string | null;
  /** Estado de la cuenta ante la moderación (BE-16): activa, suspendida o bloqueada. */
  estado: EstadoModeracion;
  /** Avisos vigentes (0–3). */
  avisos: number;
  /** Fecha y hora (ISO) de la última conexión; `null` si nunca ha entrado. */
  ultimaConexion: string | null;
  /** Fecha (AAAA-MM-DD) del alta. */
  alta: string;
  /** Verificación en dos pasos activada (obligatoria para ser administrador). */
  tiene2FA: boolean;
  /** Cómo la tiene: aplicación autenticadora (`totp`, factor fuerte) o código por correo (`email`); `null` si no la tiene. */
  metodo2FA: "totp" | "email" | null;
  /**
   * Señales de posible evasión de una penalización SIN revisar (BE-12 a5): la IP o la red de esta cuenta coincide con
   * la de una cuenta penalizada. Solo un aviso para el titular; nunca limita nada.
   */
  senalesPendientes: number;
}

/** Las cuatro medidas que el titular puede aplicar a una cuenta (doc 11 §12). */
export type TipoMedida = "suspend" | "reactivate" | "block" | "delete";

/** Motivos (lista cerrada) para conservar una medida como evidencia; solo `other` pide nota. */
export const MOTIVOS_CONSERVACION = [
  "possible_crime",
  "legal_request",
  "court_order",
  "ongoing_investigation",
  "other",
] as const;
export type MotivoConservacion = (typeof MOTIVOS_CONSERVACION)[number];

/** Una línea del historial de medidas de una cuenta (de solo añadir en el servidor). */
export interface MedidaHistorial {
  id: string;
  tipo: TipoMedida;
  categoria: string | null;
  /** Lo que vio la persona. */
  explicacion: string | null;
  /** Nota interna del titular: no la ve nunca la persona. */
  notaInterna: string | null;
  de: EstadoModeracion;
  a: EstadoModeracion | null;
  avisos: number;
  creadaEn: string;
  /** Marcada como evidencia: no se purga a los 12 meses del levantamiento ni el historial de esa cuenta. */
  conservar: { motivo: MotivoConservacion; nota: string | null; desde: string | null } | null;
}

/** Lo que la persona escribió desde su cuenta suspendida o bloqueada, para la revisión humana. */
export interface DeclaracionRecibida {
  id: string;
  /** La medida a la que responde. */
  medida: string;
  texto: string;
  creadaEn: string;
}

/** Una coincidencia de IP con una cuenta penalizada (BE-12 a5). Pista para revisar, no prueba (IP compartidas, VPN…). */
export interface SenalEvasion {
  id: string;
  /** `exact`: misma IP · `network`: solo la misma red (/24 en IPv4, /64 en IPv6). */
  nivel: "exact" | "network";
  /** Cuándo se detectó: al registrarse o en sus primeros accesos. */
  momento: "register" | "login";
  /** La medida de la cuenta penalizada que originó la señal, y quién fue. */
  medida: string;
  tipoMedida: TipoMedida;
  cuentaOrigen: string;
  /** Horas entre la medida de la cuenta penalizada y el alta de esta cuenta (negativo = ya existía); `null` = no consta. */
  horasTrasMedida: number | null;
  creadaEn: string;
  /** Fecha y hora (ISO) en que el titular la marcó como revisada; `null` = pendiente. */
  revisadaEn: string | null;
}

/** Una línea del registro de actividad de una cuenta (SOLO la ve el titular). */
export interface EntradaRegistro {
  id: string;
  /** Fecha y hora (ISO). */
  en: string;
  /** Código estable de la acción (`acceso.login_fallido`, `password.cambiar`…). */
  accion: string;
  /** Quién la hizo: la propia persona, el titular, el sistema, una persona desconocida (intentos de entrar) u otra. */
  actor: "self" | "owner" | "system" | "unknown" | "other";
  ip: string | null;
  servidor: string | null;
  referencia: string | null;
  detalles: Record<string, unknown> | null;
}

/** La ficha de una cuenta: el listado más su historial de medidas y sus declaraciones. */
export interface FichaUsuario extends UsuarioListado {
  /** Es la propia cuenta del titular: no se le ofrecen medidas sobre sí mismo. */
  esUno: boolean;
  /**
   * ¿Puede quien mira (titular o delegado) suspender, reactivar o reiniciar el 2FA de esta cuenta? Un delegado no
   * puede con otros administradores ni con el titular. Solo para no ofrecer lo que el servidor rechazaría.
   */
  gestionable: boolean;
  /** Fecha y hora (ISO) en que se le entregó el aviso de inactividad de 12 meses; `null` = no hay. */
  avisoInactividadEn: string | null;
  medidas: MedidaHistorial[];
  declaraciones: DeclaracionRecibida[];
  /** Coincidencias de IP con cuentas penalizadas (BE-12 a5). */
  senales: SenalEvasion[];
  /**
   * Pistas para decidir si la señal es real (BE-12 a6), sin datos nuevos: cuántas cuentas penalizadas distintas
   * coinciden (varias = probable red compartida) y si la invitaste tú (`null` = sin invitación). `null` = sin señales.
   */
  contextoSenales: { origenesDistintos: number; invitadaPorMi: boolean | null } | null;
}

/**
 * Una medida sobre una cuenta. `clave` es la contraseña del titular: se reconfirma con CADA medida (no hay código
 * 2FA: la cuenta del titular ya lo exige para entrar). `confirmarCorreo` solo en bloquear y borrar.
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

/** Resultado de una medida. `servidoresPendientes` > 0: el MCP aún no confirmó la pausa (se reintenta solo). */
export interface ResultadoMedida {
  estado: EstadoModeracion | "deleted";
  avisos: number;
  servidoresPendientes: number;
  /** ¿Salió el correo de aviso a la persona? `false`: la verá al entrar (sin proveedor de correo o con un fallo). */
  personaAvisada: boolean;
}

/* ------------------------------------------------------------------ */
/* Contacto con soporte técnico                                        */
/* ------------------------------------------------------------------ */

export type TipoContacto = "doubt" | "problem" | "suggestion";

/** Mensaje al soporte técnico. Cualquiera puede escribir, con o sin cuenta. */
export interface SolicitudContacto {
  tipo: TipoContacto;
  asunto: string;
  mensaje: string;
  /** Correo donde responder (obligatorio: si no, no se puede contestar). */
  correo: string;
  /** Campo trampa anti-spam (las personas no lo ven; los robots sí lo rellenan). */
  web: string;
  /** Idioma de la pantalla: el acuse por correo llega en él (por defecto, castellano). */
  idioma?: "es" | "en";
}

/** Acuse de recibo de un mensaje de soporte. */
export interface AcuseContacto {
  referencia: string;
  recibidoEn: string;
}

/* ------------------------------------------------------------------ */
/* Denuncias de terceros (doc 11 §8; DSA art. 16)                      */
/* ------------------------------------------------------------------ */

/**
 * Aviso de contenido ilícito que envía CUALQUIER persona, sin iniciar sesión. Reúne lo que pide el
 * mecanismo de notificación del DSA (art. 16): qué contenido es, dónde está, por qué es ilícito,
 * nombre y correo de quien avisa (obligatorios salvo abuso sexual infantil, DSA art. 16.2.c) y una declaración de buena fe.
 */
export interface SolicitudDenuncia {
  /** Qué contenido es (descripción breve). */
  contenido: string;
  /** Dónde está: enlace o identificador exacto. */
  ubicacion: string;
  /** Por qué es ilícito. */
  motivo: string;
  /** Nombre de quien avisa (obligatorio salvo `abusoInfantil`, DSA art. 16.2.c). */
  nombre: string;
  /** Correo de quien avisa (obligatorio salvo `abusoInfantil`): recibe el acuse de recibo y la decisión. */
  correo: string;
  /** Declaración de buena fe: la información es exacta y completa (DSA art. 16.2.d). */
  buenaFe: boolean;
  /**
   * El aviso se refiere a abuso sexual infantil (delitos de los arts. 3 a 7 de la Directiva
   * 2011/93/UE): en ese único caso el nombre y el correo pueden omitirse (DSA art. 16.2.c).
   */
  abusoInfantil: boolean;
  /** Campo trampa anti-spam: las personas no lo ven ni lo rellenan; los robots sí. */
  web: string;
  /** Idioma de la pantalla: el acuse por correo llega en él (por defecto, castellano). */
  idioma?: "es" | "en";
}

/** Estado de una denuncia en la bandeja del titular: recibida → en revisión → resuelta o rechazada (final). */
export type EstadoDenuncia = "received" | "under_review" | "resolved" | "rejected";

/** Una denuncia recibida, tal como la ve el titular (BE-17; DSA art. 16). */
export interface DenunciaRecibida {
  id: string;
  referencia: string;
  contenido: string;
  ubicacion: string;
  motivo: string;
  /** Quien avisó: nulos solo en avisos de abuso sexual infantil. */
  nombre: string | null;
  correo: string | null;
  /**
   * ¿Dejó un modo de recibir la respuesta? Un delegado no ve ni el nombre ni el correo (datos personales: solo el
   * titular), pero sí si la respuesta le va a llegar.
   */
  contestable: boolean;
  abusoInfantil: boolean;
  estado: EstadoDenuncia;
  recibidaEn: string;
  decididaEn: string | null;
  /** Decisión motivada comunicada a quien avisó (obligatoria al cerrar). */
  decision: string | null;
}

/** Resultado de decidir: la denuncia actualizada y si el aviso a quien denunció llegó a salir por correo. */
export interface ResultadoDecisionDenuncia {
  denuncia: DenunciaRecibida;
  avisado: boolean;
}

/** Acuse de recibo de una denuncia. */
export interface AcuseDenuncia {
  /** Referencia para que quien avisa pueda citarla (p. ej. DEN-7K4Q9M). */
  referencia: string;
  /** Fecha y hora de recepción (ISO). */
  recibidaEn: string;
}

/* ------------------------------------------------------------------ */
/* Mi cuenta y Privacidad y datos (doc 20 §3)                                  */
/* ------------------------------------------------------------------ */

/** Sesión abierta de la persona en un dispositivo. */
export interface SesionAbierta {
  id: string;
  dispositivo: string;
  /** Última actividad (ISO). */
  ultimaActividad: string;
  /** true = la que está usando ahora. */
  actual: boolean;
}

/** Clave de acceso sin contraseña (WebAuthn). */
export interface Passkey {
  id: string;
  nombre: string;
  creada: string;
}

/** Estado de la cuenta de la persona que tiene la sesión abierta. */
export interface EstadoCuenta {
  /** Nombre de usuario (visible en el panel). */
  nombre: string;
  /** Nombre completo real, solo para moderación (no se muestra a nadie más que al titular). `null` = aún sin dar. */
  nombreCompleto: string | null;
  /** Fecha (AAAA-MM-DD) en que declaró que el nombre completo es verdadero, o `""`. */
  nombreDeclaradoEl: string;
  /** Id del avatar prediseñado o `null` (iniciales). */
  avatar: string | null;
  correo: string;
  /** Nuevo correo pendiente de confirmar (se confirma con un enlace enviado a él), o null. */
  correoPendiente: string | null;
  /** Correo de recuperación opcional y si ya está confirmado con su enlace (el sin confirmar no se usa). */
  correoRecuperacion: string | null;
  correoRecuperacionVerificado: boolean;
  /** ¿Ha confirmado ya su correo con el enlace que se le envió? (si no, se le ofrece reenviarlo) */
  correoVerificado: boolean;
  /** Fecha (AAAA-MM-DD) en que declaró ser mayor de edad (se conserva como constancia). */
  edadDeclaradaEl: string;
  dosFactores: boolean;
  /** Cómo la tiene (`null` si no la tiene). El factor por correo NO vale para las acciones sensibles. */
  metodoDosFactores: MetodoDosFactores | null;
  passkeys: Passkey[];
  sesiones: SesionAbierta[];
  /** Fecha (AAAA-MM-DD) en que se borrará la cuenta si no se cancela la baja, o null. */
  bajaProgramadaPara: string | null;
  /** La baja la programó el sistema por 12 meses de inactividad (no la pidió la persona). */
  bajaPorInactividad: boolean;
}

/** Cambios del perfil (todos opcionales; al menos uno). */
export interface CambiosPerfil {
  /** Nombre de usuario (el visible). */
  nombre?: string;
  /** Nombre completo real (solo moderación). Exige `declaraIdentidad: true`. */
  nombreCompleto?: string;
  declaraIdentidad?: boolean;
  /** Id del avatar prediseñado, o `null` para volver a las iniciales. */
  avatar?: string | null;
}

/** Lo que muestra el servidor al empezar a activar la verificación en dos pasos. */
export interface InicioDosFactores {
  /** Clave que se introduce (o se escanea como QR) en la aplicación de autenticación. */
  secreto: string;
  /** Dirección `otpauth://` que se dibuja como código QR (misma clave que `secreto`). */
  uriOtpauth?: string;
}

/* ------------------------------------------------------------------ */
/* Moderación (doc 11)                                                 */
/* ------------------------------------------------------------------ */

export type SeveridadCaso = "critical" | "grave" | "light";
export type CategoriaCaso = "thirdPartyData" | "phishing" | "spam";
/** `open` = pendiente de revisión · `statement` = con declaración del usuario · `done` = resuelto. */
export type EstadoCaso = "open" | "statement" | "done";
/** Decisiones de la revisión humana (doc 11 §5.4): falso positivo, reactivar con aviso o bloquear. */
export type DecisionCaso = "reactivate_clear" | "reactivate_warn" | "block";

/**
 * Caso de moderación: una detección automática que suspendió la cuenta de forma temporal y espera
 * la revisión de una persona. Por minimización, solo guarda un EXTRACTO mínimo (y solo en casos
 * graves o críticos), nunca el contenido completo (doc 11 §7).
 */
export interface CasoModeracion {
  id: string;
  /** Correo de la cuenta afectada. */
  usuario: string;
  categoria: CategoriaCaso;
  severidad: SeveridadCaso;
  /** Cuándo se detectó (ISO). */
  detectado: string;
  /** Hasta cuándo hay que revisarlo (ISO): crítico 24 h, resto 3 días hábiles. */
  vence: string;
  /** Regla que saltó y su versión. */
  regla: string;
  /** Avisos que ya tiene la cuenta (0–3). */
  avisos: number;
  extracto: string | null;
  /** Lo que escribió la persona afectada, si ya envió su declaración. */
  declaracion: string | null;
  estado: EstadoCaso;
  decision?: DecisionCaso;
}

/* ------------------------------------------------------------------ */
/* Invitaciones (doc 23)                                               */
/* ------------------------------------------------------------------ */

export type EstadoInvitacion = "pending" | "used" | "expired" | "revoked";

/** Invitación para registrarse. El código NUNCA forma parte de ella: solo se ve al crearla o regenerarla. */
export interface Invitacion {
  id: string;
  correo: string;
  nota: string;
  estado: EstadoInvitacion;
  /** Fecha (AAAA-MM-DD) en la que caduca el enlace y el código para registrarse. */
  caduca: string;
  /** Veces que se envió el enlace (máximo 3). */
  envios: number;
  /** Tipo de cuenta que tendrá al registrarse; el permiso entra en vigor al activar el 2FA. */
  rol: "user" | "admin";
  permisos: PermisoAdmin[];
  /** Momento exacto (ISO, con hora) en que caduca el rol de administrador; null = no caduca. */
  caducaRol: string | null;
}

/** Lista de invitaciones con los topes de la beta (doc 23 §2.5). */
export interface ListaInvitaciones {
  invitaciones: Invitacion[];
  usuariosActivos: number;
}

/** Lo que el titular rellena al invitar. */
export interface SolicitudInvitacion {
  correo: string;
  nota: string;
  /** Días de validez del enlace y del código: de 1 a 7. */
  dias: number;
  rol: "user" | "admin";
  permisos: PermisoAdmin[];
  caducaRol: string | null;
}

/** Resultado de crear o regenerar: la invitación y su código (se muestra UNA sola vez). */
export interface InvitacionConCodigo {
  invitacion: Invitacion;
  codigo: string;
  /**
   * Enlace de registro, SOLO si el correo no se pudo entregar (el servidor aún no tiene proveedor de correo):
   * el titular debe hacerlo llegar por otro canal. `null` = el servidor ya lo envió por correo.
   */
  enlace: string | null;
}

/** Resultado de reenviar el enlace (el token es nuevo y el anterior deja de valer). */
export interface ResultadoReenvio {
  invitacion: Invitacion;
  /** Igual que en `InvitacionConCodigo`: solo si el correo no se pudo entregar. */
  enlace: string | null;
}

/** Cambio de rol que pide el titular. */
export interface CambioRol {
  rol: "user" | "admin";
  /** Solo para `admin`: al menos uno. */
  permisos: PermisoAdmin[];
  /** Solo para `admin`: momento exacto (ISO, con hora) de caducidad, o null para no caducar. */
  caduca: string | null;
  /** Contraseña del titular: el servidor la pide de nuevo para cada cambio de permisos (se gasta). */
  clave: string;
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
/** Resultado de la inspección del archivo por el servidor MCP (MCP-10, doc 34). */
export interface ComprobacionMedio {
  /** ¿Instagram lo aceptará? Si es falso, no se puede aprobar. */
  ok: boolean;
  problemas: { codigo: string; mensaje: string }[];
  avisos: { codigo: string; mensaje: string }[];
  /** Lo que se midió: size_mb, width, height, aspect, duration_s, fps, video_codec, audio_codec… */
  medidas: Record<string, string | number | boolean>;
  /** Lo que Instagram exige y el servidor no puede comprobar sin descodificar el vídeo. */
  sinVerificar: string[];
  comprobadoEn: string;
}

/** Módulo de un servidor multiuso que generó la propuesta (Instagram es el de siempre). */
export type ModuloCola = "instagram" | "webhook" | "email";

/**
 * Lo propio de una propuesta que NO es de Instagram (solo lectura: para cambiar algo se rechaza y el agente
 * propone otra). Del correo nunca se guarda el contenido tras enviarlo (`contenidoBorrado`).
 */
export interface DatosModulo {
  /** Webhook: nombre del evento y carga (JSON ya serializado, solo para mostrar). */
  evento?: string;
  carga?: string;
  /** Correo: asunto, texto, destinatarios (puede venir como un número si el servidor los oculta). */
  para?: string[];
  asunto?: string;
  cuerpo?: string;
  numDestinatarios?: number;
  contenidoBorrado?: boolean;
  /** Resultado del envío (código HTTP, identificador…), tal como lo devuelve el módulo. */
  resultado?: Record<string, string | number | boolean | null>;
}

export interface Publicacion {
  id: string;
  /** Módulo de origen. Ausente = Instagram (servidor con cola clásica). */
  modulo?: ModuloCola;
  /** Datos del módulo cuando no es Instagram. */
  datosModulo?: DatosModulo;
  /** Motivo explicado por el servidor (por qué se rechazó, expiró o falló) en el idioma de la persona. */
  motivoServidor?: { codigo: string; texto: string };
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
  /**
   * Identificador del servidor MCP de origen. Sirve para saber a qué servidor pertenece cada publicación
   * (los nombres se pueden repetir). Opcional: en datos de ejemplo antiguos puede faltar (BE-8).
   */
  servidorId?: string;
  medio: { tipo: TipoMedio; url: string };
  /** Inspección del archivo hecha por el servidor al proponer (ausente en propuestas antiguas). */
  comprobacionMedio?: ComprobacionMedio;
  texto?: string;
  textoAlt?: string;
  aprobadaPor?: string;
  rechazadaPor?: string;
  rechazoMotivo?: string;
  ediciones: EdicionPublicacion[];
  /** Mensaje de error si la publicación falló. */
  error?: string;
  /**
   * Si está en la PAPELERA: desde cuándo (ISO) y en qué estado estaba. Una publicación en la papelera
   * no se publica, no cuenta en los contadores y solo se puede restaurar o eliminar para siempre.
   */
  enPapelera?: { desde: string; estadoAnterior: EstadoPublicacion };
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
  tipo: "job.created" | "job.updated" | "job.status_changed" | "job.deleted";
  publicacion: Publicacion;
}

/** Avisos generales que se muestran sobre la bandeja. */
export interface AvisosBandeja {
  /** Días que le quedan al token de Instagram (null si no se conoce). */
  tokenCaducaEnDias: number | null;
  /** Algún servidor con cola no tiene anotada la fecha de emisión del token: no se puede avisar de su caducidad. */
  tokenSinFecha: boolean;
}

/* ------------------------------------------------------------------ */
/* Buzón de avisos (BE-9, ADR-032)                                     */
/* ------------------------------------------------------------------ */

/** Tipo estable del aviso: la interfaz elige el texto (y lo traduce) según este tipo; el servidor no manda frases. */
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

/** Un aviso del buzón tal como lo ve la interfaz. `datos` solo lleva lo necesario para el texto (sin secretos). */
export interface AvisoBuzon {
  id: string;
  /** Identificador de la condición (único por persona mientras esté activa). */
  clave: string;
  tipo: TipoAviso;
  severidad: "info" | "warn" | "critical";
  datos: Record<string, string | number>;
  /** `true` si la persona ya abrió el buzón con este aviso dentro. */
  visto: boolean;
}

/** Cambios en tiempo real del buzón (por el canal de eventos). */
export type EventoAvisos =
  { tipo: "creado" | "actualizado"; aviso: AvisoBuzon } | { tipo: "resuelto"; id: string };

/* ------------------------------------------------------------------ */
/* Servidores MCP, catálogo y tokens de gateway                        */
/* ------------------------------------------------------------------ */

/** Un texto con una versión por idioma (los datos que vienen del servidor, p. ej. el catálogo). */
export type TextoLocalizado = Record<"es" | "en", string>;

/** Quién opera el servidor: el titular (plataforma) o un tercero que añade el usuario (doc 12). */
export type OrigenServidor = "platform" | "external";

/** Tipo de servidor: con bandeja de aprobación (doc 05) o genérico. */
export type TipoServidor = "generic" | "approval-queue" | "multipurpose";

/** Transporte MCP del servidor: el antiguo SSE o Streamable HTTP (doc 02 y doc 26). */
export type TransporteServidor = "sse" | "streamable-http";

import type { CategoriaServidor } from "@/lib/categoriasServidor";
export type { CategoriaServidor };

/** Constancia de que el usuario declaró confiar en un servidor externo (doc 12 §3–4). */
export interface DeclaracionConfianza {
  aceptadaEn: string;
  /** Dominio del servidor en que declaró confiar. */
  host: string;
  /** Versión del texto de la declaración que aceptó. */
  version: string;
}

/**
 * Una declaración de confianza firmada (BE-6, 6.7): una por cada alta o reconfirmación. El registro es solo de añadir:
 * si se quita el servidor, la declaración sigue y pasa a tener `revocadaEn`.
 */
export interface DeclaracionFirmada {
  id: string;
  /** Posición en el registro de la persona (1, 2, 3…). */
  secuencia: number;
  servidorId: string;
  /** Nombre que tenía el servidor al firmar. */
  servidorNombre: string;
  host: string;
  url: string;
  /** `<versión>/<idioma>` del texto que se aceptó. */
  textoVersion: string;
  motivo: "alta" | "reconfirmacion";
  aceptadaEn: string;
  /** Cuándo se quitó el servidor (`null` = sigue en vigor). */
  revocadaEn: string | null;
}

/** Un servidor externo visto por el titular (de cualquier persona). BE-6, 6.8. */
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
  /** El titular lo desactivó para todos. */
  desactivadoPorTitular: boolean;
  /** Su dominio está en la lista de bloqueo. */
  hostBloqueado: boolean;
  creadoEn: string;
}

/** Un dominio bloqueado por el titular (también bloquea sus subdominios). */
export interface HostBloqueado {
  host: string;
  motivo: string;
  creadoEn: string;
}

/** Un servidor MCP registrado en la cuenta. */
/** Un campo de configuración de un módulo del servidor multiuso. Un secreto NUNCA lleva valor: solo `guardado`. */
export interface CampoModulo {
  nombre: string;
  tipo: "texto" | "url" | "booleano" | "numero";
  secreto: boolean;
  obligatorio: boolean;
  max: number | null;
  etiqueta: string;
  /** Solo `url`: si existe, únicamente se acepta ese dominio. */
  hostPermitido: string | null;
  /** Canal al que pertenece el campo (p. ej. Telegram / ntfy); `null` = se enseña siempre. Los grupos son alternativos. */
  grupo: { id: string; etiqueta: string } | null;
  /** Ayuda junto al campo (p. ej. «Detectar mi chat»): botón que rellena el campo; `null` = no hay. */
  accion: { id: string; etiqueta: string } | null;
  /** Solo secretos: ya hay uno guardado (para cambiarlo se envía otro; para conservarlo, no se envía). */
  guardado: boolean;
  /** Solo no secretos: valor actual (`null` = sin valor). */
  valor: string | number | boolean | null;
}

/** Un módulo del servidor multiuso (Instagram, webhook, avisos…) con su esquema y su estado. */
export interface ModuloServidor {
  id: string;
  nombre: string;
  descripcion: string;
  activado: boolean;
  herramientas: { nombre: string; descripcion: string }[];
  campos: CampoModulo[];
  /** Botones de acción del módulo (p. ej. «Enviar aviso de prueba»); solo tienen sentido con el módulo activo. */
  botones: { id: string; etiqueta: string }[];
}

/** Lo que se envía al guardar un módulo: `{ campo: valor }`. Un secreto que no se envía se conserva. */
export type ValoresModulo = Record<string, string | number | boolean>;

export interface ServidorMcp {
  id: string;
  nombre: string;
  /** Parte de la dirección del gateway: /mcp/<slug>. */
  slug: string;
  origen: OrigenServidor;
  tipo: TipoServidor;
  transporte: TransporteServidor;
  /** Resultado de la última comprobación. No es lo mismo que estar DESCONECTADO (`conectado: false`, ADR-031). */
  estado: "online" | "offline";
  /** Desde cuándo está sin conexión de forma continua (ISO); `null`/ausente si está en línea. */
  caidoDesde?: string | null;
  /** Categoría (ADR-029): decide en qué sección aparece. */
  categoria: CategoriaServidor;
  /** `false` = desconectado por la persona (temporal): el gateway lo rechaza y no se comprueba. */
  conectado: boolean;
  /** Sube con cada edición (concurrencia optimista, `If-Match`). */
  version: number;
  /** Versión que dijo tener el servidor en su manifiesto y versión del contrato (informativas). */
  versionServidor?: string;
  versionContrato?: string;
  /** Solo en servidores con cola: fecha (AAAA-MM-DD) en que se emitió el token de Instagram (`null` = sin anotar). */
  tokenEmitidoEn?: string | null;
  /** Días que le quedan a ese token (`null` = no se sabe porque falta la fecha). */
  tokenDiasRestantes?: number | null;
  /** Días que vale ese token desde que se emitió («válido por»; por defecto 60). */
  tokenValidoDias?: number;
  /** Con cuántos días de antelación avisa de que caduca (3, 7, 14 o 30); `null` = sin aviso. */
  tokenAvisoDias?: number | null;
  /** Número de herramientas que anuncia (null si no se conoce, p. ej. sin conexión). */
  herramientas: number | null;
  ultimaComprobacion: string;
  /** Solo los externos: la declaración firmada al añadirlos. */
  declaracion?: DeclaracionConfianza;
  /** Solo los externos: cambió lo que se firmó (herramientas) y no se puede usar hasta reconfirmarlo (BE-6, 6.6). */
  requiereReconfirmacion?: boolean;
  /** Solo externos: el titular lo desactivó para todos (no se puede usar). */
  desactivadoPorTitular?: boolean;
  /** Solo externos: su dominio está bloqueado por el titular (no se puede usar). */
  hostBloqueado?: boolean;
}

/** Qué cambió un servidor externo desde que se firmó (solo NOMBRES de herramientas: lo demás es texto de un tercero). */
export interface CambiosServidor {
  requiere: boolean;
  /** Dirección a la que se conecta (para volver a mostrarla al firmar). */
  host: string;
  url: string;
  herramientas: number;
  anadidas: string[];
  quitadas: string[];
  modificadas: string[];
}

/** Reconfirmar: la contraseña (reautenticación) y el idioma en que se mostró el texto de la declaración. */
export interface SolicitudReconfirmar {
  clave: string;
  idioma: Idioma;
}

/** Una entrada de la actividad del gateway en un servidor (pestaña «Actividad»). */
export interface EntradaActividad {
  id: string;
  /** Cuándo ocurrió (ISO). */
  cuando: string;
  /** Token con el que se hizo (identificador y nombre tal como estaba entonces). */
  tokenId: string | null;
  tokenNombre: string | null;
  /** Qué se hizo: `tools/list`, `tools/call`, `limitado` o `acceso`. */
  accion: string;
  herramienta: string | null;
  /** Resultado: `ok`, `error`, `denegado` o `limitado`. */
  resultado: string;
  duracionMs: number | null;
  codigo: string | null;
}
/** Una página de actividad; `siguiente` es el cursor opaco de la siguiente (null si no hay más). */
export interface PaginaActividad {
  items: EntradaActividad[];
  siguiente: string | null;
}
/** Un servidor dentro de su sección del menú (selector de servidor, ADR-030). */
export interface ServidorDeSeccion {
  id: string;
  nombre: string;
  slug: string;
  origen: OrigenServidor;
  tipo: TipoServidor;
  estado: "online" | "offline";
  /** Desde cuándo está sin conexión de forma continua (ISO); `null`/ausente si está en línea. */
  caidoDesde?: string | null;
  /** Publicaciones pendientes de aprobar (solo servidores con cola); `null` = no se sabe o no aplica. */
  pendientes: number | null;
}
/** Una sección de uso diario del menú (BE-8): existe solo si hay servidores conectados de esa categoría. */
export interface SeccionServidores {
  categoria: CategoriaServidor;
  /** Suma de pendientes de la categoría; `null` si ningún servidor de ella tiene contador. */
  pendientes: number | null;
  servidores: ServidorDeSeccion[];
}
/** Contadores de la cola de aprobación de UN servidor (pestaña «Bandeja»). */
export interface ResumenCola {
  pendientes: number;
  enCola: number;
  publicadas: number;
  rechazadas: number;
  conError: number;
  papelera: number;
  /** Próxima publicación programada (ISO) o null. */
  proximaPublicacion: string | null;
}

/** Rotación de las credenciales cifradas de un servidor propio (pestaña «Ajustes»). Al menos un token. */
export interface SolicitudRotarCredenciales {
  tokenAdmin?: string;
  tokenMcp?: string;
  /** La contraseña de la persona (reautenticación reciente). */
  clave: string;
}

/** Lo que pasaría al ELIMINAR un servidor (primera ventana de confirmación, ADR-031). */
export interface ImpactoEliminarServidor {
  /** Publicaciones pendientes de aprobación (`null` = el servidor no responde y no se sabe). */
  pendientes: number | null;
  /** Publicaciones aprobadas en cola o publicándose (`null` = no se sabe). */
  enCola: number | null;
  /** Tokens de gateway que se REVOCARÍAN (su alcance era solo este servidor). */
  tokensRevocados: { id: string; nombre: string }[];
  /** Tokens de gateway que perderían este servidor de su alcance (tenían varios). */
  tokensRecortados: { id: string; nombre: string }[];
}

/** Resultado de eliminar un servidor. */
export interface ResultadoEliminarServidor {
  tokensRevocados: number;
  tokensRecortados: number;
}

/** Una herramienta que anuncia un servidor MCP (lo escribe el servidor: no se traduce). */
export interface HerramientaMcp {
  nombre: string;
  descripcion: string;
  /** ¿Pueden usarla los agentes? (permisos por herramienta del servidor). `false` = bloqueada. */
  permitida: boolean;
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
  confianza: {
    aceptada: boolean;
    clave: string;
    /** Idioma en que se le mostró el texto de la declaración (se firma ESE texto). */
    idioma: Idioma;
  };
}

/** Alta de un servidor PROPIO de la plataforma (el del titular): direcciones internas y tokens (se guardan cifrados). */
export interface SolicitudServidorPropio {
  nombre: string;
  /** Dirección interna de la API de administración, p. ej. `http://mcp-instagram:3001`. */
  urlAdmin: string;
  /** `ADMIN_TOKEN` del servidor (mínimo 32 caracteres). */
  tokenAdmin: string;
  /** Dirección interna del propio MCP (la de los agentes) y su `MCP_AUTH_TOKEN`: van juntos o no va ninguno. */
  urlMcp?: string;
  tokenMcp?: string;
  /** Dirección corta (`/mcp/<slug>`); si no se da, sale del nombre. */
  slug?: string;
  categoria: CategoriaServidor;
  /** Fecha (AAAA-MM-DD) en que se emitió el token de Instagram, si se conoce. */
  tokenEmitidoEn?: string;
  /** «Válido por» (días) y antelación del aviso de caducidad (`null`/ausente = sin aviso). */
  tokenValidoDias?: number;
  tokenAvisoDias?: number | null;
  /** La contraseña de la persona: se vuelve a pedir antes de dar de alta (reautenticación reciente). */
  clave: string;
}

/** Un token de gateway: la credencial que usa Claude Code para llegar a los servidores a través del panel. */
export interface TokenGateway {
  id: string;
  nombre: string;
  /** Nombres de los servidores a los que da acceso, o «all» para todos. */
  alcance: string[] | "all";
  creadoEn: string;
  ultimoUso: string | null;
  /** Cuándo caduca; `null` = no caduca. */
  caducaEn: string | null;
  /** Con cuántos días de antelación avisa de que caduca (3, 7, 14 o 30); `null` = sin aviso. */
  avisoDias: number | null;
  estado: "active" | "revoked" | "expired";
}

/** Antelaciones de aviso que se ofrecen (días antes de caducar): 3, 7, 14 o 30 (un mes). */
export const ANTELACIONES_AVISO = [3, 7, 14, 30] as const;
/** Antelación por defecto que propone la interfaz al marcar «avísame». */
export const ANTELACION_AVISO_DEFECTO = 7;
/** Opciones de «válido por» del token de Instagram (días); además de «personalizado». */
export const VIGENCIAS_INSTAGRAM = [30, 60, 90, 180] as const;
/** «Válido por» por defecto del token de Instagram (Instagram da unos 2 meses). */
export const VIGENCIA_INSTAGRAM_DEFECTO = 60;
/** Opciones de caducidad de un token de gateway (días), además de «no caduca» y «personalizado». */
export const VIGENCIAS_GATEWAY = [30, 90, 180, 365] as const;
/** Máximo de días que se admite en una caducidad personalizada. */
export const MAX_VIGENCIA_DIAS = 3650;

/** Caducidad de un token de gateway al crearlo. */
export interface CaducidadNuevoToken {
  /** Días que vale; `null` = no caduca. */
  dias: number | null;
  /** Antelación del aviso (3, 7, 14 o 30); `null` = sin aviso. */
  avisoDias: number | null;
}

/** Caducidad del token de Instagram de un servidor (solo se envía lo que cambia). */
export interface CaducidadInstagram {
  emitidoEn?: string | null;
  validoDias?: number;
  avisoDias?: number | null;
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

/* ------------------------------------------------------------------ */
/* Ajustes de la persona                                               */
/* ------------------------------------------------------------------ */

/** Plazos que la persona puede elegir para el borrado automático de su papelera (aprobado 2026-11-29). */
export const DIAS_PAPELERA = [7, 14, 30, 60, 90] as const;
export type DiasPapelera = (typeof DIAS_PAPELERA)[number];
/** Plazo por defecto. No hay opción «nunca»: no se conservan datos indefinidamente (RGPD art. 5.1.e). */
export const DIAS_PAPELERA_DEFECTO: DiasPapelera = 30;

/**
 * Acciones que piden una segunda confirmación y que la persona puede dejar de confirmar
 * (casilla «No volver a mostrar esta ventana»). Las acciones que NO se pueden deshacer (eliminar
 * para siempre, vaciar la papelera, borrar la cuenta, cambiar un rol de administrador) siempre
 * piden confirmación y no están en esta lista.
 */
export const CLAVES_CONFIRMACION = [
  "revocarToken",
  "revocarInvitacion",
  "enviarAPapelera",
  "desconectarServidor",
] as const;
export type ClaveConfirmacion = (typeof CLAVES_CONFIRMACION)[number];
/** `true` = pedir confirmación (valor por defecto de todas). */
export type Confirmaciones = Record<ClaveConfirmacion, boolean>;

/** Qué alertas de caducidad de tokens tiene activadas la cuenta (apagadas por defecto; se encienden solas al pedir «avísame»). */
export interface AlertasToken {
  instagram: boolean;
  gateway: boolean;
}

/** Cuándo llega el correo de «una publicación o un envío falló». */
export const MODOS_CORREO_FALLO = ["instant", "off"] as const;
export type ModoCorreoFallo = (typeof MODOS_CORREO_FALLO)[number];

/** Todos los tipos de aviso del buzón (los silenciables). */
/** (Los de caducidad de tokens no se silencian aquí: los gobiernan las alertas de tokens.) */
export const TIPOS_AVISO: readonly TipoAviso[] = [
  "two_factor_missing",
  "server_offline",
  "jobs_failed",
  "mcp_admin_token_old",
  "mcp_admin_token_no_date",
  "mcp_rotation_unfinished",
  "inactivity_unnotified",
];
/** Los que solo le salen al TITULAR (administra el servicio multiuso y las cuentas). */
export const TIPOS_AVISO_TITULAR: readonly TipoAviso[] = [
  "mcp_admin_token_old",
  "mcp_admin_token_no_date",
  "mcp_rotation_unfinished",
  "inactivity_unnotified",
];

/** Preferencias de avisos (Preferencias → Avisos). Lo crítico se ve siempre, aunque se silencie su tipo. */
export interface PreferenciasAvisos {
  /** Tipos de aviso que la persona no quiere ver en el buzón. */
  silenciados: TipoAviso[];
  /** Alertas de caducidad de tokens (de Instagram y de gateway). */
  alertasToken: AlertasToken;
  /** ¿Correo cuando un servidor suyo lleva ≥ 60 min caído? */
  correoServidorCaido: boolean;
  /** De qué servidores: `null` = todos (también los que añada después) o la lista de ids elegidos (nunca vacía). */
  correoServidorCaidoServidores: string[] | null;
  /** Correo cuando una publicación o un envío falla: al instante, resumen diario o nunca. */
  correoFalloPublicacion: ModoCorreoFallo;
}

/** Formato de hora: según el idioma, 24 h o 12 h (AM/PM). */
export const FORMATOS_HORA = ["auto", "24h", "12h"] as const;
export type FormatoHora = (typeof FORMATOS_HORA)[number];
/** Zona horaria por defecto (la de siempre en el panel). */
export const ZONA_HORARIA_DEFECTO = "Europe/Madrid";

/** Cómo ve la persona las fechas: su zona horaria (IANA) y el formato de hora. */
export interface PreferenciasPantalla {
  zonaHoraria: string;
  formatoHora: FormatoHora;
}

/** Minutos sin actividad tras los que se cierra la sesión (la persona elige; `null` = nunca). */
export const MINUTOS_INACTIVIDAD = [15, 30, 60, 480, 720, 1440] as const;
/** Qué hacer con las sesiones al cambiar la contraseña: cerrar todas (también esta), cerrar las demás o mantenerlas. */
export const MODOS_SESIONES_CLAVE = ["all", "others", "none"] as const;
export type ModoSesionesClave = (typeof MODOS_SESIONES_CLAVE)[number];

export interface PreferenciasSeguridad {
  /** Lo que sale marcado al cambiar la contraseña (la persona lo confirma en el momento). */
  sesionesAlCambiarClave: ModoSesionesClave;
  cierreInactividadMin: number | null;
  /** ¿Correo al entrar desde un dispositivo nuevo? (por defecto sí) */
  avisoDispositivoNuevo: boolean;
}

/** Proveedores con los que se puede entrar (BE-15). Apple queda fuera (ADR-026). */
export type ProveedorSocial = "google" | "microsoft" | "github";
export const PROVEEDORES_SOCIALES: readonly ProveedorSocial[] = ["google", "microsoft", "github"];

/** Qué quiere hacer la persona al pulsar el botón de un proveedor. */
export type IntencionSocial = "login" | "register" | "link";

/** Una cuenta de un proveedor vinculada a la cuenta de la persona (nunca lleva tokens del proveedor). */
export interface CuentaVinculada {
  proveedor: ProveedorSocial;
  /** Correo que dio el proveedor al vincular (puede no haber). */
  correo: string | null;
  correoVerificado: boolean;
  /** Fecha de vinculación (ISO) y última vez que se entró con ella (ISO o `null`). */
  vinculadaEn: string;
  ultimoUsoEn: string | null;
}

/** Lo que muestra «Cuentas vinculadas» en Mi cuenta. */
export interface CuentasVinculadas {
  cuentas: CuentaVinculada[];
  /** ¿Tiene contraseña? Si no, la última cuenta vinculada no se puede quitar (quedaría sin forma de entrar). */
  tieneContrasena: boolean;
  /** Proveedores que el servidor tiene activos (con claves puestas); el resto se ofrece como «próximamente». */
  disponibles: ProveedorSocial[];
}

/** Lo que el proveedor ya demostró de la persona, para precargar el registro (el correo queda fijado). */
export interface IdentidadSocial {
  proveedor: ProveedorSocial;
  correo: string | null;
  correoVerificado: boolean;
}

/** Una línea de «Actividad de mi cuenta»: lo que la propia persona ve de SU cuenta (sin IP ni intentos fallidos). */
export interface ActividadCuentaEntrada {
  id: string;
  /** Fecha y hora (ISO). */
  en: string;
  /** Código estable de la acción (`acceso.login`, `cuenta.cambiar_correo`…). */
  accion: string;
}

/** Pausa general («modo vacaciones»): `hasta` = último día de pausa (AAAA-MM-DD) o `null` = hasta que la quite. */
export interface PreferenciasPausa {
  activa: boolean;
  hasta: string | null;
}

/** Aspecto elegido y guardado en la cuenta (`null` = nada guardado: vale lo del dispositivo). */
export interface PreferenciasAspecto {
  tema: "light" | "dark" | "system" | null;
  idioma: "es" | "en" | null;
}

/** Accesibilidad guardada en la cuenta: menos animaciones, contraste alto, tamaño de texto y densidad. */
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

/** Bandeja de aprobación: orden de la lista, pestaña con la que se abre y si se recuerda el último servidor. */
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
  /** Id del servidor favorito (con el que se abren las secciones) o `null`. */
  servidorFavorito: string | null;
}

/** Valores por defecto de los tokens NUEVOS (solo rellenan el formulario de alta; `null` = no caduca / sin aviso). */
export interface PreferenciasTokens {
  gatewayDias: number | null;
  gatewayAvisoDias: number | null;
  instagramDias: number;
}

export interface AjustesUsuario {
  /** Días que una publicación está en la papelera antes de eliminarse para siempre. */
  diasPapelera: DiasPapelera;
  /** Qué acciones piden confirmación (por defecto, todas). */
  confirmaciones: Confirmaciones;
  /** Idioma de los correos que recibe la persona; `null` = sin elegir. */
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

/** Cambios parciales de los ajustes (solo se envía lo que cambia). */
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
/* Inicio de sesión en dos pasos                                       */
/* ------------------------------------------------------------------ */

/** Resultado de enviar correo y contraseña. Con 2FA activado la contraseña sola NO abre sesión. */
export type ResultadoInicioSesion =
  | { tipo: "ok"; usuario: Usuario }
  /** Correo y contraseña correctos, pero falta el código (de la aplicación o, si la eligió, el que llega por correo). */
  | { tipo: "dos_factores"; metodo?: MetodoDosFactores }
  /** Credenciales no válidas (sin decir si falló el correo o la contraseña). */
  | { tipo: "credenciales" };

/** Segundo paso: el código de 6 dígitos de la aplicación o un código de recuperación. */
/** Cómo tiene la persona su segundo factor: aplicación autenticadora (fuerte) o código por correo. */
export type MetodoDosFactores = "totp" | "email";
export type CodigoDosFactores =
  | { codigo: string }
  | { recuperacion: string }
  /** El código de 6 dígitos que llegó al correo. */
  | { codigoCorreo: string };
