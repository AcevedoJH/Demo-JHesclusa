/**
 * Lista de bloqueo de hosts del titular (BE-6, 6.8; se consulta ya desde el alta, 6.4).
 * Bloquear `ejemplo.com` bloquea también `mcp.ejemplo.com`.
 */
import { inArray } from "drizzle-orm";
import { hostsBloqueados } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

/** El host y todos sus dominios superiores: `a.b.c.com` → [`a.b.c.com`, `b.c.com`, `c.com`]. */
export function dominiosDe(host: string): string[] {
  const partes = host.toLowerCase().replace(/\.$/, "").split(".");
  const salida: string[] = [];
  for (let i = 0; i <= partes.length - 2; i++) salida.push(partes.slice(i).join("."));
  return salida;
}

export async function hostEstaBloqueado(bd: Bd, host: string): Promise<boolean> {
  const dominios = dominiosDe(host);
  if (dominios.length === 0) return false;
  const filas = await bd
    .select({ host: hostsBloqueados.host })
    .from(hostsBloqueados)
    .where(inArray(hostsBloqueados.host, dominios))
    .limit(1);
  return filas.length > 0;
}
