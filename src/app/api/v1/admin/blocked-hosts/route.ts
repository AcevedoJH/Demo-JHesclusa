/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /admin/blocked-hosts");
export const POST = servir("POST /admin/blocked-hosts");
