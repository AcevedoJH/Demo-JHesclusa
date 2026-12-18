/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const DELETE = servir("DELETE /admin/invitations/:id/permanent");
