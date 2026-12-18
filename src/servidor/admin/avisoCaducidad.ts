/**
 * Notice to the OWNER that a delegated-admin permission expires soon (no hard cap on expiry, but a notice
 * 7 days ahead to renew it or let it lapse). One pass a day.
 *
 * Only once per grant: the `admin_grants` table is append-only, so "already notified" is recorded in the
 * audit trail (`admin.aviso_caducidad`, reference = the grant id) and only if the email WENT OUT. If there is no
 * provider or it fails, it is retried on the next pass. The email carries the person's email (the owner already
 * knows it) and the date; never passwords nor links with a token.
 */
import { and, asc, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { anotar } from "../auditoria";
import { adminGrants, auditoria, user } from "../bd/esquema";
import { fechaHoraCorreo } from "../correo/fechaHora";
import { correoHtml } from "../correo/plantillaHtml";
import type { Servidor } from "../http/contexto";

export const DIAS_AVISO_CADUCIDAD = 7;
const DIA_MS = 86_400_000;

export async function avisarCaducidades(srv: Servidor, ahora: Date = new Date()): Promise<number> {
  const limite = new Date(ahora.getTime() + DIAS_AVISO_CADUCIDAD * DIA_MS);
  const proximas = await srv.bd
    .select({ g: adminGrants, correo: user.email })
    .from(adminGrants)
    .innerJoin(user, eq(user.id, adminGrants.userId))
    .where(
      and(
        isNull(adminGrants.revocadaEn),
        gt(adminGrants.caducaEn, ahora),
        lte(adminGrants.caducaEn, limite),
      ),
    )
    .orderBy(asc(adminGrants.caducaEn));
  if (proximas.length === 0) return 0;

  const avisadas = new Set(
    (
      await srv.bd
        .select({ r: auditoria.referencia })
        .from(auditoria)
        .where(
          and(
            eq(auditoria.accion, "admin.aviso_caducidad"),
            inArray(
              auditoria.referencia,
              proximas.map((x) => x.g.id),
            ),
          ),
        )
    ).map((x) => x.r),
  );
  const [titular] = await srv.bd
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(sql`${user.rol} = 'owner'`);
  if (!titular) return 0;

  let enviados = 0;
  for (const { g, correo } of proximas) {
    if (avisadas.has(g.id)) continue;
    const cuando = g.caducaEn!;
    const permisos = g.permisos.join(", ");
    // If no language was chosen, Spanish (it is a system notice, with no screen in between).
    const idioma = await idiomaNotificaciones(srv.bd, titular.id, "es");
    const dia = fechaHoraCorreo(cuando, idioma === "en" ? "en" : "es");
    const texto =
      idioma === "en"
        ? `The admin permission of ${correo} (${permisos}) expires on ${dia}. To keep it, renew it in Users → Manage; otherwise, do nothing.`
        : `El permiso de administración de ${correo} (${permisos}) caduca el ${dia}. Si quieres que siga, renuévalo en Usuarios → Gestionar; si no, no hagas nada.`;
    let entregado = false;
    try {
      entregado = (
        await srv.correo.enviar({
          para: titular.email,
          asunto:
            idioma === "en"
              ? `An admin permission expires (${dia})`
              : `Caduca un permiso de administración (${dia})`,
          texto,
          html: correoHtml({
            idioma,
            origen: srv.origenPanel,
            titulo:
              idioma === "en"
                ? "An admin permission expires soon"
                : "Un permiso de administración caduca pronto",
            parrafos: [texto],
            boton: {
              texto: idioma === "en" ? "Open Users" : "Abrir Usuarios",
              enlace: `${srv.origenPanel}/admin/users`,
            },
          }),
          idioma,
          tipo: "moderation",
        })
      ).entregado;
    } catch {
      entregado = false;
    }
    if (!entregado) continue;
    enviados += 1;
    await anotar(srv.bd, {
      actor: "sistema",
      propietario: g.userId,
      accion: "admin.aviso_caducidad",
      referencia: g.id,
      detalles: { caduca: g.caducaEn!.toISOString() },
    });
  }
  return enviados;
}
