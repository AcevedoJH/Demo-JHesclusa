/**
 * Ayudas para probar el acceso SIN navegador: una «hucha de cookies» y un generador de códigos
 * TOTP (RFC 6238) escrito aparte de la librería, para comprobar que sus códigos son los de verdad
 * (los mismos que calcularía Google Authenticator o Microsoft Authenticator).
 */
import { createHmac } from "node:crypto";
import { crearAuth, type Auth } from "@/servidor/auth/auth";
import { session } from "@/servidor/bd/esquema";
import { crearBdPrueba } from "./bdPrueba";

/** Guarda las cookies que el servidor manda (`Set-Cookie`) y las reenvía en la siguiente petición. */
export class HuchaCookies {
  private cookies = new Map<string, string>();

  /** Absorbe las cookies de una respuesta. Una cookie con `Max-Age=0` o vacía se borra. */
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

/** Código TOTP de 6 dígitos para el instante dado (por defecto, ahora), con paso de 30 s y SHA-1. */
export function codigoTotp(secretoBase32: string, ahoraMs = Date.now()): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(ahoraMs / 1000 / 30)));
  const hmac = createHmac("sha1", decodificarBase32(secretoBase32)).update(contador).digest();
  const desplazamiento = hmac[hmac.length - 1] & 0xf;
  const numero = hmac.readUInt32BE(desplazamiento) & 0x7fffffff;
  return String(numero % 1_000_000).padStart(6, "0");
}

/** Saca el secreto (base32) de la dirección `otpauth://totp/...?secret=XXXX` que se muestra como QR. */
export function secretoDeTotpUri(uri: string): string {
  const secreto = new URL(uri).searchParams.get("secret");
  if (!secreto) throw new Error("La dirección TOTP no lleva secreto");
  return secreto;
}

export const CLAVE_PRUEBA = "una-clave-larga-de-prueba-1";
export const SECRETO_PRUEBA = "secreto-de-prueba-de-better-auth-0123456789";

/** Una base de datos nueva con el módulo de acceso listo y el titular de ejemplo creado. */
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
  // Al darse de alta, la librería abre sesión automáticamente: se borra para empezar sin ninguna.
  await bd.delete(session);
  return { bd, auth, cerrar };
}
