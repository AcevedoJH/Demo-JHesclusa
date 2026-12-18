/**
 * Bandeja de DENUNCIAS de terceros para el titular (BE-17; doc 11 §8, DSA art. 16).
 *   - `GET /admin/abuse-reports?status=`          lista (las abiertas y las de abuso sexual infantil primero).
 *   - `PATCH /admin/abuse-reports/:id`            {status: under_review | resolved | rejected, decision?}.
 * El titular y los delegados con el permiso `moderation` vigente (BE-13), con 2FA.
 * Flujo: recibida → en revisión → resuelta o rechazada (final). «Resuelta» y «rechazada» exigen una DECISIÓN MOTIVADA
 * (10–1000 caracteres) porque se comunica a quien avisó (art. 16.5); si dejó correo se le escribe por `EnviadorCorreo`
 * (si no hay proveedor o falla, la decisión queda guardada igual y la respuesta dice `notified: false`).
 * La auditoría solo lleva la referencia y el estado, nunca el texto ni el correo.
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
 * Titular o delegado con permiso vigente (BE-13). Dos niveles (18/12/2026): `moderation_view` = ver las denuncias;
 * `moderation_manage` = además decidirlas y contestar a quien avisó. Un delegado NUNCA ve el correo ni el nombre de
 * quien denuncia (datos personales: si hace falta, se lo pasa al titular); la respuesta la envía el servidor.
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
  // ¿Dejó un correo para recibir la respuesta? (lo único que necesita saber un delegado)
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
      // Abiertas antes que cerradas; dentro, abuso infantil primero y las más antiguas arriba (plazo del art. 16).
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

  // Transiciones: recibida → revisión → cerrada; una cerrada no se reabre.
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

  // Comunicación a quien avisó (art. 16.5), solo al cerrar y si dejó correo.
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
