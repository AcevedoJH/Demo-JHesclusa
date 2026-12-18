/**
 * Sign-in with providers: common types.
 *
 * Idea: each provider (Google, Microsoft, GitHub) knows how to do only TWO things, and both sit behind this interface
 * so it can be replaced by a simulated one in the tests (no network, no keys):
 *   1. build the address the browser is sent to so the person identifies themselves there, and
 *   2. exchange the "code" the provider returns for the person's identity.
 * Everything else (who is allowed in, what is linked, what is stored) is decided by OUR code, in `cuentas.ts`.
 */
import type { ProveedorAcceso } from "../../bd/esquema";

export type { ProveedorAcceso };

/**
 * The only thing received from a provider (data minimisation): stable identifier, name and email. The provider's
 * *tokens* are used in memory to request this data and are DISCARDED: never stored or logged.
 */
export interface IdentidadExterna {
  proveedor: ProveedorAcceso;
  /** Stable identifier of the person at the provider (`sub` in Google and Microsoft, numeric id in GitHub). */
  idExterno: string;
  /** Email the provider gives, already lowercase, or `null` if it gives none. */
  correo: string | null;
  /**
   * Does the provider guarantee the email belongs to that person? Google (`email_verified`) and GitHub (email marked as
   * verified) do. Microsoft does NOT (the "nOAuth" flaw): for it this is always `false`.
   */
  correoVerificado: boolean;
  nombre: string | null;
}

export interface ParametrosAutorizacion {
  /** Return address registered in the provider's console. */
  redirectUri: string;
  /** Random value the provider returns to us unchanged: it proves the return belongs to THIS request. */
  state: string;
  /** PKCE: fingerprint (S256) of the secret that only this server knows until the exchange. */
  codeChallenge: string;
}

export interface ParametrosIntercambio {
  codigo: string;
  /** PKCE: the secret whose fingerprint was sent at the start. */
  codeVerifier: string;
  redirectUri: string;
}

export interface ProveedorOAuth {
  readonly id: ProveedorAcceso;
  urlAutorizacion(p: ParametrosAutorizacion): string;
  /** Exchanges the code for the identity. Throws `ErrorProveedor` if the provider rejects it or the response is unusable. */
  identidad(p: ParametrosIntercambio): Promise<IdentidadExterna>;
}

/** The provider did not respond or rejected the code. It never carries provider data in the message (it may end up in logs). */
export class ErrorProveedor extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "ErrorProveedor";
  }
}

/** Which providers are active on this server (the ones with both secrets configured). */
export interface RegistroProveedores {
  obtener(id: string): ProveedorOAuth | null;
  activos(): ProveedorAcceso[];
}

/** Empty registry: with no providers configured all social sign-in is switched off (the buttons say so). */
export const SIN_PROVEEDORES: RegistroProveedores = {
  obtener: () => null,
  activos: () => [],
};
