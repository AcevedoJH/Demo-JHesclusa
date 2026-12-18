/**
 * What a SUSPENDED or BLOCKED account can do: see why and give their side.
 *
 *  - `GET  /account/status`     the state, the reason communicated to them and their statements.
 *  - `POST /account/statement`  their statement for the human review (the only written channel left to them).
 *
 * They use the LIMITED SESSION (`exigirSesionLimitada`): they work with the account in any state. Everything else in the
 * API requires an active account (`exigirSesion`) and gives `403 account_suspended`.
 *
 * What they are told (DSA art. 17): category, the explanation the owner wrote, that a PERSON decided and that they can
 * give their side. The owner's INTERNAL NOTE never leaves here.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { declaracionesCuenta, medidasCuenta, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { cadenaLimpia } from "../moderacion/texto";
import { ErrorHttp, noEncontrado } from "./errores";
import { exigirSesionLimitada, ipDe, json, leerJson, type Servidor } from "./contexto";

/** Maximum statements per measure (prevents the channel being used to flood the owner). */
export const DECLARACIONES_MAX = 3;
const Declaracion = z.object({ text: cadenaLimpia(z.string().trim().min(20).max(2000)) }).strict();

/** The standing measure: the account's latest suspension or block (the one behind the current state). */
async function medidaVigente(srv: Servidor, idCuenta: string) {
  const [m] = await srv.bd
    .select()
    .from(medidasCuenta)
    .where(
      and(eq(medidasCuenta.cuenta, idCuenta), inArray(medidasCuenta.tipo, ["suspend", "block"])),
    )
    .orderBy(desc(medidasCuenta.creadaEn), desc(medidasCuenta.id))
    .limit(1);
  return m ?? null;
}

/** `GET /account/status`. */
export async function cuentaEstado(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesionLimitada(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw noEncontrado();
  if (u.estado === "active") return json({ status: "active", warnings: u.avisosN });
  const m = await medidaVigente(srv, u.id);
  const dichas = m
    ? await srv.bd
        .select()
        .from(declaracionesCuenta)
        .where(and(eq(declaracionesCuenta.cuenta, u.id), eq(declaracionesCuenta.medida, m.id)))
        .orderBy(asc(declaracionesCuenta.creadaEn))
    : [];
  return json({
    status: u.estado,
    warnings: u.avisosN,
    measure: m && {
      type: m.tipo,
      category: m.categoria,
      explanation: m.explicacion,
      decided_at: m.creadaEn.toISOString(),
      // Mandatory to say so (GDPR art. 22): the decision is not taken by a machine.
      decided_by_person: true,
    },
    statements: dichas.map((d) => ({
      id: d.id,
      text: d.texto,
      created_at: d.creadaEn.toISOString(),
    })),
    can_submit_statement: dichas.length < DECLARACIONES_MAX,
    statements_max: DECLARACIONES_MAX,
  });
}

/** `POST /account/statement {text}`. */
export async function cuentaDeclaracion(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesionLimitada(req, srv);
  const { text } = await leerJson(req, Declaracion);
  const creada = await srv.bd.transaction(async (tx) => {
    // The account is locked while counting: two sends at once do not skip the maximum.
    const [u] = await tx.select().from(user).where(eq(user.id, s.idUsuario)).for("update");
    if (!u) throw noEncontrado();
    if (u.estado === "active") throw new ErrorHttp(409, "not_suspended");
    const [m] = await tx
      .select()
      .from(medidasCuenta)
      .where(and(eq(medidasCuenta.cuenta, u.id), inArray(medidasCuenta.tipo, ["suspend", "block"])))
      .orderBy(desc(medidasCuenta.creadaEn), desc(medidasCuenta.id))
      .limit(1);
    if (!m) throw new ErrorHttp(409, "not_suspended");
    const ya = await tx
      .select({ id: declaracionesCuenta.id })
      .from(declaracionesCuenta)
      .where(and(eq(declaracionesCuenta.cuenta, u.id), eq(declaracionesCuenta.medida, m.id)));
    if (ya.length >= DECLARACIONES_MAX) throw new ErrorHttp(409, "limit_reached");
    const [fila] = await tx
      .insert(declaracionesCuenta)
      .values({ cuenta: u.id, medida: m.id, texto: text })
      .returning();
    // Metadata only: the text is in its table, not in the audit trail.
    await anotar(tx as unknown as Bd, {
      actor: u.id,
      propietario: u.id,
      accion: "cuenta.declaracion",
      referencia: m.id,
      detalles: { caracteres: text.length },
      ip: ipDe(req),
    });
    return fila;
  });
  return json({ id: creada.id, created_at: creada.creadaEn.toISOString() }, 201);
}
