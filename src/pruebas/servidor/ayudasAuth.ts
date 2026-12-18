/**
 * Helpers to test sign-in WITHOUT a browser: a "cookie jar" and a TOTP code
 * generator (RFC 6238) written separately from the library, to check that its codes are the real ones
 * (the same ones Google Authenticator or Microsoft Authenticator would compute).
 */
import { createHmac } from "node:crypto";
import { crearAuth, type Auth } from "@/servidor/auth/auth";
import { session } from "@/servidor/bd/esquema";
import { crearBdPrueba } from "./bdPrueba";

/** Keeps the cookies the server sends (`Set-Cookie`) and resends them on the next request. */
export class HuchaCookies {
  private cookies = new Map<string, string>();

  /** Absorbs the cookies of a response. A cookie with `Max-Age=0` or empty is deleted. */
  absorber(respuesta: Response): void {
    for (const linea of respuesta.headers.getSetCookie()) {
      const [par, ...atributos] = linea.split(";");
      const igual = par.indexOf("=");
      const nombre = par.slice(0, igual).trim();
      const valor = par.slice(igual + 1).trim();
      const borrar = valor === "" || atributos.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (borrar) this.cookies.delete(nombre);
      else this.cookies.set(nombre, valor);
    }
  }

  cabeceras(): Headers {
    const h = new Headers();
    if (this.cookies.size > 0) {
      h.set("cookie", [...this.cookies].map(([n, v]) => `${n}=${v}`).join("; "));
    }
    return h;
  }

  nombres(): string[] {
    return [...this.cookies.keys()];
  }
}

const ALFABETO_BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodificarBase32(texto: string): Buffer {
  let bits = "";
  for (const c of texto.replace(/=+$/, "").toUpperCase())
    bits += ALFABETO_BASE32.indexOf(c).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** 6-digit TOTP code for the given instant (default, now), with a 30 s step and SHA-1. */
export function codigoTotp(secretoBase32: string, ahoraMs = Date.now()): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(ahoraMs / 1000 / 30)));
  const hmac = createHmac("sha1", decodificarBase32(secretoBase32)).update(contador).digest();
  const desplazamiento = hmac[hmac.length - 1] & 0xf;
  const numero = hmac.readUInt32BE(desplazamiento) & 0x7fffffff;
  return String(numero % 1_000_000).padStart(6, "0");
}

/** Extracts the secret (base32) from the `otpauth://totp/...?secret=XXXX` address shown as a QR. */
export function secretoDeTotpUri(uri: string): string {
  const secreto = new URL(uri).searchParams.get("secret");
  if (!secreto) throw new Error("La dirección TOTP no lleva secreto");
  return secreto;
}

export const CLAVE_PRUEBA = "una-clave-larga-de-prueba-1";
export const SECRETO_PRUEBA = "secreto-de-prueba-de-better-auth-0123456789";

/** A new database with the sign-in module ready and the sample owner created. */
export async function crearEntornoAuth() {
  const { bd, cerrar } = await crearBdPrueba();
  const auth: Auth = crearAuth({
    bd,
    secreto: SECRETO_PRUEBA,
    urlBase: "http://localhost:3000",
    permitirAltas: true,
  });
  await auth.api.signUpEmail({
    body: { email: "titular@ejemplo.com", password: CLAVE_PRUEBA, name: "Titular" },
  });
  // On signing up, the library opens a session automatically: it is deleted to start with none.
  await bd.delete(session);
  return { bd, auth, cerrar };
}
