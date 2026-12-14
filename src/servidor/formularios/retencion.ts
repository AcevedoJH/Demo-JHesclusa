/**
 * Retención de los formularios públicos (BE-17; plazo decidido por el titular el 2026-12-14, doc 10 §17.7):
 *  - mensajes de contacto: 12 meses desde que se RECIBEN;
 *  - denuncias YA RESUELTAS O RECHAZADAS: 12 meses desde la DECISIÓN (no desde la recepción: así no se pierde la
 *    constancia de la decisión motivada, DSA art. 16.5, justo después de tomarla).
 * No se purgan solas las denuncias abiertas (recibida o en revisión; para esas hay un aviso a los 90 días, ver
 * `avisoDenunciasSinResolver.ts`) ni las de abuso sexual infantil (pueden requerir conservación para las
 * autoridades: se decide a mano, doc 44). Los 12 meses son criterio nuestro, a confirmar en la revisión
 * profesional (R18/R34).
 */
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { anotar } from "../auditoria";
import { denuncias, mensajesContacto } from "../bd/esquema";
import type { Servidor } from "../http/contexto";

export const MESES_RETENCION_FORMULARIOS = 12;

export async function purgarFormulariosAntiguos(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<{ contacto: number; denuncias: number }> {
  const limite = new Date(ahora);
  limite.setUTCMonth(limite.getUTCMonth() - MESES_RETENCION_FORMULARIOS);
  const m = await srv.bd
    .delete(mensajesContacto)
    .where(lte(mensajesContacto.recibidaEn, limite))
    .returning({ id: mensajesContacto.id });
  const d = await srv.bd
    .delete(denuncias)
    .where(
      and(
        // Desde la decisión; si por algún motivo no constara la fecha, desde la recepción.
        lte(sql`coalesce(${denuncias.decididaEn}, ${denuncias.recibidaEn})`, limite),
        inArray(denuncias.estado, ["resolved", "rejected"]),
        // Un aviso de abuso sexual infantil no se borra solo.
        eq(denuncias.abusoInfantil, false),
      ),
    )
    .returning({ id: denuncias.id });
  if (m.length + d.length > 0)
    await anotar(srv.bd, {
      actor: "sistema",
      accion: "formularios.purgar",
      detalles: { contacto: m.length, denuncias: d.length },
    });
  return { contacto: m.length, denuncias: d.length };
}
