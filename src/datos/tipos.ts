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
