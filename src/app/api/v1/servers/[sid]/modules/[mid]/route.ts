/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const PUT = servir("PUT /servers/:sid/modules/:mid");
export const DELETE = servir("DELETE /servers/:sid/modules/:mid");
