/**
 * Avisa por correo a la persona cuando su cuenta se bloquea por contraseñas incorrectas (2026-12-11).
 *
 *   - SOLO desde el bloqueo de 5 min (10 fallos seguidos); el de 1 min (5 fallos) no manda correo (2026-12-12).
 *
 *   - Solo si la cuenta existe; la respuesta del login es la MISMA exista o no (el aviso se envía «en segundo plano»,
 *     después de contestar, y nunca cambia lo que ve quien intenta entrar).
 *   - Como mucho UNO por hora y cuenta: así nadie puede usar los fallos para llenar el buzón de otra persona.
 *   - Va al correo de acceso y, si lo tiene confirmado y es otro, también al de recuperación.
 *   - Queda anotado en la auditoría de la cuenta (`acceso.bloqueo_por_intentos`), sin IP: útil para investigar.
 */
import { eq } from "drizzle-orm";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { anotar } from "../auditoria";
import { user } from "../bd/esquema";
import { mensajeIntentosFallidos } from "../correo/mensajeIntentosFallidos";
import type { Servidor } from "../http/contexto";

export const ESPERA_AVISO_INTENTOS_MS = 60 * 60_000;
/** Solo se avisa desde el bloqueo de 5 minutos (10 fallos): con 5 fallos cualquiera se equivoca y ahorramos cuota. */
export const BLOQUEO_MINIMO_AVISO_S = 300;
const ultimoAviso = new Map<string, number>();
const pendientes = new Set<Promise<void>>();

/** Las pruebas esperan a que terminen los avisos en segundo plano. */
export async function esperarAvisosIntentos(): Promise<void> {
  while (pendientes.size > 0) await Promise.allSettled([...pendientes]);
}

/** Solo para pruebas: olvida los avisos ya enviados. */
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
    // La persona manda: si eligió idioma de notificaciones, ese; si no, el de la pantalla desde la que se falló.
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
        // Un fallo de correo nunca debe afectar al acceso.
      }
    }
  })()
    .catch(() => undefined)
    .finally(() => pendientes.delete(p));
  pendientes.add(p);
}
