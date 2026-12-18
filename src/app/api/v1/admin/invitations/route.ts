/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const GET = servir("GET /admin/invitations");
export const POST = servir("POST /admin/invitations");
