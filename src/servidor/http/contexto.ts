/**
 * Lo que necesita cualquier manejador de la API (se crea una vez al arrancar, ver `arranque.ts`) y las
 * utilidades comunes: leer el cuerpo con Zod, exigir sesión y CSRF, y copiar las cookies de la librería.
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
  /** Secreto para firmar los tokens CSRF (derivado, no es el secreto de sesiones tal cual). */
  secretoCsrf: string;
  /** Origen del panel (`https://dominio`), para comprobar `Origin`. */
  origenPanel: string;
  produccion: boolean;
  /** Cifrado de los secretos guardados (p. ej. el `ADMIN_TOKEN` de cada servidor MCP). */
  boveda: Boveda;
  /** Reparte los eventos en tiempo real de los servidores MCP a quien está viendo la bandeja. */
  eventos: ConcentradorEventos;
  /** Reparte en tiempo real los avisos del buzón (ADR-032) a quien tiene abierta la conexión de eventos. */
  avisos: EmisorAvisos;
  /** Envío de correo (hoy sin proveedor: ver `correo/enviador.ts`). */
  correo: EnviadorCorreo;
  /**
   * Claves con las que el WORKER DE FORMULARIOS firma sus entregas (doc 43 §7). Ausente = el punto de entrada interno
   * responde 503 y no guarda nada. `siguiente` solo existe mientras se rota el secreto.
   */
  firmaFormularios?: ClavesFirma | null;
  /** Límite de peticiones de «olvidé mi contraseña» por IP (3 por hora; en memoria). */
  limiteRecuperacion: LimiteEnvios;
  /** `fetch` con el que se habla con los servidores MCP (se sustituye en las pruebas). */
  fetchMcp?: typeof fetch;
  /** Clave con la que se SELLAN las declaraciones de confianza (derivada del secreto del servicio). */
  claveSello: Buffer;
  /**
   * `fetch` con el que se habla con servidores MCP EXTERNOS. En producción no se define: se usa el cliente
   * seguro anti-SSRF (`seguridad/fetchSeguro.ts`). Solo las pruebas lo sustituyen.
   */
  fetchExterno?: typeof fetch;
  /** Proveedores de acceso (Google, Microsoft, GitHub) activos. Ausente = ninguno (el acceso social queda apagado). */
  social?: RegistroProveedores;
  /** Claves públicas de Cloudflare Access (solo las pruebas las sustituyen; en producción se descargan). */
  clavesAccess?: ObtenerClaves;
}

/** Parámetros de la ruta (`/servers/:sid/posts/:id` → `{ sid, id }`). */
export type Parametros = Record<string, string>;

/** IP de quien llama. Detrás del túnel de Cloudflare es `CF-Connecting-IP`; si no, el primer `X-Forwarded-For`. */
export function ipDe(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "desconocida"
  );
}

/** Tope del cuerpo de cualquier petición JSON del panel (todas son formularios pequeños). Revisión de abuso, BE-18. */
export const MAX_CUERPO_BYTES = 256 * 1024;

/** Lee el cuerpo como texto con tope: rechaza con `413` por la cabecera y, si miente, por lo realmente leído. */
async function leerTextoAcotado(req: Request): Promise<string> {
  const declarada = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declarada) && declarada > MAX_CUERPO_BYTES) {
    throw new ErrorHttp(413, "payload_too_large");
  }
  const texto = await req.text();
  if (Buffer.byteLength(texto) > MAX_CUERPO_BYTES) throw new ErrorHttp(413, "payload_too_large");
  return texto;
}

/** Lee el cuerpo JSON y lo valida; si no cumple, `422 validation_failed` con los campos que fallan. */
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

/** Como `leerJson`, pero un cuerpo vacío vale `{}` (acciones que solo llevan la versión en `If-Match`). */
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

/** Respuesta JSON que nunca se guarda en cachés (ni del navegador ni de intermediarios). */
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

/** Copia las cookies (`Set-Cookie`) que ha puesto la librería de acceso a nuestra respuesta. */
export function cookiesDe(respuestaLibreria: Response, destino = new Headers()): Headers {
  for (const c of respuestaLibreria.headers.getSetCookie()) destino.append("set-cookie", c);
  return destino;
}

/** Antes de cualquier acción que modifica: comprueba el origen y el token CSRF (`403 csrf_invalid`). */
export function exigirMutacion(req: Request, srv: Servidor): void {
  if (!METODOS_QUE_MODIFICAN.has(req.method)) return;
  // La entrega del Worker de formularios es de servidor a servidor: sin navegador, sin cookies y sin token CSRF.
  // Su protección es la firma HMAC (`firmaFormularios.ts`), que se exige dentro del propio manejador.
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
  /** Token de la sesión de esta petición (sirve para marcar «este dispositivo»). */
  token: string;
}

/**
 * SESIÓN LIMITADA: la de cualquier persona con sesión, esté su cuenta activa, suspendida o bloqueada. Solo la usan
 * las rutas que una cuenta no activa SÍ puede tocar (`GET /me`, `account/status`, `account/statement`). `401` si no
 * hay sesión.
 */
export async function exigirSesionLimitada(req: Request, srv: Servidor): Promise<SesionActual> {
  const s = await srv.auth.api.getSession({ headers: req.headers });
  if (!s) throw noAutenticado();
  await comprobarInactividad(srv, s.user.id, s.session.token);
  return { idUsuario: s.user.id, token: s.session.token };
}

/**
 * Cierre por inactividad (Preferencias → Seguridad): si la persona lo eligió y lleva más tiempo sin actividad (el
 * navegador lo avisa con `POST /me/activity`), la sesión se BORRA y se responde como si no existiera (`401`). Si aún no
 * había anotada ninguna actividad (sesión anterior a activar la opción), se empieza a contar desde ahora.
 */
/** Margen sobre el plazo elegido: el navegador avisa de su actividad como mucho cada ~20 s. */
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
 * Devuelve la sesión de la petición o `401 unauthenticated`. Una cuenta suspendida o bloqueada PUEDE iniciar sesión
 * (para ver el motivo y dar su versión), pero con esta función recibe `403 account_suspended` en todo lo demás: es
 * el único sitio por el que pasan las rutas con sesión, así que ninguna se queda sin cerrar.
 */
export async function exigirSesion(req: Request, srv: Servidor): Promise<SesionActual> {
  const s = await exigirSesionLimitada(req, srv);
  const [u] = await srv.bd
    .select({ estado: user.estado, baja: user.bajaProgramadaEn })
    .from(user)
    .where(eq(user.id, s.idUsuario));
  if (!u) throw noAutenticado();
  if (u.estado !== "active") throw new ErrorHttp(403, "account_suspended");
  // Con la baja programada entrar NO la cancela: la sesión queda limitada hasta que la persona pulse «Reactivar»
  // (evita reactivar sin querer, p. ej. con el acceso automático del móvil). Solo `/me`, la reactivación y salir funcionan.
  if (u.baja) throw new ErrorHttp(403, "deletion_pending");
  return s;
}

/** Idioma de los textos que genera el MCP: `?lang=` si es válido; si no, `Accept-Language`; si no, español. */
export function idiomaDe(req: Request): "es" | "en" {
  const q = new URL(req.url).searchParams.get("lang");
  if (q === "es" || q === "en") return q;
  return (req.headers.get("accept-language") ?? "").toLowerCase().startsWith("en") ? "en" : "es";
}

/**
 * Idioma de un correo dirigido a una cuenta: el que la persona eligió en sus ajustes; si no eligió, el que ve en
 * pantalla ahora (`idiomaDe`). Ver `ajustes/idiomaNotificaciones.ts`.
 */
export function idiomaParaCorreo(
  srv: Servidor,
  req: Request,
  idUsuario: string,
): Promise<"es" | "en"> {
  return idiomaNotificaciones(srv.bd, idUsuario, idiomaDe(req));
}
