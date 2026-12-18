/**
 * Language of the emails a person receives. ONE single function decides, and all emails use it:
 *
 *   1. If the person chose a language in "My account → Settings", that one.
 *   2. If they did not choose and it is requested from a screen, the language they see at that moment (`respaldo`).
 *   3. If there is no screen in between (system notices), `respaldo` is Spanish.
 *
 * People without an account (e.g. an invitation) have no setting: `respaldo` is used as it is.
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export type Idioma = "es" | "en";

/** Stored preference, or `null` if they did not choose (or there is no account). */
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
