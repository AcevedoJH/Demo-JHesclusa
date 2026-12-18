/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const PUT = servir("PUT /admin/users/:id/admin-role");
