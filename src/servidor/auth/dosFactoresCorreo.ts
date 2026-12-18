/**
 * Two-step verification BY EMAIL: 6-digit code, 10 minutes, single use.
 *
 * It is a WEAKER second factor than the authenticator app (whoever controls the mailbox can reset the password
 * and receives the code too), so:
 *  - only for ordinary user accounts (`rol = user`); the owner and delegated admins require the app,
 *  - it is NOT valid for sensitive actions (external servers, gateway tokens): those require the STRONG factor,
 *  - the code is not sent to anyone who has an authenticator app (so email is not a back door).
 * This module holds the "strong factor" check and the sending of the code (the library calls `enviarCodigo`).
 */
import { and, eq, ne } from "drizzle-orm";
import { twoFactor, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { mensajeCodigo2fa } from "../correo/mensajeCodigo2fa";
import type { EnviadorCorreo } from "../correo/enviador";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";

export const MINUTOS_CODIGO_CORREO = 10;

/** Does the person already have a CONFIRMED authenticator app? (the strong factor: TOTP) */
export async function tieneDosFactoresFuertes(bd: Bd, idUsuario: string): Promise<boolean> {
  const filas = await bd
    .select({ id: twoFactor.id })
    .from(twoFactor)
    .innerJoin(user, eq(user.id, twoFactor.userId))
    // The account must also have 2FA switched on (a loose key that was never activated does not count).
    .where(
      and(
        eq(twoFactor.userId, idUsuario),
        ne(twoFactor.verified, false),
        eq(user.twoFactorEnabled, true),
      ),
    );
  return filas.length > 0;
}

/** The person's second-factor method, for display: app, email or none. */
export async function metodoDosFactores(
  bd: Bd,
  idUsuario: string,
  activado: boolean,
): Promise<"totp" | "email" | null> {
  if (!activado) return null;
  return (await tieneDosFactoresFuertes(bd, idUsuario)) ? "totp" : "email";
}

export interface DestinoCodigo {
  bd: Bd;
  correo: () => EnviadorCorreo;
  origen: string;
}

/**
 * What the library does when a code has to be sent. It is not sent (and the code becomes useless) if the person
 * has an authenticator app or is not an ordinary user.
 */
export async function enviarCodigoDosFactores(
  d: DestinoCodigo,
  persona: { id: string; email: string },
  codigo: string,
): Promise<void> {
  const [fila] = await d.bd.select({ rol: user.rol }).from(user).where(eq(user.id, persona.id));
  if (!fila || fila.rol !== "user") return;
  if (await tieneDosFactoresFuertes(d.bd, persona.id)) return;
  const idioma = await idiomaNotificaciones(d.bd, persona.id, "es");
  await d.correo().enviar(
    mensajeCodigo2fa({
      para: persona.email,
      codigo,
      idioma,
      origen: d.origen,
      minutos: MINUTOS_CODIGO_CORREO,
    }),
  );
}
