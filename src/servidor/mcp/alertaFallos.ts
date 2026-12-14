/**
 * AVISO POR CORREO DE «UNA PUBLICACIÓN FALLÓ» (Preferencias → Avisos, 2026-12-14). Una pasada cada 5 minutos, SIN
 * necesidad de que la persona tenga el panel abierto (el fallo del 2/12 se descubrió tarde justo por eso).
 *
 *   - Mira, en cada servidor con cola de la persona (clásico o multiuso, conectado y no desactivado), las propuestas en
 *     estado `failed`. Solo cuentan las que fallaron en las últimas 48 h: así, al estrenar esta función, no llueven
 *     correos de fallos antiguos.
 *   - «Ya avisado» se apunta en la auditoría (`publicacion.aviso_fallo`, referencia `<servidor>:<propuesta>`) y solo si el
 *     correo SE ENTREGÓ; si no, se reintenta en la pasada siguiente. Una propuesta nunca avisa dos veces.
 *   - Según la preferencia de la persona (`publication_failed_email`): `instant` = un correo por pasada con todo lo
 *     nuevo (agrupado, nunca uno por fallo); `daily` = un resumen al día, a partir de las 07:00 de SU zona horaria y como mucho una vez
 *     cada 20 h; `off` = nada (los fallos siguen en la bandeja y en la campana).
 *   - El correo lleva el servidor, el tipo de envío y el motivo; nunca el contenido ni destinatarios.
 *   - Si un servidor no responde, se salta (de eso ya se ocupa la alerta de «servidor caído»). Límite de personas por
 *     pasada para no agotar la cuota diaria del Worker de avisos.
 */
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { horaEnZona, leerPreferencias } from "../ajustes/preferencias";
import { anotar } from "../auditoria";
import { auditoria, servidoresMcp, user } from "../bd/esquema";
import { mensajeFalloPublicacion, type FalloParaCorreo } from "../correo/mensajeFalloPublicacion";
import { clienteDe } from "../http/manejadoresCola";
import type { Servidor } from "../http/contexto";
import { registrarError } from "../registro";
import { clienteDeMultiuso, TIPO_MULTIUSO } from "./servidorMultiuso";

/** Solo se avisa de fallos recientes. */
export const HORAS_MAX_ANTIGUEDAD_FALLO = 48;
export const MAX_PERSONAS_POR_PASADA = 10;
/** Resumen diario: no antes de esta hora LOCAL (en la zona horaria de la persona) y como mucho una vez cada tantas horas. */
export const HORA_RESUMEN = 7;
export const HORAS_ENTRE_RESUMENES = 20;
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

/** Espera como mucho `ESPERA_MS`: un MCP lento no debe frenar la pasada. */
function conLimite<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("tiempo")), ESPERA_MS)),
  ]);
}

/** Los fallos recientes de un servidor, con la forma común. Un error de red devuelve `null` (se salta). */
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

    // Resumen diario: no antes de la hora fijada y no más de uno cada ~20 h.
    if (modo === "daily") {
      if (horaEnZona(ahora, prefs.display.time_zone) < HORA_RESUMEN) continue;
      const [ultimo] = await bd
        .select({ cuando: auditoria.cuando })
        .from(auditoria)
        .where(
          and(eq(auditoria.accion, "publicacion.resumen_fallos"), eq(auditoria.propietario, id)),
        )
        .orderBy(desc(auditoria.cuando))
        .limit(1);
      if (ultimo && ahora.getTime() - ultimo.cuando.getTime() < HORAS_ENTRE_RESUMENES * HORA_MS)
        continue;
    }
    const idioma = await idiomaNotificaciones(bd, id);
    const detectados: FalloDetectado[] = [];
    for (const fila of servidores) {
      const l = await fallosDe(srv, fila, idioma, desde);
      if (l) detectados.push(...l);
    }
    if (detectados.length === 0) continue;

    // Quita los que ya se avisaron.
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
            modo,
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
    if (modo === "daily") {
      await anotar(bd, { actor: "sistema", propietario: id, accion: "publicacion.resumen_fallos" });
    }
  }
  return r;
}
