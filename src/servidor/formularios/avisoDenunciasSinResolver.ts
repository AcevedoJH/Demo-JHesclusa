/**
 * Notice to the OWNER that a report has been open for 90 days (received or under review) with no decision:
 * a report should not stay open indefinitely (DSA art. 16: handle it diligently) and, while it is
 * open, the automatic purge does not touch it. One pass a day.
 *
 * Only once per report: "already warned" is recorded in the audit trail (`denuncia.aviso_sin_resolver`, reference = id) and
 * only if the email WENT OUT; if there is no provider or it fails, it is retried on the next pass. The email carries ONLY the
 * reference (`DEN-XXXXXX`) and the days: nothing of the content nor of the reporter (this also applies to child abuse).
 */
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { anotar } from "../auditoria";
import { auditoria, denuncias, user } from "../bd/esquema";
import { correoHtml } from "../correo/plantillaHtml";
import type { Servidor } from "../http/contexto";

export const DIAS_AVISO_DENUNCIA_ABIERTA = 90;
const DIA_MS = 86_400_000;

export async function avisarDenunciasSinResolver(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<number> {
  const limite = new Date(ahora.getTime() - DIAS_AVISO_DENUNCIA_ABIERTA * DIA_MS);
  const abiertas = await srv.bd
    .select({
      id: denuncias.id,
      referencia: denuncias.referencia,
      recibidaEn: denuncias.recibidaEn,
    })
    .from(denuncias)
    .where(
      and(
        inArray(denuncias.estado, ["received", "under_review"]),
        lte(denuncias.recibidaEn, limite),
      ),
    )
    .orderBy(asc(denuncias.recibidaEn));
  if (abiertas.length === 0) return 0;

  const avisadas = new Set(
    (
      await srv.bd
        .select({ r: auditoria.referencia })
        .from(auditoria)
        .where(
          and(
            eq(auditoria.accion, "denuncia.aviso_sin_resolver"),
            inArray(
              auditoria.referencia,
              abiertas.map((x) => x.id),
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
  for (const d of abiertas) {
    if (avisadas.has(d.id)) continue;
    const dias = Math.floor((ahora.getTime() - d.recibidaEn.getTime()) / DIA_MS);
    const idioma = await idiomaNotificaciones(srv.bd, titular.id, "es");
    const texto =
      idioma === "en"
        ? `The report ${d.referencia} has been open for ${dias} days without a decision. Review it in Reports and decide (resolve or reject, with a reasoned decision).`
        : `La denuncia ${d.referencia} lleva ${dias} días abierta sin decisión. Revísala en Denuncias y decide (resolverla o rechazarla, con una decisión motivada).`;
    let entregado = false;
    try {
      entregado = (
        await srv.correo.enviar({
          para: titular.email,
          asunto:
            idioma === "en"
              ? `Report ${d.referencia} still open after ${dias} days`
              : `Denuncia ${d.referencia} aún abierta tras ${dias} días`,
          texto,
          html: correoHtml({
            idioma,
            origen: srv.origenPanel,
            titulo: idioma === "en" ? "A report is still open" : "Una denuncia sigue abierta",
            parrafos: [texto],
            boton: {
              texto: idioma === "en" ? "Open Reports" : "Abrir Denuncias",
              enlace: `${srv.origenPanel}/admin/reports`,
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
      accion: "denuncia.aviso_sin_resolver",
      referencia: d.id,
      detalles: { dias },
    });
  }
  return enviados;
}
