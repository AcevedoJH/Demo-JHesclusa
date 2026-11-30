/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /servers/:sid/tool-policy");
export const PUT = servir("PUT /servers/:sid/tool-policy");
