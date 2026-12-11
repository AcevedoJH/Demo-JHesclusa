/**
 * Idioma de los correos que recibe una persona (2026-12-11). UNA sola función decide, y todos los correos la usan:
 *
 *   1. Si la persona eligió idioma en «Mi cuenta → Ajustes», ese.
 *   2. Si no eligió y lo pide desde la pantalla, el idioma que ve en ese momento (`respaldo`).
 *   3. Si no hay pantalla de por medio (avisos del sistema), `respaldo` es el castellano.
 *
 * Las personas sin cuenta (p. ej. una invitación) no tienen ajuste: se usa el `respaldo` tal cual.
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export type Idioma = "es" | "en";

/** Preferencia guardada, o `null` si no eligió (o no hay cuenta). */
export async function idiomaElegido(
  bd: Bd,
  idUsuario: string | null | undefined,
): Promise<Idioma | null> {
  if (!idUsuario) return null;
  const [f] = await bd
    .select({ i: ajustesUsuario.idiomaNotificaciones })
    .from(ajustesUsuario)
    .where(eq(ajustesUsuario.userId, idUsuario));
  return f?.i === "es" || f?.i === "en" ? f.i : null;
}

export async function idiomaNotificaciones(
  bd: Bd,
  idUsuario: string | null | undefined,
  respaldo: Idioma = "es",
): Promise<Idioma> {
  return (await idiomaElegido(bd, idUsuario)) ?? respaldo;
}
