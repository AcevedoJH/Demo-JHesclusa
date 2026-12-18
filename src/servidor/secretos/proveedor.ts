/**
 * `ProveedorSecretos` interface: EVERY server secret is requested through it.
 *
 * Why it exists: today secrets come from environment variables or Docker files; tomorrow the master key
 * will come from a remote guardian (a Cloudflare Worker). If the rest of the code asked for
 * `process.env.WHATEVER` directly, changing the source would mean touching everything.
 * With this interface, only the class handed over at startup changes.
 */

/** Names of the secrets that exist. Adding a new one requires adding it here (and to the secrets inventory). */
export type NombreSecreto =
  | "ENCRYPTION_KEY"
  | "BETTER_AUTH_SECRET"
  | "AVISOS_SIGNING_SECRET"
  | "FORMS_SIGNING_SECRET"
  | "FORMS_SIGNING_SECRET_NEXT"
  // Sign-in with providers: optional; a provider without both of its values stays disabled.
  | "OAUTH_GOOGLE_CLIENT_ID"
  | "OAUTH_GOOGLE_CLIENT_SECRET"
  | "OAUTH_MICROSOFT_CLIENT_ID"
  | "OAUTH_MICROSOFT_CLIENT_SECRET"
  | "OAUTH_GITHUB_CLIENT_ID"
  | "OAUTH_GITHUB_CLIENT_SECRET";

export interface ProveedorSecretos {
  /** Returns the secret's value, or throws `ErrorSecretoNoEncontrado` if it does not exist. */
  obtener(nombre: NombreSecreto): Promise<string>;
}

export class ErrorSecretoNoEncontrado extends Error {
  constructor(public readonly nombre: NombreSecreto) {
    // The message says WHAT is missing, never its value.
    super(`No se encontró el secreto ${nombre}`);
    this.name = "ErrorSecretoNoEncontrado";
  }
}
