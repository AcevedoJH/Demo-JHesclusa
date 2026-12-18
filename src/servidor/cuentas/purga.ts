/**
 * REAL PURGE of the accounts that asked to be deleted. It runs by itself every hour (`arranque.ts`)
 * and deletes the accounts whose `baja_programada_en` date has passed.
 *
 * What it does with each due account, in this order:
 *  1. Checks again that it CAN be deleted: active, not the owner, no warnings and no suspension or block in its
 *     history. If not (for example, it was penalised afterwards), it is not touched: a penalised account is untouchable.
 *  2. Removes its profiles in the multipurpose MCP. If the MCP does not answer NOTHING is deleted (the person's credentials and
 *     data would stay alive there with no owner): the account remains and is retried on the next pass.
 *  3. In ONE transaction (with the row locked) it revokes its trust declarations and deletes the account. The deletion
 *     cascades to sessions, servers, tokens, notices and settings.
 *  4. Closes the live connections and leaves an entry in the audit trail (without the person's email or data).
 *
 * What is KEPT on purpose, because it does not hang from the account by a foreign key: the age
 * declaration, the trust declarations (revoked) and the history of measures. The privacy policy says so.
 */
import { registrarError } from "../registro";
import { and, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { anotar } from "../auditoria";
import { medidasCuenta, servidoresMcp, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { revocarDeclaraciones } from "../confianza/sello";
import { poolDe } from "../gateway/traductor";
import type { Servidor } from "../http/contexto";
import { darDeBajaPerfilMultiuso } from "../mcp/servidorMultiuso";

export interface ResultadoPurga {
  /** Accounts deleted in this pass. */
  purgadas: number;
  /** Due accounts that could not be deleted now (MCP not answering): they are retried. */
  pendientes: number;
  /** Due accounts that are NOT deleted because they no longer meet the conditions (penalised, owner…). */
  omitidas: number;
}

/** Does it have or did it have a penalty? (the same rule as the deletion and as the database trigger). */
async function conPenalizacion(bd: Bd, id: string, avisos: number): Promise<boolean> {
  if (avisos > 0) return true;
  const [h] = await bd
    .select({ id: medidasCuenta.id })
    .from(medidasCuenta)
    .where(and(eq(medidasCuenta.cuenta, id), inArray(medidasCuenta.tipo, ["suspend", "block"])))
    .limit(1);
  return h !== undefined;
}

export async function purgarBajasVencidas(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoPurga> {
  const r: ResultadoPurga = { purgadas: 0, pendientes: 0, omitidas: 0 };
  const vencidas = await srv.bd
    .select()
    .from(user)
    .where(and(isNotNull(user.bajaProgramadaEn), lte(user.bajaProgramadaEn, ahora)));

  for (const u of vencidas) {
    if (
      u.rol === "owner" ||
      u.estado !== "active" ||
      (await conPenalizacion(srv.bd, u.id, u.avisosN))
    ) {
      r.omitidas++;
      continue;
    }
    const suyos = await srv.bd
      .select()
      .from(servidoresMcp)
      .where(eq(servidoresMcp.propietario, u.id));
    try {
      for (const s of suyos) await darDeBajaPerfilMultiuso(srv, s);
    } catch {
      r.pendientes++;
      registrarError({ mensaje: "purga_mcp_sin_respuesta" });
      continue;
    }
    const borrada = await srv.bd.transaction(async (tx) => {
      // Checked again with the row locked: if in between it was cancelled or penalised, it is not deleted.
      const [f] = await tx.select().from(user).where(eq(user.id, u.id)).for("update");
      if (
        !f ||
        !f.bajaProgramadaEn ||
        f.bajaProgramadaEn > ahora ||
        f.estado !== "active" ||
        f.avisosN > 0 ||
        (await conPenalizacion(tx as unknown as Bd, f.id, f.avisosN))
      )
        return false;
      for (const s of suyos) await revocarDeclaraciones(tx as unknown as Bd, s.id, ahora);
      await tx.delete(user).where(eq(user.id, u.id));
      return true;
    });
    if (!borrada) {
      r.omitidas++;
      continue;
    }
    for (const s of suyos) {
      srv.eventos.pausar(s.id);
      await poolDe(srv).cerrarServidor(s.id);
    }
    await anotar(srv.bd, {
      actor: "sistema",
      propietario: u.id,
      accion: "cuenta.purgar",
      detalles: { servidores: suyos.length },
    });
    r.purgadas++;
  }
  return r;
}
