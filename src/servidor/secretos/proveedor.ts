/**
 * Interfaz `ProveedorSecretos` (doc 24 §11): TODO secreto del servidor se pide a través de ella.
 *
 * Por qué existe: hoy los secretos salen de variables de entorno o de ficheros de Docker; mañana
 * (hito 2) la clave maestra vendrá del guardián (un Worker de Cloudflare). Si el resto del código
 * pidiera `process.env.LO_QUE_SEA` directamente, cambiar de origen obligaría a tocar todo.
 * Con esta interfaz, solo se cambia la clase que se entrega al arrancar.
 */

/** Nombres de secretos que existen. Añadir uno nuevo exige añadirlo aquí (y al inventario del doc 24 §5). */
export type NombreSecreto =
  | "ENCRYPTION_KEY"
  | "BETTER_AUTH_SECRET"
  | "AVISOS_SIGNING_SECRET"
  | "FORMS_SIGNING_SECRET"
  | "FORMS_SIGNING_SECRET_NEXT"
  // Acceso con proveedores (BE-15, doc 20 §3.2 ter): opcionales; un proveedor sin sus dos valores queda desactivado.
  | "OAUTH_GOOGLE_CLIENT_ID"
  | "OAUTH_GOOGLE_CLIENT_SECRET"
  | "OAUTH_MICROSOFT_CLIENT_ID"
  | "OAUTH_MICROSOFT_CLIENT_SECRET"
  | "OAUTH_GITHUB_CLIENT_ID"
  | "OAUTH_GITHUB_CLIENT_SECRET";

export interface ProveedorSecretos {
  /** Devuelve el valor del secreto, o lanza `ErrorSecretoNoEncontrado` si no existe. */
  obtener(nombre: NombreSecreto): Promise<string>;
}

export class ErrorSecretoNoEncontrado extends Error {
  constructor(public readonly nombre: NombreSecreto) {
    // El mensaje dice QUÉ falta, nunca su valor.
    super(`No se encontró el secreto ${nombre}`);
    this.name = "ErrorSecretoNoEncontrado";
  }
}
