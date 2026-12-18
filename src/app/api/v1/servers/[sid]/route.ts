/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /servers/:sid");
export const PATCH = servir("PATCH /servers/:sid");
export const DELETE = servir("DELETE /servers/:sid");
