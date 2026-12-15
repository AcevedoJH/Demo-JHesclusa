/**
 * Acceso con proveedores (BE-15, ADR-026, doc 20 §3.2 bis y §3.2 ter): tipos comunes.
 *
 * Idea: cada proveedor (Google, Microsoft, GitHub) sabe hacer solo DOS cosas, y las dos están detrás de esta interfaz
 * para poder sustituirlo por uno simulado en las pruebas (sin red, sin claves):
 *   1. construir la dirección a la que se manda al navegador para que la persona se identifique allí, y
 *   2. cambiar el «código» que devuelve el proveedor por la identidad de la persona.
 * Todo lo demás (a quién se deja entrar, qué se vincula, qué se guarda) lo decide NUESTRO código, en `cuentas.ts`.
 */
import type { ProveedorAcceso } from "../../bd/esquema";

export type { ProveedorAcceso };

/**
 * Lo único que se recibe de un proveedor (minimización, doc 10): identificador estable, nombre y correo. Los *tokens*
 * del proveedor se usan en memoria para pedir estos datos y se DESCARTAN: nunca se guardan ni se registran.
 */
export interface IdentidadExterna {
  proveedor: ProveedorAcceso;
  /** Identificador estable de la persona en el proveedor (`sub` en Google y Microsoft, id numérico en GitHub). */
  idExterno: string;
  /** Correo que da el proveedor, ya en minúsculas, o `null` si no lo da. */
  correo: string | null;
  /**
   * ¿El proveedor garantiza que el correo es de esa persona? Google (`email_verified`) y GitHub (correo marcado como
   * verificado) sí. Microsoft NO lo garantiza (fallo «nOAuth»): para él es siempre `false`.
   */
  correoVerificado: boolean;
  nombre: string | null;
}

export interface ParametrosAutorizacion {
  /** Dirección de retorno registrada en la consola del proveedor (doc 20 §3.2 ter). */
  redirectUri: string;
  /** Valor aleatorio que el proveedor nos devuelve tal cual: demuestra que el retorno es de ESTA petición. */
  state: string;
  /** PKCE: huella (S256) del secreto que solo conoce este servidor hasta el intercambio. */
  codeChallenge: string;
}

export interface ParametrosIntercambio {
  codigo: string;
  /** PKCE: el secreto cuya huella se envió al empezar. */
  codeVerifier: string;
  redirectUri: string;
}

export interface ProveedorOAuth {
  readonly id: ProveedorAcceso;
  urlAutorizacion(p: ParametrosAutorizacion): string;
  /** Cambia el código por la identidad. Lanza `ErrorProveedor` si el proveedor lo rechaza o la respuesta no sirve. */
  identidad(p: ParametrosIntercambio): Promise<IdentidadExterna>;
}

/** El proveedor no respondió o rechazó el código. Nunca lleva datos del proveedor en el mensaje (puede acabar en logs). */
export class ErrorProveedor extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "ErrorProveedor";
  }
}

/** Qué proveedores están activos en este servidor (los que tienen sus dos secretos configurados). */
export interface RegistroProveedores {
  obtener(id: string): ProveedorOAuth | null;
  activos(): ProveedorAcceso[];
}

/** Registro vacío: sin proveedores configurados todo el acceso social queda apagado (los botones avisan). */
export const SIN_PROVEEDORES: RegistroProveedores = {
  obtener: () => null,
  activos: () => [],
};
