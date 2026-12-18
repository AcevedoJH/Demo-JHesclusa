/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /servers/:sid/posts/:id");
export const PATCH = servir("PATCH /servers/:sid/posts/:id");
export const DELETE = servir("DELETE /servers/:sid/posts/:id");
