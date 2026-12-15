/** Ruta de la API: la lógica está en `src/servidor/http/` (ADR-022). */
import { servir } from "@/servidor/http/servir";

export const DELETE = servir("DELETE /me/linked-accounts/:proveedor");
