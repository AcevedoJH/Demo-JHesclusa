/**
 * SAMPLE notice inbox: simulates the server in memory. Notices are derived from the other sample data
 * (account, Instagram token, servers) with `derivarAvisos`, and "seen" / "dismissed" are remembered in
 * memory while the page stays open. Like the real server: one condition = one notice (no duplicates),
 * it resolves itself, and what is resolved is forgotten (if it returns, it warns as new).
 *
 * It receives a function that returns the complete source (not the pieces) so it ALWAYS sees the current state of the other
 * sample data, even if a test replaces one of them.
 */
import { derivarAvisos, ordenarAvisos } from "@/lib/avisos";
import type { FuenteAvisos, FuenteDatos } from "../fuente";
import type { AvisoBuzon } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export function crearFuenteAvisosMock(
  fuente: () => Pick<FuenteDatos, "cuenta" | "bandeja" | "servidores">,
  latenciaMs: number = LATENCIA_MS,
): FuenteAvisos {
  const vistos = new Set<string>();
  const descartados = new Set<string>();
  let ultimos: AvisoBuzon[] = [];

  async function calcular(): Promise<AvisoBuzon[]> {
    const f = fuente();
    const [cuenta, bandeja, secciones] = await Promise.all([
      f.cuenta.obtener().catch(() => null),
      f.bandeja.avisos().catch(() => null),
      f.servidores.secciones().catch(() => null),
    ]);
    const condiciones = derivarAvisos({
      dosFactores: cuenta ? cuenta.dosFactores : null,
      bandeja,
      secciones,
    });
    // What is resolved is forgotten (only if we know something about its origin: it is not deleted for not knowing).
    const claves = new Set(condiciones.map((c) => c.clave));
    for (const conjunto of [vistos, descartados]) {
      for (const k of [...conjunto]) {
        const origenConocido =
          k === "dos_factores" ? cuenta : k.startsWith("token") ? bandeja : secciones;
        if (origenConocido && !claves.has(k)) conjunto.delete(k);
      }
    }
    return ordenarAvisos(
      condiciones
        .filter((c) => !descartados.has(c.clave))
        .map((c) => ({ ...c, id: c.clave, visto: vistos.has(c.clave) })),
    );
  }

  const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  return {
    async listar() {
      await esperar(latenciaMs);
      ultimos = await calcular();
      return ultimos;
    },
    async marcarVistos() {
      await esperar(latenciaMs);
      for (const a of ultimos) vistos.add(a.clave);
    },
    async descartar(id) {
      await esperar(latenciaMs);
      const a = ultimos.find((x) => x.id === id);
      if (a) descartados.add(a.clave);
    },
    // The demo has no real time: the interface asks for the list again when changing screens.
    suscribir() {
      return () => undefined;
    },
  };
}
