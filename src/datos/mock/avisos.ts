/**
 * Buzón de avisos de EJEMPLO (BE-9): simula al servidor en memoria. Los avisos se deducen de los otros datos de
 * ejemplo (cuenta, token de Instagram, servidores) con `derivarAvisos`, y «visto» / «descartado» se recuerdan en
 * memoria mientras la página siga abierta. Igual que el servidor real: una condición = un aviso (sin duplicados),
 * se resuelve sola, y lo resuelto se olvida (si vuelve, avisa como nuevo).
 *
 * Recibe una función que devuelve la fuente completa (no las piezas) para ver SIEMPRE el estado actual de los demás
 * datos de ejemplo, aunque una prueba sustituya alguno.
 */
import { derivarAvisos } from "@/lib/avisos";
import type { FuenteAvisos, FuenteDatos } from "../fuente";
import type { AvisoBuzon } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

const ORDEN = { critical: 0, warn: 1, info: 2 } as const;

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
    // Lo resuelto se olvida (solo si sabemos algo de su origen: no se borra por no saber).
    const claves = new Set(condiciones.map((c) => c.clave));
    for (const conjunto of [vistos, descartados]) {
      for (const k of [...conjunto]) {
        const origenConocido =
          k === "dos_factores" ? cuenta : k.startsWith("token") ? bandeja : secciones;
        if (origenConocido && !claves.has(k)) conjunto.delete(k);
      }
    }
    return condiciones
      .filter((c) => !descartados.has(c.clave))
      .map((c) => ({ ...c, id: c.clave, visto: vistos.has(c.clave) }))
      .sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad]);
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
    // La demo no tiene tiempo real: la interfaz vuelve a pedir la lista al cambiar de pantalla.
    suscribir() {
      return () => undefined;
    },
  };
}
