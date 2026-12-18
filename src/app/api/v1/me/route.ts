/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /me");
export const DELETE = servir("DELETE /me");
export const PATCH = servir("PATCH /me");
