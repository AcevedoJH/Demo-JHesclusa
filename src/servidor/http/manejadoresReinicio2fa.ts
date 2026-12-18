/**
 * `POST /admin/users/:id/2fa/reset`: el TITULAR (o un delegado con `users_manage`, solo sobre cuentas normales) reinicia la verificación en dos pasos de una cuenta cuya
 * persona perdió el dispositivo y los códigos de recuperación (caso típico de soporte).
 *
 * Reglas (todas en el servidor): solo el titular, con 2FA y contraseña reciente (que se gasta). El titular no se
 * toca (`owner_immutable`). Quien tenga permisos de administración queda sin acceso a esas pantallas hasta que
 * vuelva a activarlo (la bandeja exige 2FA). Se borran la clave y los códigos de recuperación, se cierran TODAS
 * las sesiones de la persona (quien tuviera la sesión robada pierde el acceso) y se le avisa por correo. Queda en
 * la auditoría (quién, a quién, IP). La comprobación de identidad previa la hace el titular fuera del panel.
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
  // Titular, o delegado con `users_manage` (18/12/2026); un delegado NO puede con otros administradores.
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
    // Un fallo del correo no deshace el reinicio.
  }
  const [u] = await srv.bd.select(columnas).from(user).where(eq(user.id, id));
  const vigentes = await resumenesVigentes(srv.bd, [id]);
  return json(paraQuien(a.rol, resumen(u!, vigentes.get(id))));
}
