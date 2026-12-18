/**
 * Gateway ACTIVITY log: what the agent did. Metadata only (see the table in
 * `bd/esquema.ts`): never arguments nor tool responses.
 *  - Logging can NEVER break a call: if it fails, a generic error is noted (no data) and execution continues.
 *  - It is kept `RETENCION_DIAS` days: every so often, when logging, anything older is deleted.
 */
import { registrarError } from "../registro";
import { lt } from "drizzle-orm";
import { actividadGateway } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export const RETENCION_DIAS = 90;
/** How often at most the cleanup of old activity runs. */
const CADA_PURGA_MS = 6 * 3_600_000;

export type ResultadoActividad = "ok" | "error" | "denegado" | "limitado";

export interface EntradaActividad {
  propietario: string;
  servidor: string;
  token: string;
  /** `acceso` (access): the request did not even reach an action (e.g. the server is disconnected). */
  accion: "tools/list" | "tools/call" | "limitado" | "acceso";
  herramienta?: string;
  resultado: ResultadoActividad;
  duracionMs?: number;
  codigo?: string;
}

const ultimaPurga = new WeakMap<Bd, number>();

export async function purgarActividad(bd: Bd, ahora: number = Date.now()): Promise<void> {
  const limite = new Date(ahora - RETENCION_DIAS * 86_400_000);
  await bd.delete(actividadGateway).where(lt(actividadGateway.cuando, limite));
}

export async function registrarActividad(
  bd: Bd,
  e: EntradaActividad,
  ahora: number = Date.now(),
): Promise<void> {
  try {
    await bd.insert(actividadGateway).values({
      cuando: new Date(ahora),
      propietario: e.propietario,
      servidor: e.servidor,
      token: e.token,
      accion: e.accion,
      herramienta: e.herramienta ?? null,
      resultado: e.resultado,
      duracionMs: e.duracionMs ?? null,
      codigo: e.codigo ?? null,
    });
    const previa = ultimaPurga.get(bd);
    if (previa === undefined || ahora - previa >= CADA_PURGA_MS) {
      ultimaPurga.set(bd, ahora);
      await purgarActividad(bd, ahora);
    }
  } catch {
    // No details: the error could contain request data.
    registrarError({ mensaje: "actividad_gateway_no_registrada" });
  }
}
