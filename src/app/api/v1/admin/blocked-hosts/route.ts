/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /admin/blocked-hosts");
export const POST = servir("POST /admin/blocked-hosts");
