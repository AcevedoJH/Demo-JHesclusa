/**
 * Emails the person when their account gets locked because of wrong passwords.
 *
 *   - ONLY from the 5-minute lock (10 failures in a row); the 1-minute one (5 failures) sends no email.
 *
 *   - Only if the account exists; the login response is the SAME whether it exists or not (the notice is sent "in the background",
 *     after answering, and never changes what the person trying to sign in sees).
 *   - At most ONE per hour and account: so nobody can use failures to fill another person's mailbox.
 *   - It goes to the sign-in email and, if the recovery email is confirmed and different, to that one too.
 *   - It is recorded in the account's audit trail (`acceso.bloqueo_por_intentos`), without the IP: useful for investigation.
 */
import { eq } from "drizzle-orm";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { anotar } from "../auditoria";
import { user } from "../bd/esquema";
import { mensajeIntentosFallidos } from "../correo/mensajeIntentosFallidos";
import type { Servidor } from "../http/contexto";

export const ESPERA_AVISO_INTENTOS_MS = 60 * 60_000;
/** Only warn from the 5-minute lock (10 failures): anyone mistypes 5 times, and we save quota. */
export const BLOQUEO_MINIMO_AVISO_S = 300;
const ultimoAviso = new Map<string, number>();
const pendientes = new Set<Promise<void>>();

/** Tests wait for the background notices to finish. */
export async function esperarAvisosIntentos(): Promise<void> {
  while (pendientes.size > 0) await Promise.allSettled([...pendientes]);
}

/** For tests only: forgets the notices already sent. */
export function olvidarAvisosIntentos(): void {
  ultimoAviso.clear();
}

export function avisarIntentosFallidos(
  srv: Servidor,
  correo: string,
  bloqueoSegundos: number,
  idioma: "es" | "en",
): void {
  const p = (async () => {
    if (bloqueoSegundos < BLOQUEO_MINIMO_AVISO_S) return;
    const clave = correo.toLowerCase();
    const [u] = await srv.bd.select().from(user).where(eq(user.email, clave));
    if (!u || u.estado === "blocked") return;
    const antes = ultimoAviso.get(u.id) ?? 0;
    if (Date.now() - antes < ESPERA_AVISO_INTENTOS_MS) return;
    ultimoAviso.set(u.id, Date.now());
    await anotar(srv.bd, {
      actor: u.id,
      propietario: u.id,
      accion: "acceso.bloqueo_por_intentos",
      detalles: { bloqueo_s: bloqueoSegundos },
    });
    // The person decides: if they chose a notification language, that one; otherwise the language of the screen where it failed.
    const idiomaFinal = await idiomaNotificaciones(srv.bd, u.id, idioma);
    const destinos = new Set([u.email.toLowerCase()]);
    if (u.correoRecuperacion && u.correoRecuperacionVerificado)
      destinos.add(u.correoRecuperacion.toLowerCase());
    for (const para of destinos) {
      try {
        await srv.correo.enviar(
          mensajeIntentosFallidos(para, bloqueoSegundos, idiomaFinal, srv.origenPanel),
        );
      } catch {
        // An email failure must never affect sign-in.
      }
    }
  })()
    .catch(() => undefined)
    .finally(() => pendientes.delete(p));
  pendientes.add(p);
}
