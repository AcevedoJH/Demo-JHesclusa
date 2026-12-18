/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const POST = servir("POST /servers/:sid/modules/:mid/actions/:aid");
