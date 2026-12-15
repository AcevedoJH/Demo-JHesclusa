/**
 * Abre una sesión SIN contraseña (acceso con un proveedor), con la misma cookie que el acceso normal.
 *
 * Better Auth solo crea sesiones desde sus propios formularios (correo + contraseña). Aquí se usa su adaptador interno
 * para crear la fila de sesión y se firma la cookie con el mismo secreto y los mismos atributos que usa él, así
 * `getSession` la reconoce igual que a cualquier otra.
 */
import { serializeSignedCookie } from "better-call";
import { ipDe, type Servidor } from "../../http/contexto";

export async function abrirSesionSinClave(
  srv: Servidor,
  req: Request,
  idUsuario: string,
): Promise<string> {
  const ctx = await srv.auth.$context;
  const sesion = await ctx.internalAdapter.createSession(idUsuario, false, {
    ipAddress: ipDe(req),
    userAgent: req.headers.get("user-agent") ?? "",
  });
  const c = ctx.authCookies.sessionToken;
  return serializeSignedCookie(c.name, sesion.token, ctx.secret, c.attributes);
}
