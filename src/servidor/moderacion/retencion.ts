/**
 * RETENCIÓN DEL HISTORIAL DE MEDIDAS (BE-14, doc 11 §12.4 y doc 10). Dos piezas:
 *
 * 1. `purgarHistorialAntiguo`: tarea periódica que borra el historial de una cuenta a los **12 meses del LEVANTAMIENTO**
 *    de la sanción (la última medida es una reactivación de hace más de 12 meses). Decisión del titular (2026-12-08):
 *    contar desde que se levanta, no desde que se impone. Por eso:
 *      - Un bloqueo (o un borrado) NO se levanta nunca: su historial no se purga solo.
 *      - Una suspensión sin levantar tampoco: mientras siga suspendida no cuenta nada.
 *      - Si la persona vuelve a ser penalizada, la última medida ya no es una reactivación y el plazo se reinicia.
 *      - Con avisos todavía vigentes (caducan a los 12 meses del último) tampoco se purga.
 *    Se borran juntos: las medidas, sus huellas de IP, las señales de evasión que nacieron de ellas y las declaraciones
 *    que la persona escribió con esa cuenta suspendida (datos personales, ya sin razón de conservarse).
 * 2. `conservarMedida`/`soltarMedida`: el titular marca una medida como evidencia (posible delito, requerimiento…) y
 *    con ELLA se conserva todo el historial de esa cuenta, sin límite, hasta que él lo suelte. El motivo sale de una
 *    lista cerrada; solo «otro» obliga a escribir una nota.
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

/** Meses que se conserva el historial desde que se levantó la sanción. */
export const MESES_RETENCION_HISTORIAL = 12;

/** Motivos predefinidos para conservar una medida (lista cerrada; `other` pide una nota). */
export const MOTIVOS_CONSERVACION = [
  "possible_crime",
  "legal_request",
  "court_order",
  "ongoing_investigation",
  "other",
] as const;
export type MotivoConservacion = (typeof MOTIVOS_CONSERVACION)[number];

export interface ResultadoPurgaHistorial {
  /** Cuentas cuyo historial se borró en esta pasada. */
  cuentas: number;
  /** Medidas borradas en total. */
  medidas: number;
}

export async function purgarHistorialAntiguo(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoPurgaHistorial> {
  const limite = new Date(ahora);
  limite.setUTCMonth(limite.getUTCMonth() - MESES_RETENCION_HISTORIAL);
  const r: ResultadoPurgaHistorial = { cuentas: 0, medidas: 0 };

  // Cuentas con alguna reactivación de hace más de 12 meses: candidatas (se comprueba cada una después).
  const candidatas = await srv.bd
    .selectDistinct({ cuenta: medidasCuenta.cuenta })
    .from(medidasCuenta)
    .where(and(eq(medidasCuenta.tipo, "reactivate"), sql`${medidasCuenta.creadaEn} <= ${limite}`));

  for (const { cuenta } of candidatas) {
    await srv.bd.transaction(async (tx) => {
      // Bloquea la fila de la persona si existe (como las demás medidas) para no cruzarse con una medida nueva.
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
      // Solo si la sanción está LEVANTADA hace más de 12 meses y nada la reabrió ni la protege.
      if (!ultima || ultima.tipo !== "reactivate" || ultima.creadaEn > limite) return;
      if (historial.some((m) => m.conservarMotivo !== null)) return;
      if (persona) {
        if (persona.estado !== "active") return;
        if (avisosVigentes(persona.avisosN, persona.ultimo, ahora) > 0) return;
      }
      const ids = historial.map((m) => m.id);
      // El historial es de solo añadir: la base de datos solo deja borrar con este interruptor (migración 0015).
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
    // Solo recuentos: nada que identifique a nadie.
    await anotar(srv.bd, {
      actor: "sistema",
      accion: "moderacion.purgar_historial",
      detalles: { cuentas: r.cuentas, medidas: r.medidas },
    });
  }
  return r;
}

/** Marca una medida como evidencia que se conserva. Devuelve `false` si la medida no existe. */
export async function conservarMedida(
  srv: Servidor,
  idMedida: string,
  idTitular: string,
  motivo: MotivoConservacion,
  nota: string | null,
): Promise<boolean> {
  // Interruptor local (migración 0023): solo deja cambiar las columnas `conservar_*` del historial.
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

/** Quita la marca de conservación (el historial vuelve a seguir el plazo normal). */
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
