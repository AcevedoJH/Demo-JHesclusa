/**
 * What any API handler needs (created once at startup, see `arranque.ts`) and the common
 * utilities: read the body with Zod, require a session and CSRF, and copy the library's cookies.
 */
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import type { ObtenerClaves } from "../seguridad/accessJwt";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Auth } from "../auth/auth";
import { session, user } from "../bd/esquema";
import { leerPreferencias } from "../ajustes/preferencias";
import type { Bd } from "../bd/tipos";
import type { Configuracion } from "../configuracion";
import type { ConcentradorEventos } from "../mcp/concentradorEventos";
import type { EmisorAvisos } from "../avisos/emisor";
import type { Boveda } from "../secretos/boveda";
import {
  METODOS_QUE_MODIFICAN,
  leerCookie,
  nombreCookieCsrf,
  origenValido,
  tokenCsrfValido,
} from "./csrf";
import { ErrorHttp, noAutenticado, validacion } from "./errores";
import type { Limitador } from "./limitador";
import type { EnviadorCorreo } from "../correo/enviador";
import { RUTA_FORMULARIOS_INTERNA, type ClavesFirma } from "./firmaFormularios";
import type { LimiteEnvios } from "../formularios/antiSpam";
import type { RegistroProveedores } from "../auth/social/tipos";

export interface Servidor {
  config: Configuracion;
  bd: Bd;
  auth: Auth;
  limitador: Limitador;
  /** Secret used to sign CSRF tokens (derived; it is not the session secret as-is). */
  secretoCsrf: string;
  /** Origin of the panel (`https://domain`), to check `Origin`. */
  origenPanel: string;
  produccion: boolean;
  /** Encryption of the stored secrets (e.g. the `ADMIN_TOKEN` of each MCP server). */
  boveda: Boveda;
  /** Delivers the MCP servers' real-time events to whoever is watching the inbox. */
  eventos: ConcentradorEventos;
  /** Delivers the notice inbox's real-time notices to whoever has the events connection open. */
  avisos: EmisorAvisos;
  /** Email sending (without a provider today: see `correo/enviador.ts`). */
  correo: EnviadorCorreo;
  /**
   * Keys with which the FORMS WORKER signs its deliveries. Absent = the internal entry point
   * answers 503 and stores nothing. `siguiente` only exists while the secret is being rotated.
   */
  firmaFormularios?: ClavesFirma | null;
  /** Limit of "forgot my password" requests per IP (3 per hour; in memory). */
  limiteRecuperacion: LimiteEnvios;
  /** `fetch` used to talk to the MCP servers (replaced in tests). */
  fetchMcp?: typeof fetch;
  /** Key with which the trust declarations are SEALED (derived from the service secret). */
  claveSello: Buffer;
  /**
   * `fetch` used to talk to EXTERNAL MCP servers. It is not defined in production: the secure
   * anti-SSRF client is used (`seguridad/fetchSeguro.ts`). Only tests replace it.
   */
  fetchExterno?: typeof fetch;
  /** Active sign-in providers (Google, Microsoft, GitHub). Absent = none (social sign-in is switched off). */
  social?: RegistroProveedores;
  /** Cloudflare Access public keys (only tests replace them; in production they are downloaded). */
  clavesAccess?: ObtenerClaves;
}

/** Route parameters (`/servers/:sid/posts/:id` → `{ sid, id }`). */
export type Parametros = Record<string, string>;

/** IP of the caller. Behind the Cloudflare tunnel it is `CF-Connecting-IP`; otherwise the first `X-Forwarded-For`. */
export function ipDe(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "desconocida"
  );
}

/** Cap on the body of any JSON request to the panel (they are all small forms). Abuse review. */
export const MAX_CUERPO_BYTES = 256 * 1024;

/** Reads the body as text with a cap: rejects with `413` from the header and, if it lies, from what was actually read. */
async function leerTextoAcotado(req: Request): Promise<string> {
  const declarada = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declarada) && declarada > MAX_CUERPO_BYTES) {
    throw new ErrorHttp(413, "payload_too_large");
  }
  const texto = await req.text();
  if (Buffer.byteLength(texto) > MAX_CUERPO_BYTES) throw new ErrorHttp(413, "payload_too_large");
  return texto;
}

/** Reads the JSON body and validates it; if it does not comply, `422 validation_failed` with the failing fields. */
export async function leerJson<T>(req: Request, esquema: z.ZodType<T>): Promise<T> {
  let crudo: unknown;
  try {
    crudo = JSON.parse(await leerTextoAcotado(req));
  } catch (e) {
    if (e instanceof ErrorHttp) throw e;
    throw validacion([{ field: "body", code: "invalid_json" }]);
  }
  const r = esquema.safeParse(crudo);
  if (!r.success) {
    throw validacion(
      r.error.issues.map((i) => ({ field: i.path.join(".") || "body", code: i.code })),
    );
  }
  return r.data;
}

/** Like `leerJson`, but an empty body counts as `{}` (actions that only carry the version in `If-Match`). */
export async function leerJsonOpcional<T>(req: Request, esquema: z.ZodType<T>): Promise<T> {
  const texto = await leerTextoAcotado(req);
  if (texto.trim() === "") return esquema.parse({});
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    throw validacion([{ field: "body", code: "invalid_json" }]);
  }
  const r = esquema.safeParse(crudo);
  if (!r.success) {
    throw validacion(
      r.error.issues.map((i) => ({ field: i.path.join(".") || "body", code: i.code })),
    );
  }
  return r.data;
}

/** JSON response that is never stored in caches (neither the browser's nor intermediaries'). */
export function json(cuerpo: unknown, status = 200, extra?: Headers): Response {
  const h = new Headers(extra);
  h.set("content-type", "application/json");
  h.set("cache-control", "no-store");
  return new Response(JSON.stringify(cuerpo), { status, headers: h });
}

export function sinContenido(extra?: Headers): Response {
  const h = new Headers(extra);
  h.set("cache-control", "no-store");
  return new Response(null, { status: 204, headers: h });
}

/** Copies the cookies (`Set-Cookie`) set by the sign-in library onto our response. */
export function cookiesDe(respuestaLibreria: Response, destino = new Headers()): Headers {
  for (const c of respuestaLibreria.headers.getSetCookie()) destino.append("set-cookie", c);
  return destino;
}

/** Before any action that modifies data: checks the origin and the CSRF token (`403 csrf_invalid`). */
export function exigirMutacion(req: Request, srv: Servidor): void {
  if (!METODOS_QUE_MODIFICAN.has(req.method)) return;
  // The Forms Worker's delivery is server-to-server: no browser, no cookies and no CSRF token.
  // Its protection is the HMAC signature (`firmaFormularios.ts`), which is required inside the handler itself.
  if (new URL(req.url).pathname === RUTA_FORMULARIOS_INTERNA) return;
  const cookie = leerCookie(req.headers.get("cookie"), nombreCookieCsrf(srv.produccion));
  if (
    !origenValido(req, srv.origenPanel) ||
    !tokenCsrfValido(srv.secretoCsrf, cookie, req.headers.get("x-csrf-token"))
  ) {
    throw new ErrorHttp(403, "csrf_invalid");
  }
}

export interface SesionActual {
  idUsuario: string;
  /** Token of this request's session (used to mark "this device"). */
  token: string;
}

/**
 * LIMITED SESSION: that of any signed-in person, whether their account is active, suspended or blocked. Only used
 * by the routes that a non-active account CAN touch (`GET /me`, `account/status`, `account/statement`). `401` if there
 * is no session.
 */
export async function exigirSesionLimitada(req: Request, srv: Servidor): Promise<SesionActual> {
  const s = await srv.auth.api.getSession({ headers: req.headers });
  if (!s) throw noAutenticado();
  await comprobarInactividad(srv, s.user.id, s.session.token);
  return { idUsuario: s.user.id, token: s.session.token };
}

/**
 * Inactivity sign-out (Preferences → Security): if the person chose it and has been inactive longer (the
 * browser reports it with `POST /me/activity`), the session is DELETED and the answer is as if it did not exist (`401`). If
 * no activity had been recorded yet (a session from before the option was switched on), counting starts now.
 */
/** Margin over the chosen period: the browser reports its activity at most every ~20 s. */
const MARGEN_INACTIVIDAD_MS = 30_000;

async function comprobarInactividad(
  srv: Servidor,
  idUsuario: string,
  token: string,
): Promise<void> {
  const minutos = (await leerPreferencias(srv.bd, idUsuario)).security.idle_timeout_minutes;
  if (minutos === null) return;
  const [f] = await srv.bd
    .select({ ultima: session.ultimaActividad })
    .from(session)
    .where(eq(session.token, token));
  if (!f) throw noAutenticado();
  if (f.ultima === null) {
    await srv.bd
      .update(session)
      .set({ ultimaActividad: new Date() })
      .where(eq(session.token, token));
    return;
  }
  if (Date.now() - f.ultima.getTime() > minutos * 60_000 + MARGEN_INACTIVIDAD_MS) {
    await srv.bd.delete(session).where(eq(session.token, token));
    throw noAutenticado();
  }
}

/**
 * Returns the request's session or `401 unauthenticated`. A suspended or blocked account CAN sign in
 * (to see the reason and give its side), but with this function it gets `403 account_suspended` for everything else: it is
 * the only place all signed-in routes go through, so none is left open.
 */
export async function exigirSesion(req: Request, srv: Servidor): Promise<SesionActual> {
  const s = await exigirSesionLimitada(req, srv);
  const [u] = await srv.bd
    .select({ estado: user.estado, baja: user.bajaProgramadaEn })
    .from(user)
    .where(eq(user.id, s.idUsuario));
  if (!u) throw noAutenticado();
  if (u.estado !== "active") throw new ErrorHttp(403, "account_suspended");
  // With a scheduled deletion, signing in does NOT cancel it: the session stays limited until the person presses "Reactivate"
  // (avoids reactivating by accident, e.g. through the phone's automatic sign-in). Only `/me`, reactivation and sign-out work.
  if (u.baja) throw new ErrorHttp(403, "deletion_pending");
  return s;
}

/** Language of the texts the MCP generates: `?lang=` if valid; otherwise `Accept-Language`; otherwise Spanish. */
export function idiomaDe(req: Request): "es" | "en" {
  const q = new URL(req.url).searchParams.get("lang");
  if (q === "es" || q === "en") return q;
  return (req.headers.get("accept-language") ?? "").toLowerCase().startsWith("en") ? "en" : "es";
}

/**
 * Language of an email addressed to an account: the one the person chose in their settings; if none, the one they see on
 * screen right now (`idiomaDe`). See `ajustes/idiomaNotificaciones.ts`.
 */
export function idiomaParaCorreo(
  srv: Servidor,
  req: Request,
  idUsuario: string,
): Promise<"es" | "en"> {
  return idiomaNotificaciones(srv.bd, idUsuario, idiomaDe(req));
}
