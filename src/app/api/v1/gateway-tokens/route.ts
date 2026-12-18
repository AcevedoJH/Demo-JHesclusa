/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /gateway-tokens");
export const POST = servir("POST /gateway-tokens");
