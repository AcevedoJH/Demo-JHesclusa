/**
 * Retención de los formularios públicos (BE-17, doc 10 y doc 11 §7): a los 12 meses se borran los mensajes de
 * contacto y las denuncias YA RESUELTAS O RECHAZADAS. No se purgan solas las denuncias abiertas (recibida o en
 * revisión) ni las de abuso sexual infantil (pueden requerir conservación para las autoridades). El plazo de 12
 * meses para contacto es provisional, pendiente de asesor (doc 10).
 */
import { and, eq, inArray, lte } from "drizzle-orm";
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
        lte(denuncias.recibidaEn, limite),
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
