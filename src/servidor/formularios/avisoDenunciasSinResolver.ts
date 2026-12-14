/**
 * Aviso al TITULAR de que una denuncia lleva 90 días abierta (recibida o en revisión) sin decisión (doc 10 §17.7):
 * una denuncia no debería quedar abierta indefinidamente (DSA art. 16: tratarla con diligencia) y, mientras está
 * abierta, la purga automática no la toca. Una pasada al día.
 *
 * Una sola vez por denuncia: «ya avisado» se apunta en la auditoría (`denuncia.aviso_sin_resolver`, referencia = id) y
 * solo si el correo SALIÓ; si no hay proveedor o falla, se reintenta en la siguiente pasada. El correo lleva SOLO la
 * referencia (`DEN-XXXXXX`) y los días: nada del contenido ni de quien denuncia (también vale para abuso infantil).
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
