/**
 * Opens a session WITHOUT a password (sign-in with a provider), with the same cookie as the normal sign-in.
 *
 * Better Auth only creates sessions from its own forms (email + password). Here its internal adapter is used
 * to create the session row and the cookie is signed with the same secret and the same attributes it uses,
 * so `getSession` recognises it like any other.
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
