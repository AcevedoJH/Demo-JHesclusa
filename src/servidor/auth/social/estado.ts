/**
 * Acceso con proveedores: PKCE y cookies firmadas de vida corta.
 *
 * No hay tabla de «estados pendientes»: lo que hay que recordar entre que mandamos a la persona al proveedor y vuelve
 * (el `state`, el secreto PKCE, qué quería hacer y, si se registra, su invitación) viaja en una COOKIE firmada con
 * HMAC (HttpOnly, SameSite=Lax, 10 minutos). Si alguien la toca o caduca, se rechaza. Cada cookie lleva un «tipo» dentro
 * de la firma, así una no se puede hacer pasar por la otra.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { ProveedorAcceso } from "./tipos";

/** Qué quería hacer la persona al pulsar «Continuar con…». */
export type IntencionSocial = "login" | "register" | "link";

export const MINUTOS_ESTADO = 10;
export const MINUTOS_PRUEBA_IDENTIDAD = 15;

/** Contenido de la cookie de ida y vuelta (`jah-social`). */
export interface EstadoSocial {
  p: ProveedorAcceso;
  i: IntencionSocial;
  /** El `state` enviado al proveedor. */
  s: string;
  /** El secreto PKCE. */
  v: string;
  /** Solo en `link`: la cuenta que vincula (debe seguir siendo la de la sesión al volver). */
  u?: string;
}

/** Lo que el servidor ya comprobó del proveedor al registrarse (`jah-social-id`): se consume en `POST /auth/register`. */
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

/** Firma un contenido con caducidad. Devuelve `cuerpo.firma`, listo para ir en una cookie. */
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

/** Comprueba firma y caducidad. `null` ante cualquier cosa rara (nunca lanza). */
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

/** Valor aleatorio imposible de adivinar (32 bytes). */
export const aleatorio = (): string => b64(randomBytes(32));

/** PKCE S256: la huella pública del secreto. */
export const desafioPkce = (verificador: string): string =>
  createHash("sha256").update(verificador).digest("base64url");

/** Comparación en tiempo constante de dos textos. */
export function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
