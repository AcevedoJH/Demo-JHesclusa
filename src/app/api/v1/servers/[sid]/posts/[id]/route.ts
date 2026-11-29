/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /servers/:sid/posts/:id");
export const PATCH = servir("PATCH /servers/:sid/posts/:id");
export const DELETE = servir("DELETE /servers/:sid/posts/:id");
