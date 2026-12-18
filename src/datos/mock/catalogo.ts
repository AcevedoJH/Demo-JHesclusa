/**
 * Catalogue of PLATFORM servers, SAMPLE (mock). They are created and operated by the owner, by
 * task sections. Activating them requires no trust declaration.
 */
import { ErrorFuente } from "../errores";
import type { FuenteCatalogo } from "../fuente";
import type { SeccionCatalogo } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export function crearFuenteCatalogoMock(latenciaMs: number = LATENCIA_MS): FuenteCatalogo {
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latenciaMs));
  const nombres = new Set<string>();
  // Only the multipurpose server. The owner's Instagram one is PRIVATE: they add it themself on their account.
  const secciones: SeccionCatalogo[] = [
    {
      id: "multiuso",
      titulo: { es: "Multiuso (configurable)", en: "Multi-purpose (configurable)" },
      servidores: [
        {
          id: "c-multiuso",
          nombre: "Servidor multiuso",
          descripcion: {
            es: "Un servidor de la plataforma que configuras a tu gusto: eliges módulos y tu agente solo ve las herramientas que actives. Sin añadir servidores externos.",
            en: "A platform server you configure to your taste: choose modules and your agent only sees the tools you turn on. No external servers needed.",
          },
          activado: false,
          configurable: true,
          ejemplo: true,
        },
      ],
    },
  ];

  return {
    async listar() {
      await esperar();
      return structuredClone(secciones);
    },
    async activar(id, nombre = "") {
      await esperar();
      const elemento = secciones.flatMap((s) => s.servidores).find((e) => e.id === id);
      if (!elemento) throw new ErrorFuente("no_existe");
      // Same rules as the server: name of 1 to 40 characters and unique (case-insensitive).
      const limpio = nombre.trim();
      if (elemento.configurable) {
        if ([...limpio].length < 1 || [...limpio].length > 40) throw new ErrorFuente("validacion");
        if (nombres.has(limpio.toLowerCase())) throw new ErrorFuente("estado");
        nombres.add(limpio.toLowerCase());
      }
      elemento.activado = true;
      // In the demo no real server is created to take the person to.
      return { secciones: structuredClone(secciones), servidorId: null };
    },
  };
}
