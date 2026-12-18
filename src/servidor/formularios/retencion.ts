/**
 * Retention of the public forms (the period was decided by the owner):
 *  - contact messages: 12 months from when they are RECEIVED;
 *  - reports ALREADY RESOLVED OR REJECTED: 12 months from the DECISION (not from receipt: so the record of the
 *    reasoned decision, DSA art. 16.5, is not lost right after it is taken).
 * Open reports are not purged on their own (received or under review; for those there is a notice at 90 days, see
 * `avisoDenunciasSinResolver.ts`) nor are those about child sexual abuse (they may require retention for the
 * authorities: that is decided by hand). The 12 months are our own criterion, to be confirmed in the professional
 * review.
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
        // From the decision; if for some reason the date is not recorded, from receipt.
        lte(sql`coalesce(${denuncias.decididaEn}, ${denuncias.recibidaEn})`, limite),
        inArray(denuncias.estado, ["resolved", "rejected"]),
        // A child sexual abuse report is not deleted by itself.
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
