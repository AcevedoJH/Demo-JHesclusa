/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const PUT = servir("PUT /admin/measures/:id/retention");
export const DELETE = servir("DELETE /admin/measures/:id/retention");
