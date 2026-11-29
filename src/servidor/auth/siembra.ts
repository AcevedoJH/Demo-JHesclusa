/**
 * Siembra del TITULAR: crea la primera (y única) cuenta de administración. No hay registro abierto
 * (doc 20 §3.9): el titular se crea con un script que ejecuta quien administra el servidor.
 *
 * Es seguro ejecutarlo más de una vez: si ya existe un titular, no hace nada y lo dice.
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

/** `auth` debe haberse creado con `permitirAltas: true` (solo este script lo necesita). */
export async function sembrarTitular(
  bd: Bd,
  auth: Auth,
  datos: DatosTitular,
): Promise<ResultadoSiembra> {
  const existentes = await bd.select({ id: user.id }).from(user).where(eq(user.rol, "owner"));
  if (existentes.length > 0) return { creado: false };

  // La librería valida el correo y la longitud de la contraseña (mínimo 12) y guarda el hash argon2id.
  const alta = await auth.api.signUpEmail({
    body: { email: datos.correo, password: datos.contrasena, name: datos.nombre },
  });
  const id = alta.user.id;

  await bd.transaction(async (tx) => {
    // El titular es el titular (el rol NO viene del cliente) y su correo se da por verificado: lo
    // pone quien administra el servidor, no un desconocido.
    await tx.update(user).set({ rol: "owner", emailVerified: true }).where(eq(user.id, id));
    // El alta abre sesión automáticamente: se cierra, para entrar siempre con el login normal (y su 2FA).
    await tx.delete(session).where(eq(session.userId, id));
    await tx.insert(ajustesUsuario).values({ userId: id }).onConflictDoNothing();
  });
  await anotar(bd, { actor: "sistema", accion: "titular.sembrar", propietario: id });
  return { creado: true, idUsuario: id };
}
