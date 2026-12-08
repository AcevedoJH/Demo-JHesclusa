/**
 * Catálogo de servidores de la PLATAFORMA, de EJEMPLO (mock). Los crea y opera el titular, por
 * secciones de tareas (doc 09 y doc 12 §2). Activarlos no requiere declaración de confianza.
 */
import { ErrorFuente } from "../errores";
import type { FuenteCatalogo } from "../fuente";
import type { SeccionCatalogo } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export function crearFuenteCatalogoMock(latenciaMs: number = LATENCIA_MS): FuenteCatalogo {
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latenciaMs));
  const nombres = new Set<string>();
  // Solo el servidor multiuso (doc 28). El de Instagram del titular es PRIVADO: lo añade él en su cuenta.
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
      // Mismas reglas que el servidor: nombre de 1 a 40 caracteres y único (sin distinguir mayúsculas).
      const limpio = nombre.trim();
      if (elemento.configurable) {
        if ([...limpio].length < 1 || [...limpio].length > 40) throw new ErrorFuente("validacion");
        if (nombres.has(limpio.toLowerCase())) throw new ErrorFuente("estado");
        nombres.add(limpio.toLowerCase());
      }
      elemento.activado = true;
      // En la demo no se crea un servidor real a donde llevar a la persona.
      return { secciones: structuredClone(secciones), servidorId: null };
    },
  };
}
