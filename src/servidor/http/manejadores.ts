/**
 * Handlers of the sign-in and account API (`/api/v1`). Each one receives the request
 * (Web `Request`) and the server context and returns a `Response`. They import nothing from Next.js:
 * the files in `src/app/api/` are one-line wrappers.
 */
import { z } from "zod";
import { guardarAjustes, obtenerAjustes, ErrorAjustesNoValidos } from "../ajustes/servicio";
import { registrarAcceso } from "../cuentas/dispositivos";
import { anotar } from "../auditoria";
import { LONGITUD_MINIMA_CONTRASENA } from "../auth/auth";
import { obtenerPerfil, type Rol } from "../auth/perfil";
import { metodoDosFactores } from "../auth/dosFactoresCorreo";
import { verificarContrasena } from "../auth/contrasenas";
import { marcarReautenticada } from "../auth/reautenticacion";
import { account, session, twoFactor, user } from "../bd/esquema";
import { and, eq } from "drizzle-orm";
import { avisarIntentosFallidos } from "../seguridad/avisoIntentos";
import { comprobarEvasion, DIAS_DE_VIGILANCIA } from "../moderacion/evasion";
import { conciliarPausaPersona } from "../moderacion/pausa";
import { registrarError } from "../registro";
import {
  cookiesDe,
  exigirSesion,
  exigirSesionLimitada,
  idiomaDe,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Parametros,
  type Servidor,
} from "./contexto";
import { nombreCookieCsrf, nuevoValorCsrf, leerCookie, tokenCsrf } from "./csrf";
import { ErrorHttp, demasiadasPeticiones, noEncontrado, prohibido, validacion } from "./errores";

/** Response of the sign-in server when something goes wrong → our error. */
async function errorDeLibreria(r: Response, porDefecto: ErrorHttp): Promise<ErrorHttp> {
  await r.body?.cancel();
  return porDefecto;
}

/* ------------------------------------------------------------------------------------------ */
/* CSRF */
/* ------------------------------------------------------------------------------------------ */

/** `GET /csrf`: delivers the token and, if needed, sets the random cookie it is signed with. */
export async function csrf(req: Request, srv: Servidor): Promise<Response> {
  const nombre = nombreCookieCsrf(srv.produccion);
  let valor = leerCookie(req.headers.get("cookie"), nombre);
  const cabeceras = new Headers();
  if (!valor) {
    valor = nuevoValorCsrf();
    // HttpOnly: the page's JavaScript cannot read it; it only travels with requests.
    cabeceras.append(
      "set-cookie",
      `${nombre}=${valor}; Path=/; HttpOnly; SameSite=Lax${srv.produccion ? "; Secure" : ""}`,
    );
  }
  return json({ token: tokenCsrf(srv.secretoCsrf, valor) }, 200, cabeceras);
}

/* ------------------------------------------------------------------------------------------ */
/* Sign-in */
/* ------------------------------------------------------------------------------------------ */

const Credenciales = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });

/**
 * `POST /auth/login`. Without 2FA enabled: opens a session and returns the profile. With 2FA: does NOT open a session;
 * it answers `{ two_factor_required: true }` and the interface asks for the code (`/auth/login/2fa`).
 */
/** In an account's first days its IP is compared with those of penalised accounts (signal only). */
export async function vigilarPrimerosAccesos(
  srv: Servidor,
  idUsuario: string,
  ip: string,
): Promise<void> {
  const [u] = await srv.bd
    .select({ creada: user.createdAt })
    .from(user)
    .where(eq(user.id, idUsuario));
  if (u && Date.now() - u.creada.getTime() < DIAS_DE_VIGILANCIA * 24 * 60 * 60_000)
    await comprobarEvasion(srv.bd, srv.claveSello, idUsuario, ip, "login");
}

/** New-device notice: sets the browser cookie (if needed) and, where appropriate, sends the email. */
export async function marcarDispositivo(
  srv: Servidor,
  req: Request,
  idUsuario: string,
  cabeceras: Headers,
): Promise<void> {
  const cookie = await registrarAcceso(srv, req, idUsuario);
  if (cookie) cabeceras.append("set-cookie", cookie);
}

export async function login(req: Request, srv: Servidor): Promise<Response> {
  const { email, password } = await leerJson(req, Credenciales);
  const ip = ipDe(req);

  // Before checking anything: is this account or this IP blocked because of too many failures?
  const espera = srv.limitador.bloqueo(ip, email);
  if (espera !== null)
    throw demasiadasPeticiones(
      espera,
      srv.limitador.bloqueoCuenta(email) !== null ? srv.limitador.fallos(email) : undefined,
    );

  const r = await srv.auth.api.signInEmail({
    body: { email, password },
    headers: req.headers,
    asResponse: true,
  });
  if (!r.ok) {
    await r.body?.cancel();
    const bloqueo = srv.limitador.registrarFallo(ip, email);
    if (bloqueo !== null) avisarIntentosFallidos(srv, email, bloqueo, idiomaDe(req));
    // If the email typed belongs to an account, the failure is recorded in ITS history (id, never the typed text: whoever
    // makes a mistake may have typed a password or somebody else's email). If it does not exist, only the IP.
    const [cuenta] = await srv.bd
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email.toLowerCase()));
    await anotar(srv.bd, {
      actor: "desconocido",
      ...(cuenta ? { propietario: cuenta.id } : {}),
      accion: "acceso.login_fallido",
      ip,
    });
    // The failure that blocks the account already says how long to wait (otherwise the person would not know they are blocked
    // until the next attempt). It reveals nothing: the block is kept per typed email, whether or not the account exists.
    if (bloqueo !== null) throw demasiadasPeticiones(bloqueo, srv.limitador.fallos(email));
    // Same error whether the email does not exist or the password is wrong (it does not reveal which one).
    throw new ErrorHttp(401, "invalid_credentials");
  }
  const cuerpo = (await r.json()) as {
    twoFactorRedirect?: boolean;
    token?: string;
    user?: { id: string };
  };
  const cabeceras = cookiesDe(r);
  if (cuerpo.twoFactorRedirect) {
    // Which second factor they have (so the screen offers "send code by email" or asks for the app's code).
    const [cuenta] = await srv.bd
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email.toLowerCase()));
    const metodo = cuenta ? await metodoDosFactores(srv.bd, cuenta.id, true) : "totp";
    return json({ two_factor_required: true, two_factor_method: metodo }, 200, cabeceras);
  }
  srv.limitador.registrarExito(email);
  const perfil = await obtenerPerfil(srv.bd, cuerpo.user!.id, cuerpo.token!);
  await anotar(srv.bd, {
    actor: cuerpo.user!.id,
    propietario: cuerpo.user!.id,
    accion: "acceso.login",
    ip,
  });
  await vigilarPrimerosAccesos(srv, cuerpo.user!.id, ip);
  await marcarDispositivo(srv, req, cuerpo.user!.id, cabeceras);
  return json(perfil, 200, cabeceras);
}

const CodigoDosFactores = z.union([
  z.object({ code: z.string().regex(/^\d{6}$/) }),
  z.object({ email_code: z.string().regex(/^\d{6}$/) }),
  z.object({ recovery_code: z.string().min(4).max(32) }),
]);

/** `POST /auth/login/2fa`: second step of sign-in with the app's code or a recovery code. */
export async function loginDosFactores(req: Request, srv: Servidor): Promise<Response> {
  const cuerpo = await leerJson(req, CodigoDosFactores);
  const ip = ipDe(req);
  // Failed code attempts count against the IP (the library itself also blocks the account).
  const espera = srv.limitador.bloqueo(ip, "2fa:" + ip);
  if (espera !== null) throw demasiadasPeticiones(espera);

  const r =
    "code" in cuerpo
      ? await srv.auth.api.verifyTOTP({
          body: { code: cuerpo.code },
          headers: req.headers,
          asResponse: true,
        })
      : "email_code" in cuerpo
        ? await srv.auth.api.verifyTwoFactorOTP({
            body: { code: cuerpo.email_code },
            headers: req.headers,
            asResponse: true,
          })
        : await srv.auth.api.verifyBackupCode({
            body: { code: cuerpo.recovery_code },
            headers: req.headers,
            asResponse: true,
          });
  if (!r.ok) {
    srv.limitador.registrarFallo(ip, "2fa:" + ip);
    throw await errorDeLibreria(r, new ErrorHttp(422, "invalid_code"));
  }
  const datos = (await r.json()) as { token?: string; user?: { id: string } };
  const cabeceras = cookiesDe(r);
  const perfil = await obtenerPerfil(srv.bd, datos.user!.id, datos.token!);
  await anotar(srv.bd, {
    actor: datos.user!.id,
    propietario: datos.user!.id,
    accion: "acceso.login_2fa",
    ip,
  });
  await marcarDispositivo(srv, req, datos.user!.id, cabeceras);
  return json(perfil, 200, cabeceras);
}

/** `POST /auth/logout`: closes this session (and deletes the cookie). */
export async function logout(req: Request, srv: Servidor): Promise<Response> {
  const r = await srv.auth.api.signOut({ headers: req.headers, asResponse: true });
  await r.body?.cancel();
  return sinContenido(cookiesDe(r));
}

/** `GET /me`: the profile of the signed-in person (`401` if nobody has signed in). */
export async function yo(req: Request, srv: Servidor): Promise<Response> {
  // `?probe=1` is the question "is there a session?" the interface asks when loading any page: without a session it answers
  // `200 null` instead of `401`, so an anonymous visitor does not see a red error in the browser console.
  const sondeo = new URL(req.url).searchParams.get("probe") === "1";
  let s;
  try {
    s = await exigirSesionLimitada(req, srv); // also with the account suspended: the interface needs to know who it is
  } catch (err) {
    if (sondeo && err instanceof ErrorHttp && err.status === 401) return json(null);
    throw err;
  }
  const perfil = await obtenerPerfil(srv.bd, s.idUsuario, s.token);
  if (!perfil) {
    if (sondeo) return json(null);
    throw new ErrorHttp(401, "unauthenticated");
  }
  return json(perfil);
}

/* ------------------------------------------------------------------------------------------ */
/* Account security */
/* ------------------------------------------------------------------------------------------ */

const SoloClave = z.object({ password: z.string().min(1).max(128) });

/** `POST /auth/2fa/start {password}`: re-authenticates and returns the secret for the authenticator app. */
export async function dosFactoresIniciar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { password } = await leerJson(req, SoloClave);
  try {
    const inicio = await srv.auth.api.enableTwoFactor({ body: { password }, headers: req.headers });
    if (inicio.method !== "totp") throw new ErrorHttp(500, "internal_error");
    const secreto = new URL(inicio.totpURI).searchParams.get("secret");
    if (!secreto) throw new ErrorHttp(500, "internal_error");
    return json({ secret: secreto, otpauth_uri: inicio.totpURI });
  } catch (e) {
    if (e instanceof ErrorHttp) throw e;
    // Wrong password or 2FA already enabled.
    const ya = (await srv.bd.select().from(user).where(eq(user.id, s.idUsuario)))[0]
      ?.twoFactorEnabled;
    throw ya ? new ErrorHttp(409, "conflict") : new ErrorHttp(403, "invalid_password");
  }
}

const Codigo6 = z.object({ code: z.string().regex(/^\d{6}$/) });

/** `POST /auth/2fa/confirm {code}`: confirms with a code and hands over the recovery codes ONCE. */
export async function dosFactoresConfirmar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { code } = await leerJson(req, Codigo6);
  const r = await srv.auth.api.verifyTOTP({
    body: { code },
    headers: req.headers,
    asResponse: true,
  });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(422, "invalid_code"));
  const cabeceras = cookiesDe(r);
  // Recovery codes are stored encrypted: they are read here to show them this one time.
  const { backupCodes } = await srv.auth.api.viewBackupCodes({ body: { userId: s.idUsuario } });
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "dos_factores.activar",
    ip: ipDe(req),
  });
  return json({ recovery_codes: backupCodes }, 200, cabeceras);
}

/**
 * `POST /auth/login/2fa/email/send`: sends the code by email during sign-in (second step). It only exists for
 * whoever chose email as their second factor: someone with an authenticator app is sent nothing (the send
 * is discarded in `dosFactoresCorreo.ts`), but the response is the same so as not to reveal it.
 */
export async function loginCodigoCorreo(req: Request, srv: Servidor): Promise<Response> {
  const ip = ipDe(req);
  const clave = "2fa-correo:" + ip;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);
  // Each send counts as an attempt: after 5 in a row they must wait (avoids filling somebody else's mailbox).
  srv.limitador.registrarFallo(ip, clave);
  const r = await srv.auth.api.sendTwoFactorOTP({ headers: req.headers, asResponse: true });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(401, "unauthenticated"));
  await r.body?.cancel();
  return sinContenido(cookiesDe(r));
}

/**
 * `POST /auth/2fa/email/start {password}`: starts enabling 2FA by email (regular users only). Re-confirms the
 * password, removes any half-done app attempt and sends the first code.
 */
export async function dosFactoresCorreoIniciar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { password } = await leerJson(req, SoloClave);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // The owner and delegates must use the authenticator app (strong factor).
  if ((persona.rol as Rol) !== "user") throw prohibido("two_factor_required");
  if (persona.twoFactorEnabled) throw new ErrorHttp(409, "conflict");
  const ip = ipDe(req);
  const clave = "2fa-correo:" + ip;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);
  const ok = await srv.auth.api
    .verifyPassword({ body: { password }, headers: req.headers })
    .then(() => true)
    .catch(() => false);
  if (!ok) throw new ErrorHttp(403, "invalid_password");
  srv.limitador.registrarFallo(ip, clave);
  await srv.bd.delete(twoFactor).where(eq(twoFactor.userId, s.idUsuario));
  const r = await srv.auth.api.sendTwoFactorOTP({ headers: req.headers, asResponse: true });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(500, "internal_error"));
  await r.body?.cancel();
  return sinContenido();
}

/** `POST /auth/2fa/email/confirm {code}`: with the code received, 2FA by email becomes enabled. */
export async function dosFactoresCorreoConfirmar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { code } = await leerJson(req, Codigo6);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona || (persona.rol as Rol) !== "user") throw prohibido("two_factor_required");
  const r = await srv.auth.api.verifyTwoFactorOTP({
    body: { code },
    headers: req.headers,
    asResponse: true,
  });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(422, "invalid_code"));
  const cabeceras = cookiesDe(r);
  await r.body?.cancel();
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "dos_factores.activar_correo",
    ip: ipDe(req),
  });
  return json({ method: "email" }, 200, cabeceras);
}

/** `POST /auth/2fa/disable {password}`: disables it (never for whoever administers: it is mandatory). */
export async function dosFactoresDesactivar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { password } = await leerJson(req, SoloClave);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if ((persona?.rol as Rol) !== "user") throw prohibido("two_factor_required");
  const r = await srv.auth.api.disableTwoFactor({
    body: { password },
    headers: req.headers,
    asResponse: true,
  });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(403, "invalid_password"));
  await r.body?.cancel();
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "dos_factores.desactivar",
    ip: ipDe(req),
  });
  return sinContenido(cookiesDe(r));
}

const CambioClave = z.object({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(LONGITUD_MINIMA_CONTRASENA).max(128),
  /**
   * The person's decision. By default, `false`: ALL sessions are closed, also this device's, and they must sign in
   * again with the new password. With `true` (checkbox "Keep my sessions open") none is closed.
   */
  keep_sessions: z.boolean().default(false),
  /**
   * Finer alternative: `all` (closes all, this one too), `others` (closes the rest and this one stays open) or `none`
   * (keeps all). If missing, `keep_sessions` is used (`true` = `none`, `false` = `all`).
   */
  close_sessions: z.enum(["all", "others", "none"]).optional(),
});

/**
 * `POST /auth/password/change`: changes the password. By default it CLOSES ALL sessions (this one too) and the person
 * signs in again with the new one; with `keep_sessions: true` it keeps them all open.
 */
export async function cambiarClave(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const cuerpo = await leerJson(req, CambioClave);
  if (cuerpo.new_password === cuerpo.current_password) {
    throw validacion([{ field: "new_password", code: "same_as_current" }]);
  }
  const modo = cuerpo.close_sessions ?? (cuerpo.keep_sessions ? "none" : "all");
  const r = await srv.auth.api.changePassword({
    body: {
      currentPassword: cuerpo.current_password,
      newPassword: cuerpo.new_password,
      revokeOtherSessions: modo !== "none",
    },
    headers: req.headers,
    asResponse: true,
  });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(403, "invalid_password"));
  await r.body?.cancel();
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion:
      modo === "none"
        ? "password.cambiar_conservando_sesiones"
        : modo === "others"
          ? "password.cambiar_cerrando_otras"
          : "password.cambiar",
    ip: ipDe(req),
  });
  // `none` and `others`: this session stays open (the library already renewed its cookie in `r`).
  if (modo !== "all") return sinContenido(cookiesDe(r));
  // THIS session is closed too: the library has just opened a new one for this device (cookie in `r`); that same cookie
  // is used to close it through the normal routes and any leftover is deleted, so none remains.
  const cookieNueva = r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const cabeceras = new Headers(req.headers);
  cabeceras.set("cookie", cookieNueva);
  const fuera = await srv.auth.api.signOut({ headers: cabeceras, asResponse: true });
  await fuera.body?.cancel();
  await srv.bd.delete(session).where(eq(session.userId, s.idUsuario));
  return sinContenido(cookiesDe(fuera));
}

/**
 * `POST /auth/reauth {password}`: the person types their password again and, for 5 minutes, this session
 * counts as "freshly confirmed" for sensitive actions (adding servers). Failures count against the
 * account and the IP (same progressive limit as sign-in). Answers `204`; wrong password, `403 reauth_failed`.
 */
/**
 * Checks an account's password (the sign-in one, argon2id). Failures count against the account (`limite`) and the
 * IP with the same progressive limit as sign-in; wrong password → `403 reauth_failed`. Used by
 * re-authentication and by account deletion.
 */
export async function exigirClaveDeCuenta(
  srv: Servidor,
  req: Request,
  idUsuario: string,
  password: string,
  limite: string,
): Promise<void> {
  const ip = ipDe(req);
  const espera = srv.limitador.bloqueo(ip, limite);
  if (espera !== null) throw demasiadasPeticiones(espera);
  const [cuenta] = await srv.bd
    .select()
    .from(account)
    .where(and(eq(account.userId, idUsuario), eq(account.providerId, "credential")));
  const correcta = cuenta?.password ? await verificarContrasena(cuenta.password, password) : false;
  if (!correcta) {
    srv.limitador.registrarFallo(ip, limite);
    await anotar(srv.bd, {
      actor: idUsuario,
      propietario: idUsuario,
      accion: "auth.reautenticar_fallida",
      ip,
    });
    throw new ErrorHttp(403, "reauth_failed");
  }
  srv.limitador.registrarExito(limite);
}

export async function reautenticar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { password } = await leerJson(req, SoloClave);
  await exigirClaveDeCuenta(srv, req, s.idUsuario, password, `reauth:${s.idUsuario}`);
  marcarReautenticada(s.token);
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "auth.reautenticar",
    ip: ipDe(req),
  });
  return sinContenido();
}

/** `POST /auth/logout-others`: closes all sessions but this one. */
export async function cerrarOtrasSesiones(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const r = await srv.auth.api.revokeOtherSessions({ headers: req.headers, asResponse: true });
  await r.body?.cancel();
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "sesiones.cerrar_otras",
    ip: ipDe(req),
  });
  return sinContenido(cookiesDe(r));
}

/**
 * `DELETE /me/sessions/:id`: closes ONE specific session from the "My account" list (e.g. a lost phone).
 * Rules: only the person's OWN sessions can be closed (if the id belongs to someone else, or does not exist, the answer is the same
 * `404`, so as not to reveal which ids exist) and not the current session (to leave this one there is `POST /auth/logout`;
 * `409 current_session`). It asks for no password: it is an action that only reduces access. Answers `204`.
 */
export async function cerrarSesion(
  req: Request,
  srv: Servidor,
  params: Parametros,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const [objetivo] = await srv.bd
    .select({ id: session.id, token: session.token })
    .from(session)
    .where(and(eq(session.id, params.id ?? ""), eq(session.userId, s.idUsuario)));
  if (!objetivo) throw noEncontrado();
  if (objetivo.token === s.token) throw new ErrorHttp(409, "current_session");
  await srv.bd.delete(session).where(eq(session.id, objetivo.id));
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "sesiones.cerrar_una",
    ip: ipDe(req),
  });
  return sinContenido();
}

/* ------------------------------------------------------------------------------------------ */
/* Settings */
/* ------------------------------------------------------------------------------------------ */

/** `GET /me/settings`. */
export async function ajustesObtener(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  return json(await obtenerAjustes(srv.bd, s.idUsuario));
}

const CambiosAjustes = z.object({
  trash_retention_days: z.number().int().optional(),
  confirmations: z.record(z.string(), z.boolean()).optional(),
  notification_language: z.enum(["es", "en"]).nullable().optional(),
  preferences: z
    .object({
      notices: z
        .object({
          muted_types: z.array(z.string()).optional(),
          token_alerts: z
            .object({ instagram: z.boolean().optional(), gateway: z.boolean().optional() })
            .optional(),
          email_server_down: z.boolean().optional(),
          email_server_down_servers: z.array(z.string()).nullable().optional(),
          publication_failed_email: z.string().optional(),
        })
        .optional(),
      display: z
        .object({ time_zone: z.string().optional(), time_format: z.string().optional() })
        .optional(),
      security: z
        .object({
          idle_timeout_minutes: z.number().nullable().optional(),
          new_device_alert: z.boolean().optional(),
          password_change_sessions: z.string().optional(),
        })
        .optional(),
      appearance: z
        .object({
          theme: z.string().nullable().optional(),
          language: z.string().nullable().optional(),
        })
        .optional(),
      pause: z
        .object({ active: z.boolean().optional(), until: z.string().nullable().optional() })
        .optional(),
      tokens: z
        .object({
          gateway_expiry_days: z.number().nullable().optional(),
          gateway_warn_days: z.number().nullable().optional(),
          instagram_valid_days: z.number().optional(),
        })
        .optional(),
      inbox: z
        .object({
          sort: z.string().optional(),
          initial_tab: z.string().optional(),
          remember_server: z.boolean().optional(),
          favorite_server: z.string().nullable().optional(),
        })
        .optional(),
      accessibility: z
        .object({
          reduce_motion: z.boolean().optional(),
          high_contrast: z.boolean().optional(),
          text_size: z.string().optional(),
          density: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

/**
 * `POST /me/activity` (204): the browser reports that the PERSON is using the panel (keyboard, mouse, touch). It is the
 * only thing that renews the "sign out after inactivity" clock: automatic requests (notices, server status…)
 * do not count, or the session would never close.
 */
export async function actividadRegistrar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  await srv.bd
    .update(session)
    .set({ ultimaActividad: new Date() })
    .where(eq(session.token, s.token));
  return sinContenido();
}

/** `PUT /me/settings`: only what changes is sent. */
export async function ajustesGuardar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const cambios = await leerJson(req, CambiosAjustes);
  try {
    const r = await guardarAjustes(srv.bd, s.idUsuario, cambios);
    // General pause: synchronised NOW with the multipurpose MCP (if it does not answer, the periodic reconciler retries).
    if (cambios.preferences?.pause !== undefined) {
      try {
        await conciliarPausaPersona(srv, s.idUsuario);
      } catch {
        registrarError({ mensaje: "pausa_general_no_conciliada" });
      }
    }
    return json(r);
  } catch (e) {
    if (e instanceof ErrorAjustesNoValidos)
      throw validacion([{ field: e.campo, code: "invalid_value" }]);
    throw e;
  }
}
