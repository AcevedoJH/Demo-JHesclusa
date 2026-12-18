/**
 * `POST /admin/users/:id/2fa/reset`: the OWNER (or a delegate with `users_manage`, only on regular accounts) resets the two-step verification of an account whose
 * person lost the device and the recovery codes (typical support case).
 *
 * Rules (all on the server): only the owner, with 2FA and a recent password (which is spent). The owner is not
 * touched (`owner_immutable`). Whoever has administration permissions is left without access to those screens until
 * they enable it again (the inbox requires 2FA). The key and recovery codes are deleted, ALL
 * the person's sessions are closed (whoever had a stolen session loses access) and they are notified by email. It is recorded in
 * the audit trail (who, to whom, IP). The prior identity check is done by the owner outside the panel.
 */
import { eq } from "drizzle-orm";
import { olvidarReautenticacion, reautenticadaReciente } from "../auth/reautenticacion";
import { anotar } from "../auditoria";
import { session, twoFactor, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { mensajeReinicio2fa } from "../correo/mensajeReinicio2fa";
import {
  exigirMutacion,
  idiomaParaCorreo,
  ipDe,
  json,
  type Parametros,
  type Servidor,
} from "./contexto";
import { ErrorHttp, noEncontrado } from "./errores";
import { columnas, esCuentaDeAdministracion, paraQuien, resumen } from "./manejadoresUsuarios";
import { exigirPermiso } from "./permisosAdmin";
import { resumenesVigentes } from "../admin/permisos";

export async function dosFactoresReiniciar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  exigirMutacion(req, srv);
  // Owner, or delegate with `users_manage`; a delegate can NOT act on other administrators.
  const a = await exigirPermiso(req, srv, "users_manage");
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");

  const resultado = await srv.bd.transaction(async (tx) => {
    const [persona] = await tx.select().from(user).where(eq(user.id, id)).for("update");
    if (!persona) throw noEncontrado();
    if (persona.rol === "owner") throw new ErrorHttp(403, "owner_immutable");
    if (a.rol !== "owner" && (await esCuentaDeAdministracion(tx as unknown as Bd, persona)))
      throw new ErrorHttp(403, "forbidden");
    if (persona.twoFactorEnabled !== true) throw new ErrorHttp(409, "invalid_state");
    await tx.delete(twoFactor).where(eq(twoFactor.userId, id));
    await tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, id));
    await tx.delete(session).where(eq(session.userId, id));
    await anotar(tx as unknown as Bd, {
      actor: a.idUsuario,
      propietario: id,
      accion: "dos_factores.reiniciar",
      ip: ipDe(req),
    });
    return persona;
  });

  olvidarReautenticacion(a.sesion);
  try {
    await srv.correo.enviar(
      mensajeReinicio2fa({
        para: resultado.email,
        idioma: await idiomaParaCorreo(srv, req, resultado.id),
        origen: srv.origenPanel,
      }),
    );
  } catch {
    // An email failure does not undo the reset.
  }
  const [u] = await srv.bd.select(columnas).from(user).where(eq(user.id, id));
  const vigentes = await resumenesVigentes(srv.bd, [id]);
  return json(paraQuien(a.rol, resumen(u!, vigentes.get(id))));
}
