/**
 * Inbox of third-party REPORTS for the owner (DSA art. 16).
 *   - `GET /admin/abuse-reports?status=`          list (open ones and child-sexual-abuse ones first).
 *   - `PATCH /admin/abuse-reports/:id`            {status: under_review | resolved | rejected, decision?}.
 * The owner and delegates with a standing `moderation` permission, with 2FA.
 * Flow: received → under review → resolved or rejected (final). "Resolved" and "rejected" require a REASONED DECISION
 * (10–1000 characters) because it is communicated to whoever reported (art. 16.5); if they left an email they are written to via `EnviadorCorreo`
 * (if there is no provider or it fails, the decision is stored anyway and the response says `notified: false`).
 * The audit trail only carries the reference and the state, never the text nor the email.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { denuncias } from "../bd/esquema";
import { cadenaLimpia } from "../moderacion/texto";
import { exigirPermiso } from "./permisosAdmin";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { exigirMutacion, ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";

const ESTADOS = ["received", "under_review", "resolved", "rejected"] as const;
const Consulta = z.object({ status: z.enum(ESTADOS).optional() });
const Cuerpo = z
  .object({
    status: z.enum(["under_review", "resolved", "rejected"]),
    decision: cadenaLimpia(z.string().max(1000)).optional(),
  })
  .strict();

/**
 * Owner or delegate with a standing permission. Two levels: `moderation_view` = see the reports;
 * `moderation_manage` = also decide them and reply to whoever reported. A delegate NEVER sees the email or name of
 * the reporter (personal data: if needed, they pass it to the owner); the reply is sent by the server.
 */
const exigirVer = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "moderation_view", "moderation_manage");
const exigirDecidir = (req: Request, srv: Servidor) => exigirPermiso(req, srv, "moderation_manage");

const aJson = (d: typeof denuncias.$inferSelect, esTitular: boolean) => ({
  id: d.id,
  reference: d.referencia,
  content: d.contenido,
  location: d.ubicacion,
  reason: d.motivo,
  reporter_name: esTitular ? d.nombre : null,
  reporter_email: esTitular ? d.correo : null,
  // Did they leave an email to receive the reply? (the only thing a delegate needs to know)
  reporter_reachable: Boolean(d.correo),
  child_abuse: d.abusoInfantil,
  status: d.estado,
  received_at: d.recibidaEn.toISOString(),
  decided_at: d.decididaEn ? d.decididaEn.toISOString() : null,
  decision: d.decision,
});

export async function denunciasListar(req: Request, srv: Servidor): Promise<Response> {
  const a = await exigirVer(req, srv);
  const q = Consulta.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) throw validacion([{ field: "status", code: "invalid" }]);
  const filas = await srv.bd
    .select()
    .from(denuncias)
    .where(q.data.status ? eq(denuncias.estado, q.data.status) : undefined)
    .orderBy(
      // Open before closed; within those, child abuse first and oldest on top (art. 16 deadline).
      sql`(${denuncias.estado} in ('resolved', 'rejected'))`,
      desc(denuncias.abusoInfantil),
      asc(denuncias.recibidaEn),
    )
    .limit(200);
  return json({ items: filas.map((f) => aJson(f, a.rol === "owner")) });
}

export async function denunciaDecidir(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  exigirMutacion(req, srv);
  const a = await exigirDecidir(req, srv);
  const id = p.id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw noEncontrado();
  const c = await leerJson(req, Cuerpo);
  const decision = c.decision?.trim() ?? "";
  if (c.status !== "under_review" && decision.length < 10)
    throw validacion([{ field: "decision", code: "required" }]);

  // Transitions: received → review → closed; a closed one is not reopened.
  const permitidos = c.status === "under_review" ? ["received"] : ["received", "under_review"];
  const [f] = await srv.bd
    .update(denuncias)
    .set({
      estado: c.status,
      ...(c.status === "under_review" ? {} : { decision, decididaEn: new Date() }),
    })
    .where(and(eq(denuncias.id, id), inArray(denuncias.estado, permitidos)))
    .returning();
  if (!f) {
    const [existe] = await srv.bd
      .select({ id: denuncias.id })
      .from(denuncias)
      .where(eq(denuncias.id, id));
    throw existe ? new ErrorHttp(409, "invalid_transition") : noEncontrado();
  }
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "denuncia.decidir",
    referencia: f.referencia,
    detalles: { estado: c.status },
    ip: ipDe(req),
  });

  // Communication to whoever reported (art. 16.5), only on closing and if they left an email.
  let notificado = false;
  if (c.status !== "under_review" && f.correo) {
    try {
      const r = await srv.correo.enviar({
        para: f.correo,
        tipo: "report_ack",
        asunto: `Decisión sobre tu aviso ${f.referencia}`,
        texto: `Sobre tu aviso ${f.referencia}: ${c.status === "resolved" ? "lo hemos atendido" : "no hemos actuado"}.\n\n${decision}`,
      });
      notificado = r.entregado;
    } catch {
      notificado = false;
    }
  }
  return json({ ...aJson(f, a.rol === "owner"), notified: notificado });
}
