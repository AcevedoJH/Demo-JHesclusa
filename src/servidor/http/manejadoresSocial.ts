/**
 * Acceso con proveedores: Google, Microsoft y GitHub (BE-15, doc 20 §3.2 bis/ter).
 *
 *   GET    /auth/social/providers            qué proveedores están activos (los botones del login).
 *   POST   /auth/social/start                {provider, intent: login|register|link} → {url} del proveedor + cookie firmada.
 *   GET    /auth/social/callback/:proveedor  retorno del proveedor (lo llama el navegador): redirige a la pantalla que toque.
 *   GET    /auth/social/identity             lo que el proveedor probó al registrarse (correo), para rellenar el formulario.
 *   GET    /me/linked-accounts               proveedores vinculados a mi cuenta.
 *   DELETE /me/linked-accounts/:proveedor    desvincular (con reautenticación reciente).
 *
 * Reglas (ver `auth/social/cuentas.ts`): nunca se vincula por coincidir el correo; entrar solo funciona con una cuenta
 * del proveedor YA vinculada; quien necesita su propio segundo factor entra con contraseña; el registro sigue siendo SOLO
 * por invitación (la identidad del proveedor solo demuestra el correo; el resto lo hace `POST /auth/register`).
 * El resultado del callback viaja como `?social=<código>` en la dirección de la pantalla, sin datos personales.
 */
import { z } from "zod";
import { anotar } from "../auditoria";
import { reautenticadaReciente } from "../auth/reautenticacion";
import {
  anotarUso,
  buscarVinculo,
  desvincular,
  exigeSegundoFactorPropio,
  listarVinculos,
  tieneContrasena,
  vincular,
} from "../auth/social/cuentas";
import {
  abrir,
  aleatorio,
  desafioPkce,
  iguales,
  MINUTOS_ESTADO,
  MINUTOS_PRUEBA_IDENTIDAD,
  sellar,
  type EstadoSocial,
  type PruebaIdentidad,
} from "../auth/social/estado";
import { abrirSesionSinClave } from "../auth/social/sesion";
import { ErrorProveedor, SIN_PROVEEDORES, type ProveedorAcceso } from "../auth/social/tipos";
import { PROVEEDORES_ACCESO, user } from "../bd/esquema";
import { mensajeCuentaVinculada } from "../correo/mensajeCuentaVinculada";
import { eq } from "drizzle-orm";
import { demasiadasPeticiones, ErrorHttp } from "./errores";
import { exigirSesion, idiomaParaCorreo, ipDe, json, leerJson, type Servidor } from "./contexto";
import { leerCookie } from "./csrf";
import { marcarDispositivo, vigilarPrimerosAccesos } from "./manejadores";

const COOKIE_ESTADO = "jah-social";
const RUTA_ESTADO = "/api/v1/auth/social";
export const COOKIE_PRUEBA = "jah-social-id";
const RUTA_PRUEBA = "/api/v1/auth";

const NOMBRES: Record<ProveedorAcceso, string> = {
  google: "Google",
  microsoft: "Microsoft",
  github: "GitHub",
};

const registro = (srv: Servidor) => srv.social ?? SIN_PROVEEDORES;
const esProveedor = (x: string): x is ProveedorAcceso =>
  (PROVEEDORES_ACCESO as readonly string[]).includes(x);

/** Línea `Set-Cookie` de una cookie propia del acceso social (HttpOnly; Lax para sobrevivir al retorno del proveedor). */
function cookie(srv: Servidor, nombre: string, valor: string, ruta: string, segundos: number) {
  return (
    `${nombre}=${valor}; Path=${ruta}; Max-Age=${segundos}; HttpOnly; SameSite=Lax` +
    (srv.produccion ? "; Secure" : "")
  );
}

const borrar = (srv: Servidor, nombre: string, ruta: string) => cookie(srv, nombre, "", ruta, 0);

/** Respuesta de retorno: redirige a una pantalla del panel con el resultado en `?social=`. */
function volver(srv: Servidor, ruta: string, codigo: string, cookies: string[] = []): Response {
  const h = new Headers({
    location: `${srv.origenPanel}${ruta}?social=${codigo}`,
    "cache-control": "no-store",
  });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status: 302, headers: h });
}

/** `GET /auth/social/providers` (público): qué botones funcionan. */
export async function socialProveedores(_req: Request, srv: Servidor): Promise<Response> {
  return json({ providers: registro(srv).activos() });
}

const Iniciar = z
  .object({
    provider: z.enum(PROVEEDORES_ACCESO),
    intent: z.enum(["login", "register", "link"]),
  })
  .strict();

/** `POST /auth/social/start`: prepara el estado firmado y devuelve la dirección del proveedor. */
export async function socialIniciar(req: Request, srv: Servidor): Promise<Response> {
  const { provider, intent } = await leerJson(req, Iniciar);
  const ip = ipDe(req);
  const espera = srv.limitador.bloqueo(ip, `social:${ip}`);
  if (espera !== null) throw demasiadasPeticiones(espera);
  const proveedor = registro(srv).obtener(provider);
  if (!proveedor) throw new ErrorHttp(404, "provider_unavailable");

  // Vincular exige sesión y una reautenticación reciente (contraseña), igual que otras acciones delicadas.
  let cuenta: string | undefined;
  if (intent === "link") {
    const s = await exigirSesion(req, srv);
    if (!reautenticadaReciente(s.token)) throw new ErrorHttp(403, "reauth_required");
    cuenta = s.idUsuario;
  }

  const estado: EstadoSocial = {
    p: provider,
    i: intent,
    s: aleatorio(),
    v: aleatorio(),
    ...(cuenta ? { u: cuenta } : {}),
  };
  const url = proveedor.urlAutorizacion({
    redirectUri: `${srv.origenPanel}${RUTA_ESTADO}/callback/${provider}`,
    state: estado.s,
    codeChallenge: desafioPkce(estado.v),
  });
  const h = new Headers();
  h.append(
    "set-cookie",
    cookie(
      srv,
      COOKIE_ESTADO,
      sellar(srv.claveSello, "estado", estado, MINUTOS_ESTADO),
      RUTA_ESTADO,
      MINUTOS_ESTADO * 60,
    ),
  );
  h.set("cache-control", "no-store");
  return json({ url }, 200, h);
}

/** `GET /auth/social/callback/:proveedor`: el navegador vuelve del proveedor con `code` y `state`. */
export async function socialRetorno(
  req: Request,
  srv: Servidor,
  params: Record<string, string>,
): Promise<Response> {
  const ip = ipDe(req);
  const limpiar = [borrar(srv, COOKIE_ESTADO, RUTA_ESTADO)];
  const fallo = (ruta: string, codigo: string) => {
    srv.limitador.registrarFallo(ip, `social:${ip}`);
    return volver(srv, ruta, codigo, limpiar);
  };
  const espera = srv.limitador.bloqueo(ip, `social:${ip}`);
  if (espera !== null) return volver(srv, "/login", "demasiados", limpiar);

  const pedido = params.proveedor ?? "";
  const url = new URL(req.url);
  const estado = abrir<EstadoSocial>(
    srv.claveSello,
    "estado",
    leerCookie(req.headers.get("cookie"), COOKIE_ESTADO),
  );
  const ruta =
    estado?.i === "link" ? "/settings/account" : estado?.i === "register" ? "/register" : "/login";
  // El `state` debe ser el de ESTA petición y el proveedor el mismo: si no, el retorno no es de una petición nuestra.
  if (
    !estado ||
    !esProveedor(pedido) ||
    estado.p !== pedido ||
    !iguales(estado.s, url.searchParams.get("state") ?? "")
  )
    return fallo("/login", "estado_invalido");
  // La persona canceló en el proveedor, o este devolvió un error.
  if (url.searchParams.get("error")) return volver(srv, ruta, "cancelado", limpiar);
  const codigo = url.searchParams.get("code") ?? "";
  const proveedor = registro(srv).obtener(pedido);
  if (!proveedor || codigo === "" || codigo.length > 4096) return fallo(ruta, "error");

  let identidad;
  try {
    identidad = await proveedor.identidad({
      codigo,
      codeVerifier: estado.v,
      redirectUri: `${srv.origenPanel}${RUTA_ESTADO}/callback/${pedido}`,
    });
  } catch (e) {
    if (e instanceof ErrorProveedor) return fallo(ruta, "error");
    throw e;
  }
  const vinculo = await buscarVinculo(srv.bd, pedido, identidad.idExterno);

  /* ------------------------------ Entrar ------------------------------ */
  if (estado.i === "login") {
    // Sin cuenta vinculada NO se entra, aunque el correo coincida con una cuenta (no se vincula por correo).
    if (!vinculo) return fallo("/login", "sin_cuenta");
    if (await exigeSegundoFactorPropio(srv.bd, vinculo.userId)) {
      await anotar(srv.bd, {
        actor: vinculo.userId,
        propietario: vinculo.userId,
        accion: "acceso.login_social_rechazado",
        detalles: { proveedor: pedido, motivo: "segundo_factor" },
        ip,
      });
      return volver(srv, "/login", "usa_contrasena", limpiar);
    }
    const cabeceras = new Headers();
    cabeceras.append("set-cookie", await abrirSesionSinClave(srv, req, vinculo.userId));
    for (const c of limpiar) cabeceras.append("set-cookie", c);
    await anotarUso(srv.bd, vinculo, identidad);
    await anotar(srv.bd, {
      actor: vinculo.userId,
      propietario: vinculo.userId,
      accion: "acceso.login_social",
      detalles: { proveedor: pedido },
      ip,
    });
    await vigilarPrimerosAccesos(srv, vinculo.userId, ip);
    await marcarDispositivo(srv, req, vinculo.userId, cabeceras);
    cabeceras.set("location", `${srv.origenPanel}/inbox`);
    cabeceras.set("cache-control", "no-store");
    return new Response(null, { status: 302, headers: cabeceras });
  }

  /* ----------------------------- Registrarse ----------------------------- */
  if (estado.i === "register") {
    if (vinculo) return volver(srv, "/login", "ya_vinculada", limpiar);
    if (!identidad.correo) return fallo("/register", "sin_correo");
    const prueba: PruebaIdentidad = {
      p: pedido,
      id: identidad.idExterno,
      correo: identidad.correo,
      verificado: identidad.correoVerificado,
    };
    return volver(srv, "/register", pedido, [
      ...limpiar,
      cookie(
        srv,
        COOKIE_PRUEBA,
        sellar(srv.claveSello, "identidad", prueba, MINUTOS_PRUEBA_IDENTIDAD),
        RUTA_PRUEBA,
        MINUTOS_PRUEBA_IDENTIDAD * 60,
      ),
    ]);
  }

  /* ------------------------------ Vincular ------------------------------ */
  const s = await srv.auth.api.getSession({ headers: req.headers });
  // La sesión debe seguir siendo la de la cuenta que pidió vincular (si cambió, no se vincula a otra).
  if (!s || s.user.id !== estado.u) return fallo("/settings/account", "sesion");
  const resultado = await vincular(srv.bd, s.user.id, identidad);
  if (resultado !== "ok")
    return fallo(
      "/settings/account",
      resultado === "otra_cuenta" ? "otra_cuenta" : "ya_tiene_proveedor",
    );
  await anotar(srv.bd, {
    actor: s.user.id,
    propietario: s.user.id,
    accion: "cuenta.vincular_proveedor",
    detalles: { proveedor: pedido },
    ip,
  });
  await avisarCambio(srv, req, s.user.id, pedido, "vinculada");
  return volver(srv, "/settings/account", "vinculada", limpiar);
}

/** Aviso de seguridad por correo al vincular o desvincular (mejor esfuerzo: si no sale, no se deshace nada). */
async function avisarCambio(
  srv: Servidor,
  req: Request,
  idUsuario: string,
  proveedor: ProveedorAcceso,
  accion: "vinculada" | "desvinculada",
): Promise<void> {
  try {
    const [u] = await srv.bd.select({ email: user.email }).from(user).where(eq(user.id, idUsuario));
    if (!u) return;
    await srv.correo.enviar(
      mensajeCuentaVinculada({
        para: u.email,
        proveedor: NOMBRES[proveedor],
        accion,
        cuando: new Date(),
        idioma: await idiomaParaCorreo(srv, req, idUsuario),
        origen: srv.origenPanel,
      }),
    );
  } catch {
    /* el cambio ya está hecho y anotado en la auditoría */
  }
}

/** `GET /auth/social/identity`: el correo que probó el proveedor (para el formulario de registro). Sin cookie, 404. */
export async function socialIdentidad(req: Request, srv: Servidor): Promise<Response> {
  const p = abrir<PruebaIdentidad>(
    srv.claveSello,
    "identidad",
    leerCookie(req.headers.get("cookie"), COOKIE_PRUEBA),
  );
  if (!p) throw new ErrorHttp(404, "not_found");
  const h = new Headers({ "cache-control": "no-store" });
  return json({ provider: p.p, email: p.correo, email_verified: p.verificado }, 200, h);
}

/** `GET /me/linked-accounts`. */
export async function vinculadasListar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const filas = await listarVinculos(srv.bd, s.idUsuario);
  return json({
    accounts: filas.map((f) => ({
      provider: f.proveedor,
      email: f.correoProveedor,
      email_verified: f.correoVerificado,
      linked_at: f.vinculadaEn.toISOString(),
      last_used_at: f.ultimoUsoEn?.toISOString() ?? null,
    })),
    has_password: await tieneContrasena(srv.bd, s.idUsuario),
    available: registro(srv).activos(),
  });
}

/** `DELETE /me/linked-accounts/:proveedor`: desvincula (con reautenticación reciente); no deja sin vía de entrada. */
export async function vinculadasQuitar(
  req: Request,
  srv: Servidor,
  params: Record<string, string>,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const pedido = params.proveedor ?? "";
  if (!esProveedor(pedido)) throw new ErrorHttp(404, "not_found");
  if (!reautenticadaReciente(s.token)) throw new ErrorHttp(403, "reauth_required");
  const r = await desvincular(srv.bd, s.idUsuario, pedido);
  if (r === "no_vinculada") throw new ErrorHttp(404, "not_found");
  if (r === "unica_via") throw new ErrorHttp(409, "last_sign_in_method");
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "cuenta.desvincular_proveedor",
    detalles: { proveedor: pedido },
    ip: ipDe(req),
  });
  await avisarCambio(srv, req, s.idUsuario, pedido, "desvinculada");
  return new Response(null, { status: 204 });
}
