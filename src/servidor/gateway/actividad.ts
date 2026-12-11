/**
 * Registro de ACTIVIDAD del gateway (BE-7, paso 7.5): qué hizo el agente. Solo metadatos (ver la tabla en
 * `bd/esquema.ts`): nunca argumentos ni respuestas de las herramientas.
 *  - Registrar NUNCA puede romper una llamada: si falla, se anota un error genérico (sin datos) y se sigue.
 *  - Se conserva `RETENCION_DIAS` días: cada cierto tiempo, al registrar, se borra lo anterior.
 */
import { registrarError } from "../registro";
import { lt } from "drizzle-orm";
import { actividadGateway } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export const RETENCION_DIAS = 90;
/** Cada cuánto se ejecuta como máximo la limpieza de actividad antigua. */
const CADA_PURGA_MS = 6 * 3_600_000;

export type ResultadoActividad = "ok" | "error" | "denegado" | "limitado";

export interface EntradaActividad {
  propietario: string;
  servidor: string;
  token: string;
  /** `acceso`: la petición ni siquiera llegó a una acción (p. ej. el servidor está desconectado). */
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
    // Sin detalles: el error podría contener datos de la petición.
    registrarError({ mensaje: "actividad_gateway_no_registrada" });
  }
}
