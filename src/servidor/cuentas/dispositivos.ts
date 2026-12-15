/**
 * Aviso de DISPOSITIVO NUEVO. Cada navegador recibe, al entrar con éxito, una cookie larga y aleatoria
 * (`jah_dispositivo`, HttpOnly, 1 año). De ella solo se guarda la HUELLA (HMAC con clave) en `dispositivos`, con un
 * resumen corto del navegador. Si la persona entra con un navegador sin cookie (o con una que no conocemos) y YA tenía
 * otros dispositivos (filas guardadas o sesiones ya abiertas en otros navegadores), se le manda un correo «nuevo
 * acceso»; el primer dispositivo de una cuenta sin nada más abierto no avisa (sería el del propio registro). El aviso es de mejor esfuerzo: nunca impide ni retrasa el acceso. No se guarda la IP.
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

/** «Firefox en Linux», «Chrome en Windows»… a partir del User-Agent (no se guarda el original). */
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
 * Se llama tras un acceso COMPLETO (con 2FA hecho). Devuelve la cookie a poner (o `null` si el navegador ya era
 * conocido). Nunca lanza: un fallo aquí no puede romper el acceso.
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
      if (vistos.length > 0) return null; // navegador conocido
    }
    // Dispositivo nuevo: cookie nueva (si traía una desconocida de otra cuenta, también se cambia).
    const valor = randomBytes(32).toString("base64url");
    const previos = await srv.bd
      .select({ n: sql<number>`count(*)` })
      .from(dispositivos)
      .where(eq(dispositivos.userId, idUsuario));
    // «Ya había otros dispositivos»: filas de `dispositivos` O sesiones abiertas de otros navegadores. Lo segundo cubre
    // a quien ya tenía sesiones abiertas antes de que existiera este aviso (nunca pasaron por aquí): sin ello, su
    // primer acceso desde un dispositivo nuevo no avisaría.
    const abiertas = await srv.bd
      .select({ n: sql<number>`count(*)` })
      .from(session)
      .where(and(eq(session.userId, idUsuario), gt(session.expiresAt, new Date())));
    // La sesión que acaba de nacer cuenta como una.
    const habia = Number(previos[0]?.n ?? 0) > 0 || Number(abiertas[0]?.n ?? 0) > 1;
    await srv.bd
      .insert(dispositivos)
      .values({ userId: idUsuario, huella: huellaDe(srv.claveSello, valor), resumen })
      .onConflictDoNothing();
    // Tope por persona: fuera los más antiguos.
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
      // La persona puede haber desactivado este correo (Mi cuenta → Seguridad): la entrada se anota igualmente.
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
