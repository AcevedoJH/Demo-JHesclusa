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
  const secciones: SeccionCatalogo[] = [
    {
      id: "redes-sociales",
      titulo: { es: "Redes sociales", en: "Social media" },
      servidores: [
        {
          id: "c-instagram",
          nombre: "Instagram RecuperaFit",
          descripcion: {
            es: "Cola de publicaciones de Instagram con aprobación humana.",
            en: "Instagram publishing queue with human approval.",
          },
          activado: false,
        },
      ],
    },
  ];

  return {
    async listar() {
      await esperar();
      return structuredClone(secciones);
    },
    async activar(id) {
      await esperar();
      const elemento = secciones.flatMap((s) => s.servidores).find((e) => e.id === id);
      if (!elemento) throw new ErrorFuente("no_existe");
      elemento.activado = true;
      return structuredClone(secciones);
    },
  };
}
