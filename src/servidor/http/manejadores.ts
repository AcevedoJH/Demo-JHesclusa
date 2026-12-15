/**
 * Manejadores de la API de acceso y cuenta (`/api/v1`, doc 30 §3 y §8). Cada uno recibe la petición
 * (Web `Request`) y el contexto del servidor y devuelve una `Response`. No importan Next.js (ADR-022):
 * los archivos de `src/app/api/` son envoltorios de una línea.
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

/** Respuesta del servidor de acceso cuando algo sale mal → nuestro error. */
async function errorDeLibreria(r: Response, porDefecto: ErrorHttp): Promise<ErrorHttp> {
  await r.body?.cancel();
  return porDefecto;
}

/* ------------------------------------------------------------------------------------------ */
/* CSRF                                                                                       */
/* ------------------------------------------------------------------------------------------ */

/** `GET /csrf`: entrega el token y, si hace falta, pone la cookie aleatoria con la que se firma. */
export async function csrf(req: Request, srv: Servidor): Promise<Response> {
  const nombre = nombreCookieCsrf(srv.produccion);
  let valor = leerCookie(req.headers.get("cookie"), nombre);
  const cabeceras = new Headers();
  if (!valor) {
    valor = nuevoValorCsrf();
    // HttpOnly: el JavaScript de la página no la lee; solo viaja con las peticiones.
    cabeceras.append(
      "set-cookie",
      `${nombre}=${valor}; Path=/; HttpOnly; SameSite=Lax${srv.produccion ? "; Secure" : ""}`,
    );
  }
  return json({ token: tokenCsrf(srv.secretoCsrf, valor) }, 200, cabeceras);
}

/* ------------------------------------------------------------------------------------------ */
/* Acceso                                                                                     */
/* ------------------------------------------------------------------------------------------ */

const Credenciales = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });

/**
 * `POST /auth/login`. Sin 2FA activado: abre sesión y devuelve el perfil. Con 2FA: NO abre sesión;
 * responde `{ two_factor_required: true }` y la interfaz pide el código (`/auth/login/2fa`).
 */
/** En los primeros días de una cuenta se compara su IP con las de cuentas penalizadas (solo señal, doc 11 §12.4). */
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

/** Aviso de dispositivo nuevo: pone la cookie del navegador (si hace falta) y, si procede, manda el correo. */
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

  // Antes de comprobar nada: ¿esta cuenta o esta IP están bloqueadas por demasiados fallos?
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
    // Si el correo escrito es de una cuenta, el fallo se apunta en SU historial (id, nunca el texto escrito: quien
    // se equivoca puede haber tecleado una contraseña o el correo de otra persona). Si no existe, solo la IP.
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
    // El fallo que bloquea la cuenta ya dice cuánto hay que esperar (si no, la persona no sabría que está bloqueada
    // hasta el intento siguiente). No revela nada: el bloqueo se lleva por correo escrito, exista o no la cuenta.
    if (bloqueo !== null) throw demasiadasPeticiones(bloqueo, srv.limitador.fallos(email));
    // Mismo error si el correo no existe o la contraseña es incorrecta (no revela cuál de los dos).
    throw new ErrorHttp(401, "invalid_credentials");
  }
  const cuerpo = (await r.json()) as {
    twoFactorRedirect?: boolean;
    token?: string;
    user?: { id: string };
  };
  const cabeceras = cookiesDe(r);
  if (cuerpo.twoFactorRedirect) {
    // Qué segundo factor tiene (para que la pantalla ofrezca «enviar código al correo» o pida el de la aplicación).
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

/** `POST /auth/login/2fa`: segundo paso del acceso con el código de la app o un código de recuperación. */
export async function loginDosFactores(req: Request, srv: Servidor): Promise<Response> {
  const cuerpo = await leerJson(req, CodigoDosFactores);
  const ip = ipDe(req);
  // Los intentos de código fallidos cuentan contra la IP (la propia librería además bloquea la cuenta).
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

/** `POST /auth/logout`: cierra esta sesión (y borra la cookie). */
export async function logout(req: Request, srv: Servidor): Promise<Response> {
  const r = await srv.auth.api.signOut({ headers: req.headers, asResponse: true });
  await r.body?.cancel();
  return sinContenido(cookiesDe(r));
}

/** `GET /me`: el perfil de la persona con sesión (`401` si nadie ha entrado). */
export async function yo(req: Request, srv: Servidor): Promise<Response> {
  // `?probe=1` es la pregunta «¿hay sesión?» que hace la interfaz al cargar cualquier página: sin sesión responde
  // `200 null` en vez de `401`, para que un visitante anónimo no vea un error rojo en la consola del navegador.
  const sondeo = new URL(req.url).searchParams.get("probe") === "1";
  let s;
  try {
    s = await exigirSesionLimitada(req, srv); // también con la cuenta suspendida: la interfaz necesita saber quién es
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
/* Seguridad de la cuenta                                                                     */
/* ------------------------------------------------------------------------------------------ */

const SoloClave = z.object({ password: z.string().min(1).max(128) });

/** `POST /auth/2fa/start {password}`: reautentica y devuelve el secreto para la app autenticadora. */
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
    // Contraseña incorrecta o 2FA ya activado.
    const ya = (await srv.bd.select().from(user).where(eq(user.id, s.idUsuario)))[0]
      ?.twoFactorEnabled;
    throw ya ? new ErrorHttp(409, "conflict") : new ErrorHttp(403, "invalid_password");
  }
}

const Codigo6 = z.object({ code: z.string().regex(/^\d{6}$/) });

/** `POST /auth/2fa/confirm {code}`: confirma con un código y entrega los códigos de recuperación UNA vez. */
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
  // Los códigos de recuperación se guardan cifrados: aquí se leen para mostrarlos esta única vez.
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
 * `POST /auth/login/2fa/email/send`: manda el código al correo durante el acceso (segundo paso). Solo existe para
 * quien eligió el correo como segundo factor: a quien tiene aplicación autenticadora no se le envía nada (el envío
 * se descarta en `dosFactoresCorreo.ts`), pero la respuesta es igual para no revelarlo.
 */
export async function loginCodigoCorreo(req: Request, srv: Servidor): Promise<Response> {
  const ip = ipDe(req);
  const clave = "2fa-correo:" + ip;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);
  // Cada envío cuenta como un intento: tras 5 seguidos hay que esperar (evita llenar el buzón de otra persona).
  srv.limitador.registrarFallo(ip, clave);
  const r = await srv.auth.api.sendTwoFactorOTP({ headers: req.headers, asResponse: true });
  if (!r.ok) throw await errorDeLibreria(r, new ErrorHttp(401, "unauthenticated"));
  await r.body?.cancel();
  return sinContenido(cookiesDe(r));
}

/**
 * `POST /auth/2fa/email/start {password}`: empieza a activar el 2FA por correo (solo usuarios normales). Reconfirma
 * la contraseña, quita cualquier intento a medias de aplicación y manda el primer código.
 */
export async function dosFactoresCorreoIniciar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const { password } = await leerJson(req, SoloClave);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // Titular y delegados deben usar la aplicación autenticadora (factor fuerte).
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

/** `POST /auth/2fa/email/confirm {code}`: con el código recibido queda activado el 2FA por correo. */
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

/** `POST /auth/2fa/disable {password}`: lo desactiva (nunca a quien administra: es obligatorio). */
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
   * Decisión de la persona (doc 20 §3.6). Por defecto, `false`: se cierran TODAS las sesiones, también la de este
   * dispositivo, y hay que volver a entrar con la contraseña nueva. Con `true` (casilla «Mantener abiertas mis
   * sesiones») no se cierra ninguna.
   */
  keep_sessions: z.boolean().default(false),
  /**
   * Alternativa más fina (punto 11, 2026-12-16): `all` (cierra todas, también esta), `others` (cierra las demás y esta
   * sigue abierta) o `none` (mantiene todas). Si falta, manda `keep_sessions` (`true` = `none`, `false` = `all`).
   */
  close_sessions: z.enum(["all", "others", "none"]).optional(),
});

/**
 * `POST /auth/password/change`: cambia la contraseña. Por defecto CIERRA TODAS las sesiones (también esta) y la persona
 * vuelve a entrar con la nueva; con `keep_sessions: true` las mantiene todas abiertas (doc 20 §3.6).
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
  // `none` y `others`: esta sesión sigue abierta (la librería ya renovó su cookie en `r`).
  if (modo !== "all") return sinContenido(cookiesDe(r));
  // Se cierra también ESTA sesión: la librería acaba de abrir una nueva para este dispositivo (cookie en `r`); se usa
  // esa misma cookie para cerrarla con las vías normales y se borra cualquier resto, de modo que no queda ninguna.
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
 * `POST /auth/reauth {password}`: la persona vuelve a escribir su contraseña y, durante 5 minutos, esta sesión
 * cuenta como «recién confirmada» para las acciones delicadas (alta de servidores). Los fallos cuentan contra la
 * cuenta y la IP (mismo límite progresivo que el acceso). Responde `204`; contraseña incorrecta, `403 reauth_failed`.
 */
/**
 * Comprueba la contraseña de una cuenta (la de acceso, argon2id). Los fallos cuentan contra la cuenta (`limite`) y la
 * IP con el mismo límite progresivo que el acceso; contraseña incorrecta → `403 reauth_failed`. Lo usan la
 * reautenticación y la baja de la cuenta.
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

/** `POST /auth/logout-others`: cierra todas las sesiones menos esta. */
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
 * `DELETE /me/sessions/:id`: cierra UNA sesión concreta de la lista de «Mi cuenta» (p. ej. el móvil que se perdió).
 * Reglas: solo se pueden cerrar sesiones PROPIAS (si el id es de otra persona, o no existe, la respuesta es la misma
 * `404`, para no revelar qué ids existen) y la sesión actual no (para salir de esta está `POST /auth/logout`;
 * `409 current_session`). No pide contraseña: es una acción que solo reduce acceso. Respuesta `204`.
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
/* Ajustes                                                                                    */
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
 * `POST /me/activity` (204): el navegador avisa de que la PERSONA está usando el panel (teclado, ratón, toque). Es lo
 * único que renueva el reloj de «cerrar la sesión por inactividad»: las peticiones automáticas (avisos, estado de
 * servidores…) no cuentan, o la sesión no se cerraría nunca.
 */
export async function actividadRegistrar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  await srv.bd
    .update(session)
    .set({ ultimaActividad: new Date() })
    .where(eq(session.token, s.token));
  return sinContenido();
}

/** `PUT /me/settings`: solo se envía lo que cambia. */
export async function ajustesGuardar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const cambios = await leerJson(req, CambiosAjustes);
  try {
    const r = await guardarAjustes(srv.bd, s.idUsuario, cambios);
    // Pausa general: se iguala YA con el MCP multiuso (si no contesta, el reconciliador periódico lo reintenta).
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
