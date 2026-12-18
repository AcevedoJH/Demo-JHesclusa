/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /servers/:sid/tool-policy");
export const PUT = servir("PUT /servers/:sid/tool-policy");
