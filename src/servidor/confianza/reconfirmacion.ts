/**
 * Reconfirmación de un servidor externo (BE-6, paso 6.6). Lo que la persona firmó fue ESA lista de herramientas
 * (nombre, descripción y esquema) en ESA dirección. Si el servidor la cambia, deja de ser lo que se firmó: se marca
 * `requiere_reconfirmacion` y el gateway lo rechaza hasta que la persona lea lo que cambió y firme otra vez.
 * Una descripción cambiada es justo cómo se cuela una instrucción maliciosa al agente: por eso cuenta como cambio.
 */
import { and, eq } from "drizzle-orm";
import { anotar } from "../auditoria";
import { servidoresMcp } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { comparar, huellaHerramientas, type Diferencias, type HerramientaExterna } from "./huella";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/**
 * Compara lo que anuncia AHORA el servidor con lo firmado. Si cambió, lo deja marcado (una sola vez, con su
 * entrada en la auditoría) y devuelve las diferencias; si no, `null`. Seguro de repetir y de llamar en paralelo.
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
    // Solo UNA petición gana la marca (las demás ven 0 filas): la auditoría no se duplica.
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
