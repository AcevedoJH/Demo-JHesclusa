/**
 * EMAIL NOTICE THAT "A PUBLICATION FAILED" (Preferences → Notices). One pass every 5 minutes, WITHOUT
 * the person needing to have the panel open (the failure of 2 December was discovered late precisely because of that).
 *
 *   - It looks, on each of the person's queue servers (classic or multipurpose, connected and not disabled), at proposals in
 *     state `failed`. Only those that failed in the last 48 h count: so, when this feature is introduced, old
 *     failures do not rain emails.
 *   - "Already warned" is recorded in the audit trail (`publicacion.aviso_fallo`, reference `<server>:<proposal>`) and only if the
 *     email WAS DELIVERED; otherwise it is retried on the next pass. A proposal never warns twice.
 *   - According to the person's preference (`publication_failed_email`): `instant` = one email per pass with everything
 *     new (grouped, never one per failure); `off` = nothing. There is NO daily digest (owner's decision: it spends email quota
 *     and everything is visible in the panel) (failures stay in the inbox and in the bell).
 *   - The email carries the server, the type of sending and the reason; never the content nor recipients.
 *   - If a server does not respond, it is skipped (the "server down" alert already deals with that). Cap of people per
 *     pass so as not to use up the notice Worker's daily quota.
 */
import { and, eq, inArray, or } from "drizzle-orm";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { leerPreferencias } from "../ajustes/preferencias";
import { anotar } from "../auditoria";
import { auditoria, servidoresMcp, user } from "../bd/esquema";
import { mensajeFalloPublicacion, type FalloParaCorreo } from "../correo/mensajeFalloPublicacion";
import { clienteDe } from "../http/manejadoresCola";
import type { Servidor } from "../http/contexto";
import { registrarError } from "../registro";
import { clienteDeMultiuso, TIPO_MULTIUSO } from "./servidorMultiuso";

/** Only recent failures are warned about. */
export const HORAS_MAX_ANTIGUEDAD_FALLO = 48;
export const MAX_PERSONAS_POR_PASADA = 10;
/** Daily digest: not before this LOCAL hour (in the person's time zone) and at most once every so many hours. */
const ESPERA_MS = 4000;
const HORA_MS = 3_600_000;

export interface ResultadoAlertaFallos {
  personasAvisadas: number;
  fallosAvisados: number;
  sinEntregar: number;
}

interface FalloDetectado extends FalloParaCorreo {
  referencia: string;
  servidorId: string;
  actualizadoEn: number;
}

/** Waits at most `ESPERA_MS`: a slow MCP must not hold up the pass. */
function conLimite<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("tiempo")), ESPERA_MS)),
  ]);
}

/** A server's recent failures, in the common shape. A network error returns `null` (it is skipped). */
async function fallosDe(
  srv: Servidor,
  fila: typeof servidoresMcp.$inferSelect,
  idioma: "es" | "en",
  desde: number,
): Promise<FalloDetectado[] | null> {
  try {
    if (fila.tipo === TIPO_MULTIUSO) {
      const { cliente, perfil } = await clienteDeMultiuso(srv, fila);
      const r = await conLimite(cliente.trabajos(perfil, { estado: "failed", limite: 50 }, idioma));
      return r.jobs
        .map((j) => ({
          referencia: `${fila.id}:${j.id}`,
          servidorId: fila.id,
          servidor: fila.nombre,
          modulo: j.module,
          motivo: j.reason ?? null,
          actualizadoEn: Date.parse(j.updated_at),
        }))
        .filter((f) => f.actualizadoEn >= desde);
    }
    const r = await conLimite(clienteDe(srv, fila).listar({ estado: "failed", limite: 50 }));
    return r.jobs
      .map((j) => ({
        referencia: `${fila.id}:${j.id}`,
        servidorId: fila.id,
        servidor: fila.nombre,
        modulo: "instagram",
        motivo: j.error ?? null,
        actualizadoEn: Date.parse(j.updated_at),
      }))
      .filter((f) => f.actualizadoEn >= desde);
  } catch {
    return null;
  }
}

export async function avisarFallosDePublicacion(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoAlertaFallos> {
  const bd = srv.bd;
  const r: ResultadoAlertaFallos = { personasAvisadas: 0, fallosAvisados: 0, sinEntregar: 0 };
  const desde = ahora.getTime() - HORAS_MAX_ANTIGUEDAD_FALLO * HORA_MS;

  const filas = await bd
    .select({ s: servidoresMcp, email: user.email, estado: user.estado })
    .from(servidoresMcp)
    .innerJoin(user, eq(user.id, servidoresMcp.propietario))
    .where(
      and(
        eq(servidoresMcp.conectado, true),
        eq(servidoresMcp.desactivadoPorTitular, false),
        or(eq(servidoresMcp.tipo, TIPO_MULTIUSO), eq(servidoresMcp.tipo, "approval-queue")),
      ),
    );
  const porPersona = new Map<string, { email: string; filas: (typeof filas)[number]["s"][] }>();
  for (const f of filas) {
    if (f.estado !== "active") continue;
    const e = porPersona.get(f.s.propietario) ?? { email: f.email, filas: [] };
    e.filas.push(f.s);
    porPersona.set(f.s.propietario, e);
  }

  let personas = 0;
  for (const [id, { email, filas: servidores }] of porPersona) {
    if (personas >= MAX_PERSONAS_POR_PASADA) break;
    const prefs = await leerPreferencias(bd, id);
    const modo = prefs.notices.publication_failed_email;
    if (modo === "off") continue;

    const idioma = await idiomaNotificaciones(bd, id);
    const detectados: FalloDetectado[] = [];
    for (const fila of servidores) {
      const l = await fallosDe(srv, fila, idioma, desde);
      if (l) detectados.push(...l);
    }
    if (detectados.length === 0) continue;

    // Removes those already warned about.
    const ya = new Set(
      (
        await bd
          .select({ ref: auditoria.referencia })
          .from(auditoria)
          .where(
            and(
              eq(auditoria.accion, "publicacion.aviso_fallo"),
              inArray(
                auditoria.referencia,
                detectados.map((f) => f.referencia),
              ),
            ),
          )
      ).map((x) => x.ref),
    );
    const nuevos = detectados
      .filter((f) => !ya.has(f.referencia))
      .sort((a, b) => a.actualizadoEn - b.actualizadoEn);
    if (nuevos.length === 0) continue;

    personas++;
    let entregado = false;
    try {
      entregado = (
        await srv.correo.enviar(
          mensajeFalloPublicacion({
            para: email,
            idioma,
            origen: srv.origenPanel,
            fallos: nuevos,
          }),
        )
      ).entregado;
    } catch {
      registrarError({ mensaje: "alerta_fallo_no_enviada" });
    }
    if (!entregado) {
      r.sinEntregar++;
      continue;
    }
    r.personasAvisadas++;
    r.fallosAvisados += nuevos.length;
    for (const f of nuevos) {
      await anotar(bd, {
        actor: "sistema",
        propietario: id,
        accion: "publicacion.aviso_fallo",
        servidor: f.servidorId,
        referencia: f.referencia,
      });
    }
  }
  return r;
}
