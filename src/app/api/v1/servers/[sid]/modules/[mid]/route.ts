/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const PUT = servir("PUT /servers/:sid/modules/:mid");
export const DELETE = servir("DELETE /servers/:sid/modules/:mid");
