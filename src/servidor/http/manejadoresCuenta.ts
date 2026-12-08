/**
 * Lo que una cuenta SUSPENDIDA o BLOQUEADA sí puede hacer (BE-16 b5; doc 11 §6 y §12): ver por qué y dar su versión.
 *
 *  - `GET  /account/status`     el estado, el motivo que se le comunicó y sus declaraciones.
 *  - `POST /account/statement`  su declaración para la revisión humana (único canal escrito que le queda).
 *
 * Usan la SESIÓN LIMITADA (`exigirSesionLimitada`): funcionan con la cuenta en cualquier estado. Todo lo demás de la
 * API exige cuenta activa (`exigirSesion`) y da `403 account_suspended`.
 *
 * Qué se le cuenta (DSA art. 17): categoría, la explicación que escribió el titular, que decidió UNA PERSONA y que puede
 * dar su versión. La NOTA INTERNA del titular no sale nunca de aquí.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { declaracionesCuenta, medidasCuenta, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { cadenaLimpia } from "../moderacion/texto";
import { ErrorHttp, noEncontrado } from "./errores";
import { exigirSesionLimitada, ipDe, json, leerJson, type Servidor } from "./contexto";

/** Máximo de declaraciones por medida (evita que el canal se use para inundar al titular). */
export const DECLARACIONES_MAX = 3;
const Declaracion = z.object({ text: cadenaLimpia(z.string().trim().min(20).max(2000)) }).strict();

/** La medida vigente: la última suspensión o bloqueo de la cuenta (la que motiva el estado actual). */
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
      // Obligatorio decirlo (RGPD art. 22): la decisión no la toma una máquina.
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
    // La cuenta se bloquea mientras se cuenta: dos envíos a la vez no se saltan el máximo.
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
    // Solo metadatos: el texto está en su tabla, no en la auditoría.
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
