/**
 * Re-confirmation of an external server. What the person signed was THAT list of tools
 * (name, description and schema) at THAT address. If the server changes it, it is no longer what was signed: it is marked
 * `requiere_reconfirmacion` and the gateway rejects it until the person reads what changed and signs again.
 * A changed description is exactly how a malicious instruction slips to the agent: that is why it counts as a change.
 */
import { and, eq } from "drizzle-orm";
import { anotar } from "../auditoria";
import { servidoresMcp } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { comparar, huellaHerramientas, type Diferencias, type HerramientaExterna } from "./huella";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/**
 * Compares what the server announces NOW with what was signed. If it changed, it marks it (only once, with its
 * audit entry) and returns the differences; otherwise `null`. Safe to repeat and to call in parallel.
 */
export async function marcarSiCambio(
  bd: Bd,
  fila: Pick<
    FilaServidor,
    | "id"
    | "propietario"
    | "huellaHerramientas"
    | "herramientasAceptadas"
    | "requiereReconfirmacion"
    | "origen"
  >,
  vivas: readonly HerramientaExterna[],
): Promise<Diferencias | null> {
  if (fila.origen !== "external") return null;
  if (fila.huellaHerramientas === huellaHerramientas(vivas)) return null;
  const dif = comparar(fila.herramientasAceptadas, vivas);
  if (!fila.requiereReconfirmacion) {
    // Only ONE request wins the mark (the others see 0 rows): the audit entry is not duplicated.
    const marcadas = await bd
      .update(servidoresMcp)
      .set({ requiereReconfirmacion: true })
      .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.requiereReconfirmacion, false)))
      .returning({ id: servidoresMcp.id });
    if (marcadas.length > 0) {
      await anotar(bd, {
        actor: "sistema",
        propietario: fila.propietario,
        accion: "servidor.requiere_reconfirmacion",
        servidor: fila.id,
        detalles: {
          anadidas: dif.anadidas.length,
          quitadas: dif.quitadas.length,
          modificadas: dif.modificadas.length,
        },
      });
    }
  }
  return dif;
}
