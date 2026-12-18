/**
 * NEW DEVICE notice. Each browser receives, on a successful sign-in, a long random cookie
 * (`jah_dispositivo`, HttpOnly, 1 year). Only its FINGERPRINT (keyed HMAC) is stored in `dispositivos`, with a short
 * summary of the browser. If the person signs in with a browser without the cookie (or with one we do not know) and ALREADY had
 * other devices (stored rows or sessions already open in other browsers), a "new
 * sign-in" email is sent; the first device of an account with nothing else open does not warn (it would be the registration's own). The notice is best-effort: it never prevents or delays sign-in. The IP is not stored.
 */
import { createHmac, randomBytes } from "node:crypto";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { anotar } from "../auditoria";
import { dispositivos, session, user } from "../bd/esquema";
import { mensajeDispositivoNuevo } from "../correo/mensajeDispositivoNuevo";
import { idiomaParaCorreo, type Servidor } from "../http/contexto";
import { leerCookie } from "../http/csrf";
import { leerPreferencias } from "../ajustes/preferencias";

export const MAX_DISPOSITIVOS = 20;
const UN_ANIO_S = 365 * 24 * 60 * 60;

export const nombreCookieDispositivo = (produccion: boolean) =>
  produccion ? "__Host-jah_dispositivo" : "jah_dispositivo";

const huellaDe = (clave: Buffer, valor: string) =>
  createHmac("sha256", clave).update("jah:dispositivo:v1:").update(valor).digest("hex");

/** "Firefox on Linux", "Chrome on Windows"… from the User-Agent (the original is not stored). */
export function resumirAgente(ua: string | null): string {
  const a = ua ?? "";
  const navegador = /Edg(e|A|iOS)?\//.test(a)
    ? "Edge"
    : /OPR\/|Opera/.test(a)
      ? "Opera"
      : /Firefox\//.test(a)
        ? "Firefox"
        : /Chrome\//.test(a)
          ? "Chrome"
          : /Safari\//.test(a)
            ? "Safari"
            : "Navegador desconocido";
  const sistema = /Android/.test(a)
    ? "Android"
    : /iPhone|iPad|iOS/.test(a)
      ? "iOS"
      : /Windows/.test(a)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(a)
          ? "macOS"
          : /Linux|X11/.test(a)
            ? "Linux"
            : "";
  return (sistema ? `${navegador} en ${sistema}` : navegador).slice(0, 60);
}

/**
 * Called after a COMPLETE sign-in (2FA done). Returns the cookie to set (or `null` if the browser was already
 * known). It never throws: a failure here cannot break sign-in.
 */
export async function registrarAcceso(
  srv: Servidor,
  req: Request,
  idUsuario: string,
): Promise<string | null> {
  try {
    const nombre = nombreCookieDispositivo(srv.produccion);
    const actual = leerCookie(req.headers.get("cookie"), nombre);
    const resumen = resumirAgente(req.headers.get("user-agent"));
    if (actual && /^[A-Za-z0-9_-]{40,64}$/.test(actual)) {
      const h = huellaDe(srv.claveSello, actual);
      const vistos = await srv.bd
        .update(dispositivos)
        .set({ vistoEn: new Date() })
        .where(and(eq(dispositivos.userId, idUsuario), eq(dispositivos.huella, h)))
        .returning({ id: dispositivos.id });
      if (vistos.length > 0) return null; // known browser
    }
    // New device: new cookie (if it brought an unknown one from another account, it is also replaced).
    const valor = randomBytes(32).toString("base64url");
    const previos = await srv.bd
      .select({ n: sql<number>`count(*)` })
      .from(dispositivos)
      .where(eq(dispositivos.userId, idUsuario));
    // "There were already other devices": rows of `dispositivos` OR open sessions of other browsers. The latter covers
    // whoever already had open sessions before this notice existed (they never went through here): without it, their
    // first sign-in from a new device would not warn.
    const abiertas = await srv.bd
      .select({ n: sql<number>`count(*)` })
      .from(session)
      .where(and(eq(session.userId, idUsuario), gt(session.expiresAt, new Date())));
    // The session that has just been born counts as one.
    const habia = Number(previos[0]?.n ?? 0) > 0 || Number(abiertas[0]?.n ?? 0) > 1;
    await srv.bd
      .insert(dispositivos)
      .values({ userId: idUsuario, huella: huellaDe(srv.claveSello, valor), resumen })
      .onConflictDoNothing();
    // Cap per person: the oldest ones go.
    const todos = await srv.bd
      .select({ id: dispositivos.id })
      .from(dispositivos)
      .where(eq(dispositivos.userId, idUsuario))
      .orderBy(asc(dispositivos.vistoEn));
    if (todos.length > MAX_DISPOSITIVOS)
      await srv.bd.delete(dispositivos).where(
        inArray(
          dispositivos.id,
          todos.slice(0, todos.length - MAX_DISPOSITIVOS).map((x) => x.id),
        ),
      );

    if (habia) {
      const [persona] = await srv.bd
        .select({ correo: user.email })
        .from(user)
        .where(eq(user.id, idUsuario));
      // The person may have switched this email off (My account → Security): the sign-in is recorded all the same.
      const avisar = (await leerPreferencias(srv.bd, idUsuario)).security.new_device_alert;
      let entregado = false;
      if (persona && avisar) {
        try {
          entregado = (
            await srv.correo.enviar(
              mensajeDispositivoNuevo({
                para: persona.correo,
                resumen,
                cuando: new Date(),
                idioma: await idiomaParaCorreo(srv, req, idUsuario),
                origen: srv.origenPanel,
              }),
            )
          ).entregado;
        } catch {
          entregado = false;
        }
      }
      await anotar(srv.bd, {
        actor: "sistema",
        propietario: idUsuario,
        accion: "acceso.dispositivo_nuevo",
        detalles: { entregado, avisar },
      });
    }
    return `${nombre}=${valor}; Path=/; Max-Age=${UN_ANIO_S}; HttpOnly; SameSite=Lax${srv.produccion ? "; Secure" : ""}`;
  } catch {
    return null;
  }
}
