/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /me/settings");
export const PUT = servir("PUT /me/settings");
