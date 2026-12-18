/** API route: the logic lives in `src/servidor/http/`. */
import { servir } from "@/servidor/http/servir";

export const PUT = servir("PUT /me/recovery-email");
export const DELETE = servir("DELETE /me/recovery-email");
