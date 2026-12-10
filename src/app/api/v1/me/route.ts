/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /me");
export const DELETE = servir("DELETE /me");
export const PATCH = servir("PATCH /me");
