/**
 * Handlers of the approval inbox and the server list (`/api/v1/servers…`).
 *
 * The panel acts as an INTERMEDIARY ("proxy with security") between the browser and the administration API
 * of each MCP server with a queue. What the panel adds:
 *  - AUTHORISATION: only the person's own servers are seen and touched (404 if it is not theirs, same as if
 *    it did not exist: it does not reveal which ids exist).
 *  - 2FA required for whoever administers (owner and delegates): without it, `403 two_factor_missing`.
 *  - The server's `ADMIN_TOKEN` is stored encrypted and NEVER reaches the browser.
 *  - The `actor` of each action is set by the panel (the signed-in person's email), never by the browser.
 *  - AUDIT of each action (metadata only, without the content of publications).
 *  - Each publication goes out with `server_id` and `server_name`: the inbox is UNIFIED and ready for
 *    several servers.
 */
import { tieneDosFactoresFuertes } from "../auth/dosFactoresCorreo";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { leerPreferencias, pausaVigente } from "../ajustes/preferencias";
import { servidoresMcp, user } from "../bd/esquema";
import { ClienteCola } from "../mcp/clienteCola";
import { ColaMultiuso, type ColaServidor, type TrabajoCola } from "../mcp/colaMultiuso";
import { clienteDeMultiuso, TIPO_MULTIUSO } from "../mcp/servidorMultiuso";
import { diasRestantesToken } from "../mcp/tokenExterno";
import type { DestinoEventos } from "../mcp/concentradorEventos";
import {
  exigirSesion,
  idiomaDe,
  ipDe,
  json,
  leerJson,
  leerJsonOpcional,
  sinContenido,
  type Parametros,
  type Servidor,
} from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/** Context binding the encrypted `ADMIN_TOKEN` to ITS row (copying it to another row would be useless). */
export const contextoTokenAdmin = (idServidor: string) => `servidor:${idServidor}:token_admin`;

/** Same for the `MCP_AUTH_TOKEN` (a DIFFERENT context: one token cannot pass for the other). */
export const contextoTokenMcp = (idServidor: string) => `servidor:${idServidor}:token_mcp`;

/** An email can always identify the person in the MCP; it is used as the `actor`. */
export interface Autorizado {
  idUsuario: string;
  actor: string;
  /** The person's role (`owner`, `admin`, `user`). */
  rol: string;
  /** Token of the current session (to know whether they just confirmed their password). */
  sesion: string;
  /** Whether the person has 2FA enabled (a delegated administration permission is worthless without it). */
  dosFactores: boolean;
}

/** Session + 2FA for whoever administers. */
export async function autorizar(req: Request, srv: Servidor): Promise<Autorizado> {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // The owner and delegates must have 2FA enabled to use the inbox.
  // The owner and delegates require the STRONG factor (authenticator app), not the email code.
  const fuerte = await tieneDosFactoresFuertes(srv.bd, persona.id);
  if (persona.rol !== "user" && !fuerte) throw new ErrorHttp(403, "two_factor_missing");
  return {
    idUsuario: persona.id,
    actor: persona.email.slice(0, 100),
    rol: persona.rol,
    sesion: s.token,
    dosFactores: fuerte,
  };
}

/** The client of a server's administration API (with its token already decrypted). It also serves the periodic check, which has no request. */
export function clienteDe(
  srv: Pick<Servidor, "boveda" | "fetchMcp">,
  fila: FilaServidor,
): ClienteCola {
  // An external server has no administration API (nor queue): it should never get here.
  if (!fila.urlAdmin || !fila.tokenAdminCifrado) throw noEncontrado();
  const token = srv.boveda.descifrar(fila.tokenAdminCifrado, contextoTokenAdmin(fila.id));
  return new ClienteCola({ urlBase: fila.urlAdmin.replace(/\/+$/, ""), token }, srv.fetchMcp);
}

/** The person's server with a queue, or `404` (also if it is someone else's or has no queue). */
async function servidorDeCola(
  srv: Servidor,
  idUsuario: string,
  sid: string,
): Promise<FilaServidor> {
  if (!/^[0-9a-f-]{36}$/i.test(sid)) throw noEncontrado();
  const [fila] = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.id, sid), eq(servidoresMcp.propietario, idUsuario)));
  // A classic server with a queue or a multipurpose one (its modules with approval).
  if (!fila || (fila.tipo !== "approval-queue" && fila.tipo !== TIPO_MULTIUSO))
    throw noEncontrado();
  // Disconnected by the person: its queue stays in the MCP server and the panel does not touch it.
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  return fila;
}

/** What the browser sees of a publication: the MCP's one + the originating server. */
function aPost(job: TrabajoCola, fila: FilaServidor) {
  return { ...job, server_id: fila.id, server_name: fila.nombre };
}

/** `If-Match` with the version (`3`, `"3"` or `W/"3"`). Without it, or malformed, `422`. */
function versionDe(req: Request): number {
  const crudo = (req.headers.get("if-match") ?? "")
    .trim()
    .replace(/^W\//, "")
    .replace(/^"|"$/g, "");
  if (!/^\d+$/.test(crudo) || Number(crudo) < 1) {
    throw validacion([{ field: "if-match", code: "required" }]);
  }
  return Number(crudo);
}

/** Resolves the row and the client of the routes with `:sid`. */
async function contexto(req: Request, srv: Servidor, p: Parametros) {
  const a = await autorizar(req, srv);
  const fila = await servidorDeCola(srv, a.idUsuario, p.sid ?? "");
  return { a, fila, cliente: await colaDe(srv, fila, idiomaDe(req)) };
}

/** The server's queue, with the common shape: the classic client, or the multipurpose adapter. */
export async function colaDe(
  srv: Servidor,
  fila: FilaServidor,
  idioma: "es" | "en",
): Promise<ColaServidor> {
  if (fila.tipo === TIPO_MULTIUSO) {
    const { cliente, perfil } = await clienteDeMultiuso(srv, fila);
    return new ColaMultiuso(cliente, perfil, idioma);
  }
  return clienteDe(srv, fila);
}

/* ------------------------------------------------------------------------------------------ */
/* Servers */
/* ------------------------------------------------------------------------------------------ */

/**
 * `GET /stats`: inbox notices. The days left on the Instagram token (~60 days of life) and, if some
 * server with an approval queue has NO issue date recorded, `token_date_missing: true`: without a date there is
 * no way to warn about expiry (the failure would be silent).
 */
export async function estadisticas(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const filas = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, s.idUsuario));
  // A disconnected server gives no notices.
  const colas = filas.filter((f) => f.tipo === "approval-queue" && f.conectado);
  const dias = colas
    .map((f) => diasRestantesToken(f.tokenExternoEmitidoEn, Date.now(), f.tokenExternoVigenciaDias))
    .filter((d): d is number => d !== null);
  return json({
    token_expires_in_days: dias.length ? Math.min(...dias) : null,
    token_date_missing: colas.some(
      (f) =>
        diasRestantesToken(f.tokenExternoEmitidoEn, Date.now(), f.tokenExternoVigenciaDias) ===
        null,
    ),
  });
}

/* ------------------------------------------------------------------------------------------ */
/* Publications */
/* ------------------------------------------------------------------------------------------ */

const ESTADOS = [
  "pending_approval",
  "rejected",
  "pending",
  "processing",
  "published",
  "failed",
] as const;
const ConsultaLista = z.object({
  status: z.enum(ESTADOS).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(500).optional(),
  trashed: z.enum(["true", "false"]).default("false"),
});

/** `GET /servers/:sid/posts` (`?status=&limit=&cursor=&trashed=true`). */
export async function postsListar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { fila, cliente } = await contexto(req, srv, p);
  const q = ConsultaLista.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success)
    throw validacion(q.error.issues.map((i) => ({ field: i.path.join("."), code: i.code })));
  const pagina = await cliente.listar({
    estado: q.data.status,
    limite: q.data.limit,
    cursor: q.data.cursor,
    papelera: q.data.trashed === "true",
  });
  return json({ items: pagina.jobs.map((j) => aPost(j, fila)), next_cursor: pagina.next_cursor });
}

/** `GET /servers/:sid/posts/:id`. */
export async function postObtener(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { fila, cliente } = await contexto(req, srv, p);
  const job = await cliente.obtener(p.id ?? "");
  return json(aPost(job, fila), 200, new Headers({ etag: `"${job.version}"` }));
}

const Edicion = z
  .object({
    caption: z.string().max(5000).optional(),
    alt_text: z.string().max(1000).optional(),
    publish_at: z.string().max(40).optional(),
  })
  .strict()
  .refine((c) => Object.keys(c).length > 0, { message: "nada que cambiar" });

/** `PATCH /servers/:sid/posts/:id` + `If-Match`. */
export async function postEditar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { a, fila, cliente } = await contexto(req, srv, p);
  const version = versionDe(req);
  const cambios = await leerJson(req, Edicion);
  const job = await cliente.editar(p.id ?? "", version, a.actor, cambios);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "publicacion.editar",
    servidor: fila.id,
    referencia: job.id,
    detalles: { version: job.version, campos: Object.keys(cambios) },
    ip: ipDe(req),
  });
  return json(aPost(job, fila), 200, new Headers({ etag: `"${job.version}"` }));
}

const Aprobacion = z.object({ publish_now: z.boolean().optional() }).strict();

/** `POST /servers/:sid/posts/:id/approve` + `If-Match` (+ `Idempotency-Key`; the MCP is already idempotent per version). */
export async function postAprobar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { a, fila, cliente } = await contexto(req, srv, p);
  // General pause ("holiday mode"): nothing new is approved; publications stay pending.
  if (pausaVigente(await leerPreferencias(srv.bd, a.idUsuario))) throw new ErrorHttp(409, "paused");
  const version = versionDe(req);
  const cuerpo = await leerJsonOpcional(req, Aprobacion);
  const job = await cliente.aprobar(p.id ?? "", version, a.actor, cuerpo.publish_now === true);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: cuerpo.publish_now ? "publicacion.aprobar_y_publicar" : "publicacion.aprobar",
    servidor: fila.id,
    referencia: job.id,
    detalles: { version: job.version },
    ip: ipDe(req),
  });
  return json(aPost(job, fila), 200, new Headers({ etag: `"${job.version}"` }));
}

const Rechazo = z.object({ reason: z.string().trim().min(1).max(500) }).strict();

/** `POST /servers/:sid/posts/:id/reject` + `If-Match`. */
export async function postRechazar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { a, fila, cliente } = await contexto(req, srv, p);
  const version = versionDe(req);
  const { reason } = await leerJson(req, Rechazo);
  const job = await cliente.rechazar(p.id ?? "", version, a.actor, reason);
  // The reason is what the agent reads: it is NOT copied into the audit trail (only that a rejection happened).
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "publicacion.rechazar",
    servidor: fila.id,
    referencia: job.id,
    detalles: { version: job.version },
    ip: ipDe(req),
  });
  return json(aPost(job, fila), 200, new Headers({ etag: `"${job.version}"` }));
}

const SinDatos = z.object({}).strict();
const ACCION_AUDITORIA = {
  unapprove: "publicacion.deshacer_aprobacion",
  reopen: "publicacion.reabrir",
  retry: "publicacion.reintentar",
  trash: "publicacion.enviar_a_papelera",
  restore: "publicacion.restaurar",
} as const;

/** Factory for `unapprove` / `reopen` / `retry` / `trash` / `restore`: they only carry the version. */
function transicion(accion: keyof typeof ACCION_AUDITORIA) {
  return async (req: Request, srv: Servidor, p: Parametros): Promise<Response> => {
    const { a, fila, cliente } = await contexto(req, srv, p);
    const version = versionDe(req);
    await leerJsonOpcional(req, SinDatos);
    const job = await cliente.transicion(p.id ?? "", accion, version, a.actor);
    await anotar(srv.bd, {
      actor: a.idUsuario,
      propietario: a.idUsuario,
      accion: ACCION_AUDITORIA[accion],
      servidor: fila.id,
      referencia: job.id,
      detalles: { version: job.version },
      ip: ipDe(req),
    });
    return json(aPost(job, fila), 200, new Headers({ etag: `"${job.version}"` }));
  };
}
export const postDeshacerAprobacion = transicion("unapprove");
/** `POST /servers/:sid/posts/:id/reopen` + `If-Match`: a rejection goes back to "pending approval". */
export const postReabrir = transicion("reopen");
/**
 * `POST /servers/:sid/posts/:id/retry` + `If-Match`: a FAILED publication goes back to "pending
 * approval". It publishes nothing: the person checks on Instagram, corrects and approves.
 */
export const postReintentar = transicion("retry");
export const postEnviarAPapelera = transicion("trash");
export const postRestaurar = transicion("restore");

/** `DELETE /servers/:sid/posts/:id` + `If-Match`: deletes FOR GOOD (only from the trash). */
export async function postEliminar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { a, fila, cliente } = await contexto(req, srv, p);
  const version = versionDe(req);
  await cliente.eliminar(p.id ?? "", version, a.actor);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "publicacion.eliminar_para_siempre",
    servidor: fila.id,
    referencia: p.id,
    ip: ipDe(req),
  });
  return sinContenido();
}

/** `POST /servers/:sid/trash/empty`. */
export async function papeleraVaciar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const { a, fila, cliente } = await contexto(req, srv, p);
  await leerJsonOpcional(req, SinDatos);
  const eliminadas = await cliente.vaciarPapelera(a.actor);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "papelera.vaciar",
    servidor: fila.id,
    detalles: { eliminadas },
    ip: ipDe(req),
  });
  return json({ deleted: eliminadas });
}

/* ------------------------------------------------------------------------------------------ */
/* Real time */
/* ------------------------------------------------------------------------------------------ */

/** `GET /events` (SSE): the events of ALL the person's servers with a queue, already with `server_id`. */
export async function eventos(req: Request, srv: Servidor): Promise<Response> {
  const a = await autorizar(req, srv);
  const liberar = srv.eventos.reservar(a.idUsuario);
  if (!liberar) throw new ErrorHttp(429, "limit_reached");
  const filas = await srv.bd
    .select({ id: servidoresMcp.id })
    .from(servidoresMcp)
    .where(
      and(
        eq(servidoresMcp.propietario, a.idUsuario),
        inArray(servidoresMcp.tipo, ["approval-queue", TIPO_MULTIUSO]),
      ),
    );

  const codificador = new TextEncoder();
  let limpiar: () => void = () => undefined;
  const flujo = new ReadableStream<Uint8Array>({
    start(controlador) {
      const escribir = (texto: string) => {
        try {
          controlador.enqueue(codificador.encode(texto));
        } catch {
          limpiar();
        }
      };
      escribir(": conectado\n\n");
      const bajas = filas.map((f) =>
        srv.eventos.suscribir(f.id, (e) => escribir(`event: ${e.nombre}\ndata: ${e.datos}\n\n`)),
      );
      // Inbox notices: they travel over this same connection, only this person's.
      bajas.push(
        srv.avisos.suscribir(a.idUsuario, (e) =>
          escribir(`event: ${e.nombre}\ndata: ${e.datos}\n\n`),
        ),
      );
      // A comment every 25 s keeps the connection alive through the tunnel and proxies.
      const latido = setInterval(() => escribir(": latido\n\n"), 25_000);
      let cerrado = false;
      limpiar = () => {
        if (cerrado) return;
        cerrado = true;
        clearInterval(latido);
        for (const baja of bajas) baja();
        liberar();
        try {
          controlador.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener("abort", limpiar);
    },
    cancel() {
      limpiar();
    },
  });
  return new Response(flujo, {
    status: 200,
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}

/** For the hub: client and name of a server (or `null` if it no longer exists). */
export async function resolverDestinoEventos(
  srv: Servidor,
  idServidor: string,
): Promise<DestinoEventos | null> {
  const [fila] = await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor));
  // A server disconnected by the person does not open a real-time connection.
  if (!fila || !fila.conectado) return null;
  if (fila.tipo === TIPO_MULTIUSO) {
    // The multipurpose MCP emits no events: the hub polls it every few seconds (see `DestinoEventos`).
    return {
      nombre: fila.nombre,
      sondear: async () => {
        const { cliente, perfil } = await clienteDeMultiuso(srv, fila);
        // Reason phrases are in Spanish: an event is delivered to all tabs alike.
        const r = await new ColaMultiuso(cliente, perfil, "es").listar({ limite: 100 });
        return r.jobs as unknown as { id: string; status: string; version: number }[];
      },
    };
  }
  return { cliente: clienteDe(srv, fila), nombre: fila.nombre };
}
