/**
 * Sign-in with providers: PKCE and short-lived signed cookies.
 *
 * There is no table of "pending states": whatever must be remembered between sending the person to the provider and
 * their return (the `state`, the PKCE secret, what they wanted to do and, if registering, their invitation) travels in a COOKIE
 * signed with HMAC (HttpOnly, SameSite=Lax, 10 minutes). If someone tampers with it or it expires, it is rejected. Each cookie
 * carries a "type" inside the signature, so one cannot be passed off as the other.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { ProveedorAcceso } from "./tipos";

/** What the person wanted to do when pressing "Continue with…". */
export type IntencionSocial = "login" | "register" | "link";

export const MINUTOS_ESTADO = 10;
export const MINUTOS_PRUEBA_IDENTIDAD = 15;

/** Content of the round-trip cookie (`jah-social`). */
export interface EstadoSocial {
  p: ProveedorAcceso;
  i: IntencionSocial;
  /** The `state` sent to the provider. */
  s: string;
  /** The PKCE secret. */
  v: string;
  /** Only for `link`: the account that is linking (it must still be the session's account on return). */
  u?: string;
}

/** What the server has already verified with the provider when registering (`jah-social-id`): consumed in `POST /auth/register`. */
export interface PruebaIdentidad {
  p: ProveedorAcceso;
  id: string;
  correo: string | null;
  verificado: boolean;
}

type Tipo = "estado" | "identidad";

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function firma(clave: Buffer, tipo: Tipo, cuerpo: string): string {
  return createHmac("sha256", clave)
    .update(`jah:social:${tipo}:`)
    .update(cuerpo)
    .digest("base64url");
}

/** Signs a content with an expiry. Returns `body.signature`, ready to go in a cookie. */
export function sellar(
  clave: Buffer,
  tipo: Tipo,
  datos: object,
  minutos: number,
  ahora = Date.now(),
): string {
  const cuerpo = b64(JSON.stringify({ d: datos, e: ahora + minutos * 60_000 }));
  return `${cuerpo}.${firma(clave, tipo, cuerpo)}`;
}

/** Checks signature and expiry. `null` for anything odd (never throws). */
export function abrir<T>(
  clave: Buffer,
  tipo: Tipo,
  texto: string | null,
  ahora = Date.now(),
): T | null {
  if (!texto) return null;
  const punto = texto.lastIndexOf(".");
  if (punto <= 0) return null;
  const cuerpo = texto.slice(0, punto);
  const recibida = Buffer.from(texto.slice(punto + 1));
  const esperada = Buffer.from(firma(clave, tipo, cuerpo));
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;
  try {
    const { d, e } = JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8")) as {
      d: T;
      e: number;
    };
    return typeof e === "number" && e > ahora ? d : null;
  } catch {
    return null;
  }
}

/** Random, unguessable value (32 bytes). */
export const aleatorio = (): string => b64(randomBytes(32));

/** PKCE S256: the public fingerprint of the secret. */
export const desafioPkce = (verificador: string): string =>
  createHash("sha256").update(verificador).digest("base64url");

/** Constant-time comparison of two texts. */
export function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
