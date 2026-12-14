/**
 * Verificación en dos pasos POR CORREO (doc 20, 2026-12-14): código de 6 dígitos, 10 minutos, un solo uso.
 *
 * Es un segundo factor MÁS DÉBIL que la aplicación autenticadora (quien controla el buzón recupera la contraseña
 * y recibe también el código), por eso:
 *  - solo para cuentas de usuario normal (`rol = user`); titular y delegados exigen la aplicación,
 *  - NO vale para las acciones sensibles (servidores externos, tokens de gateway): ahí se exige el factor FUERTE,
 *  - el código no se manda a quien tiene aplicación autenticadora (para que el correo no sea una puerta trasera).
 * Aquí viven la comprobación de «factor fuerte» y el envío del código (la librería llama a `enviarCodigo`).
 */
import { and, eq, ne } from "drizzle-orm";
import { twoFactor, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { mensajeCodigo2fa } from "../correo/mensajeCodigo2fa";
import type { EnviadorCorreo } from "../correo/enviador";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";

export const MINUTOS_CODIGO_CORREO = 10;

/** ¿Tiene la persona una aplicación autenticadora YA confirmada? (el factor fuerte: TOTP) */
export async function tieneDosFactoresFuertes(bd: Bd, idUsuario: string): Promise<boolean> {
  const filas = await bd
    .select({ id: twoFactor.id })
    .from(twoFactor)
    .innerJoin(user, eq(user.id, twoFactor.userId))
    // Hace falta además que el 2FA esté activado en la cuenta (una clave suelta, sin activar, no cuenta).
    .where(
      and(
        eq(twoFactor.userId, idUsuario),
        ne(twoFactor.verified, false),
        eq(user.twoFactorEnabled, true),
      ),
    );
  return filas.length > 0;
}

/** Método del segundo factor de la persona, para mostrarlo: aplicación, correo o ninguno. */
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
 * Lo que hace la librería cuando hay que mandar un código. No se envía (y el código queda inservible) si la persona
 * tiene aplicación autenticadora o no es un usuario normal.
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
