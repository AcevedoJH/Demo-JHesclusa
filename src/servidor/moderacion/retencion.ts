/**
 * RETENTION OF THE HISTORY OF MEASURES. Two pieces:
 *
 * 1. `purgarHistorialAntiguo`: periodic task that deletes an account's history **12 months after the penalty was
 *    LIFTED** (the last measure is a reactivation from more than 12 months ago). Owner's decision:
 *    count from when it is lifted, not from when it is imposed. Therefore:
 *      - A block (or a deletion) is NEVER lifted: its history is not purged on its own.
 *      - A suspension that has not been lifted does not count either: while it remains suspended nothing counts.
 *      - If the person is penalised again, the last measure is no longer a reactivation and the period restarts.
 *      - With warnings still in force (they expire 12 months after the last one) nothing is purged either.
 *    They are deleted together: the measures, their IP fingerprints, the evasion signals that were born from them and the statements
 *    the person wrote with that suspended account (personal data, now with no reason to be kept).
 * 2. `conservarMedida`/`soltarMedida`: the owner marks a measure as evidence (possible crime, legal request…) and
 *    WITH IT the account's whole history is kept, without limit, until they release it. The reason comes from a closed
 *    list; only "other" requires writing a note.
 */
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { anotar } from "../auditoria";
import {
  declaracionesCuenta,
  huellasPenalizacion,
  medidasCuenta,
  senalesEvasion,
  user,
} from "../bd/esquema";
import type { Servidor } from "../http/contexto";
import { avisosVigentes } from "./transiciones";

/** Months the history is kept after the penalty was lifted. */
export const MESES_RETENCION_HISTORIAL = 12;

/** Predefined reasons to keep a measure (closed list; `other` asks for a note). */
export const MOTIVOS_CONSERVACION = [
  "possible_crime",
  "legal_request",
  "court_order",
  "ongoing_investigation",
  "other",
] as const;
export type MotivoConservacion = (typeof MOTIVOS_CONSERVACION)[number];

export interface ResultadoPurgaHistorial {
  /** Accounts whose history was deleted in this pass. */
  cuentas: number;
  /** Measures deleted in total. */
  medidas: number;
}

export async function purgarHistorialAntiguo(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoPurgaHistorial> {
  const limite = new Date(ahora);
  limite.setUTCMonth(limite.getUTCMonth() - MESES_RETENCION_HISTORIAL);
  const r: ResultadoPurgaHistorial = { cuentas: 0, medidas: 0 };

  // Accounts with some reactivation from more than 12 months ago: candidates (each one is checked afterwards).
  const candidatas = await srv.bd
    .selectDistinct({ cuenta: medidasCuenta.cuenta })
    .from(medidasCuenta)
    .where(and(eq(medidasCuenta.tipo, "reactivate"), sql`${medidasCuenta.creadaEn} <= ${limite}`));

  for (const { cuenta } of candidatas) {
    await srv.bd.transaction(async (tx) => {
      // Locks the person's row if it exists (like the other measures) so as not to collide with a new measure.
      const [persona] = await tx
        .select({ estado: user.estado, avisosN: user.avisosN, ultimo: user.ultimoAvisoEn })
        .from(user)
        .where(eq(user.id, cuenta))
        .for("update");
      const historial = await tx
        .select()
        .from(medidasCuenta)
        .where(eq(medidasCuenta.cuenta, cuenta))
        .orderBy(desc(medidasCuenta.creadaEn), desc(medidasCuenta.id));
      const ultima = historial[0];
      // Only if the penalty was LIFTED more than 12 months ago and nothing reopened or protects it.
      if (!ultima || ultima.tipo !== "reactivate" || ultima.creadaEn > limite) return;
      if (historial.some((m) => m.conservarMotivo !== null)) return;
      if (persona) {
        if (persona.estado !== "active") return;
        if (avisosVigentes(persona.avisosN, persona.ultimo, ahora) > 0) return;
      }
      const ids = historial.map((m) => m.id);
      // The history is append-only: the database only allows deleting with this switch (migration 0015).
      await tx.execute(sql`select set_config('jah.retencion', 'on', true)`);
      await tx.delete(declaracionesCuenta).where(inArray(declaracionesCuenta.medida, ids));
      await tx.delete(senalesEvasion).where(inArray(senalesEvasion.medida, ids));
      await tx.delete(huellasPenalizacion).where(inArray(huellasPenalizacion.medida, ids));
      await tx.delete(medidasCuenta).where(inArray(medidasCuenta.id, ids));
      r.cuentas += 1;
      r.medidas += ids.length;
    });
  }
  if (r.cuentas > 0) {
    // Counts only: nothing that identifies anybody.
    await anotar(srv.bd, {
      actor: "sistema",
      accion: "moderacion.purgar_historial",
      detalles: { cuentas: r.cuentas, medidas: r.medidas },
    });
  }
  return r;
}

/** Marks a measure as evidence to keep. Returns `false` if the measure does not exist. */
export async function conservarMedida(
  srv: Servidor,
  idMedida: string,
  idTitular: string,
  motivo: MotivoConservacion,
  nota: string | null,
): Promise<boolean> {
  // Local switch (migration 0023): it only lets the `conservar_*` columns of the history be changed.
  const f = await srv.bd.transaction(async (tx) => {
    await tx.execute(sql`select set_config('jah.conservar', 'on', true)`);
    return tx
      .update(medidasCuenta)
      .set({
        conservarMotivo: motivo,
        conservarNota: nota,
        conservarPor: idTitular,
        conservarEn: new Date(),
      })
      .where(eq(medidasCuenta.id, idMedida))
      .returning({ id: medidasCuenta.id });
  });
  if (f.length === 0) return false;
  await anotar(srv.bd, {
    actor: idTitular,
    accion: "moderacion.conservar_medida",
    detalles: { medida: idMedida, motivo },
  });
  return true;
}

/** Removes the keep mark (the history goes back to following the normal period). */
export async function soltarMedida(
  srv: Servidor,
  idMedida: string,
  idTitular: string,
): Promise<boolean> {
  const f = await srv.bd.transaction(async (tx) => {
    await tx.execute(sql`select set_config('jah.conservar', 'on', true)`);
    return tx
      .update(medidasCuenta)
      .set({ conservarMotivo: null, conservarNota: null, conservarPor: null, conservarEn: null })
      .where(and(eq(medidasCuenta.id, idMedida), isNotNull(medidasCuenta.conservarMotivo)))
      .returning({ id: medidasCuenta.id });
  });
  if (f.length === 0) return false;
  await anotar(srv.bd, {
    actor: idTitular,
    accion: "moderacion.soltar_medida",
    detalles: { medida: idMedida },
  });
  return true;
}
