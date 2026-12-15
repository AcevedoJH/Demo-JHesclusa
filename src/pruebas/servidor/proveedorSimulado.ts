/**
 * Proveedor de acceso SIMULADO para las pruebas (BE-15): sin red y sin claves. Hace lo que haría uno de verdad:
 * guarda el `state` y la huella PKCE al construir la dirección, y al cambiar el código comprueba el secreto PKCE.
 */
import { createHash } from "node:crypto";
import {
  ErrorProveedor,
  type IdentidadExterna,
  type ProveedorAcceso,
  type ProveedorOAuth,
  type RegistroProveedores,
} from "@/servidor/auth/social/tipos";

export class ProveedorSimulado implements ProveedorOAuth {
  /** Códigos que «ha emitido» el proveedor → identidad de quien se identificó. */
  private codigos = new Map<string, IdentidadExterna>();
  private desafios = new Map<string, string>(); // state → code_challenge
  ultimaUrl: URL | null = null;
  roto = false;

  constructor(readonly id: ProveedorAcceso = "google") {}

  urlAutorizacion(p: { redirectUri: string; state: string; codeChallenge: string }): string {
    this.desafios.set(p.state, p.codeChallenge);
    this.ultimaUrl = new URL("https://proveedor.simulado/autorizar");
    this.ultimaUrl.searchParams.set("redirect_uri", p.redirectUri);
    this.ultimaUrl.searchParams.set("state", p.state);
    this.ultimaUrl.searchParams.set("code_challenge", p.codeChallenge);
    return this.ultimaUrl.toString();
  }

  /** La persona se identifica en el proveedor: devuelve el `code` con el que volvería el navegador. */
  emitirCodigo(identidad: Partial<IdentidadExterna> & { idExterno: string }): string {
    const codigo = `codigo-${this.codigos.size + 1}`;
    this.codigos.set(codigo, {
      proveedor: this.id,
      correo: null,
      correoVerificado: false,
      nombre: null,
      ...identidad,
    });
    return codigo;
  }

  async identidad(p: {
    codigo: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<IdentidadExterna> {
    if (this.roto) throw new ErrorProveedor("sin_respuesta");
    const i = this.codigos.get(p.codigo);
    if (!i) throw new ErrorProveedor("http_400");
    this.codigos.delete(p.codigo); // un código sirve una sola vez
    // PKCE: la huella del secreto que llega debe ser la que se mandó al empezar.
    const huella = createHash("sha256").update(p.codeVerifier).digest("base64url");
    if (![...this.desafios.values()].includes(huella)) throw new ErrorProveedor("pkce");
    return i;
  }
}

export const registroDe = (...proveedores: ProveedorSimulado[]): RegistroProveedores => ({
  obtener: (id) => proveedores.find((p) => p.id === id) ?? null,
  activos: () => proveedores.map((p) => p.id),
});
