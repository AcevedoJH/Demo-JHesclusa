/**
 * Account deletion by the person themself:
 *   - `DELETE /me`                 requests deletion: it is scheduled for 14 days later (grace period).
 *   - `POST /me/cancel-deletion`   cancels it while that period lasts ("Reactivate account"). Signing in does NOT cancel it
 *     by itself: with a pending deletion the session stays limited (`403 deletion_pending`) until that button is pressed.
 * The real purge when the period ends is a separate step.
 *
 * Rules:
 *  - The password must be typed in the request (`{password}`); failures count against the sign-in limit.
 *  - The owner does not delete themself here (`owner_immutable`).
 *  - **Whoever has or had a penalty CANNOT delete themself**: a suspension, a
 *    block or a standing warning leave the account as possible evidence. Answers `409 deletion_blocked_by_penalty` and
 *    the interface offers the REQUEST through the form, which the owner handles within a month with a reason. The same rule
 *    is enforced by the database (a trigger), so there is no way around it from another route.
 *  - A suspended or blocked account does not even get here (`403 account_suspended`: it is untouchable).
 *  - Requesting deletion twice does not move the date (idempotent).
 */
import { and, eq, inArray } from "drizzle-orm";
import { anotar } from "../auditoria";
import { cancelarBajaPendiente } from "../cuentas/cancelarBaja";
import { medidasCuenta, session, user } from "../bd/esquema";
import { z } from "zod";
import { ErrorHttp } from "./errores";
import {
  exigirMutacion,
  exigirSesion,
  exigirSesionLimitada,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Servidor,
} from "./contexto";
import { exigirClaveDeCuenta } from "./manejadores";

const Clave = z.object({ password: z.string().min(1).max(128) }).strict();

/** Days between requesting deletion and the purge (it can be cancelled by signing in). */
export const DIAS_DE_GRACIA_BAJA = 14;
const DIA_MS = 24 * 60 * 60_000;

export async function bajaSolicitar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  if (u.rol === "owner") throw new ErrorHttp(403, "owner_immutable");
  // The password goes in the request itself (no separate re-authentication step is needed). Failure → 403 reauth_failed.
  const { password } = await leerJson(req, Clave);
  await exigirClaveDeCuenta(srv, req, u.id, password, `baja:${u.id}`);

  // Does it have or did it have a penalty? Standing warnings or suspension/block in the history (same as the trigger).
  const [historial] = await srv.bd
    .select({ id: medidasCuenta.id })
    .from(medidasCuenta)
    .where(and(eq(medidasCuenta.cuenta, u.id), inArray(medidasCuenta.tipo, ["suspend", "block"])))
    .limit(1);
  if (u.avisosN > 0 || historial) throw new ErrorHttp(409, "deletion_blocked_by_penalty");

  const fecha = u.bajaProgramadaEn ?? new Date(Date.now() + DIAS_DE_GRACIA_BAJA * DIA_MS);
  if (!u.bajaProgramadaEn) {
    await srv.bd
      .update(user)
      .set({ bajaProgramadaEn: fecha, avisoInactividadEn: null })
      .where(eq(user.id, u.id));
    await anotar(srv.bd, {
      actor: u.id,
      propietario: u.id,
      accion: "cuenta.baja_solicitar",
      ip: ipDe(req),
    });
  }
  // All their sessions are closed (this one too): to continue they must sign in again, and signing in cancels the deletion.
  // Their servers and tokens keep working until the purge.
  await srv.bd.delete(session).where(eq(session.userId, u.id));
  return json({ deletion_scheduled_for: fecha.toISOString().slice(0, 10) });
}

export async function bajaCancelar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesionLimitada(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  // The only route that accepts the "pending deletion" session; a suspended or blocked account is still untouchable.
  if (u.estado !== "active") throw new ErrorHttp(403, "account_suspended");
  await cancelarBajaPendiente(srv, u.id, ipDe(req));
  return sinContenido();
}
