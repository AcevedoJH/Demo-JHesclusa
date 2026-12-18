/**
 * Seeding of the OWNER: creates the first (and only) administration account. There is no open registration:
 * the owner is created with a script run by whoever administers the server.
 *
 * It is safe to run more than once: if an owner already exists, it does nothing and says so.
 */
import { eq } from "drizzle-orm";
import { anotar } from "../auditoria";
import { ajustesUsuario, session, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import type { Auth } from "./auth";

export interface DatosTitular {
  correo: string;
  nombre: string;
  contrasena: string;
}

export type ResultadoSiembra = { creado: true; idUsuario: string } | { creado: false };

/** `auth` must have been created with `permitirAltas: true` (only this script needs it). */
export async function sembrarTitular(
  bd: Bd,
  auth: Auth,
  datos: DatosTitular,
): Promise<ResultadoSiembra> {
  const existentes = await bd.select({ id: user.id }).from(user).where(eq(user.rol, "owner"));
  if (existentes.length > 0) return { creado: false };

  // The library validates the email and the password length (minimum 12) and stores the argon2id hash.
  const alta = await auth.api.signUpEmail({
    body: { email: datos.correo, password: datos.contrasena, name: datos.nombre },
  });
  const id = alta.user.id;

  await bd.transaction(async (tx) => {
    // The owner is the owner (the role does NOT come from the client) and their email is taken as verified: it is
    // set by whoever administers the server, not by a stranger.
    await tx.update(user).set({ rol: "owner", emailVerified: true }).where(eq(user.id, id));
    // Sign-up opens a session automatically: it is closed, so one always signs in through the normal login (and its 2FA).
    await tx.delete(session).where(eq(session.userId, id));
    await tx.insert(ajustesUsuario).values({ userId: id }).onConflictDoNothing();
  });
  await anotar(bd, { actor: "sistema", accion: "titular.sembrar", propietario: id });
  return { creado: true, idUsuario: id };
}
