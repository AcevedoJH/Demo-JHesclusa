/**
 * Manejadores de la bandeja de aprobación y de la lista de servidores (`/api/v1/servers…`, doc 30 §3).
 *
 * El panel hace de INTERMEDIARIO («proxy con seguridad») entre el navegador y la API de administración
 * de cada servidor MCP con cola (doc 05). Lo que añade el panel:
 *  - AUTORIZACIÓN: solo se ven y se tocan los servidores de la persona (404 si no es suyo, igual que si
 *    no existiera: no se revela qué ids existen).
 *  - 2FA obligatorio para quien administra (titular y delegados): sin él, `403 two_factor_missing`.
 *  - El `ADMIN_TOKEN` del servidor se guarda cifrado y NUNCA sale al navegador.
 *  - El `actor` de cada acción lo pone el panel (el correo de la persona con sesión), nunca el navegador.
 *  - AUDITORÍA de cada acción (solo metadatos, sin el contenido de las publicaciones).
 *  - Cada publicación sale con `server_id` y `server_name`: la bandeja es UNIFICADA y lista para
 *    varios servidores (ADR-028).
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

/** Contexto que ata el `ADMIN_TOKEN` cifrado a SU fila (copiarlo a otra fila no serviría). */
export const contextoTokenAdmin = (idServidor: string) => `servidor:${idServidor}:token_admin`;

/** Igual para el `MCP_AUTH_TOKEN` (contexto DISTINTO: un token no puede hacerse pasar por el otro). */
export const contextoTokenMcp = (idServidor: string) => `servidor:${idServidor}:token_mcp`;

/** Un correo siempre puede identificar a la persona en el MCP; se usa como `actor`. */
export interface Autorizado {
  idUsuario: string;
  actor: string;
  /** Rol de la persona (`owner`, `admin`, `user`). */
  rol: string;
  /** Token de la sesión actual (para saber si acaba de confirmar su contraseña). */
  sesion: string;
  /** Si la persona tiene el 2FA activado (un permiso de administración delegado no vale sin él). */
  dosFactores: boolean;
}

/** Sesión + 2FA para quien administra. */
export async function autorizar(req: Request, srv: Servidor): Promise<Autorizado> {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // Titular y delegados deben tener el 2FA activado para usar la bandeja (doc 20 §3.5, doc 06).
  // Titular y delegados exigen el factor FUERTE (aplicación autenticadora), no el código por correo.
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

/** El cliente de la API de administración de un servidor (con su token ya descifrado). Sirve también a la comprobación periódica, que no tiene petición. */
export function clienteDe(
  srv: Pick<Servidor, "boveda" | "fetchMcp">,
  fila: FilaServidor,
): ClienteCola {
  // Un servidor externo no tiene API de administración (ni cola): nunca debería llegar aquí.
  if (!fila.urlAdmin || !fila.tokenAdminCifrado) throw noEncontrado();
  const token = srv.boveda.descifrar(fila.tokenAdminCifrado, contextoTokenAdmin(fila.id));
  return new ClienteCola({ urlBase: fila.urlAdmin.replace(/\/+$/, ""), token }, srv.fetchMcp);
}

/** El servidor con cola de la persona, o `404` (también si es de otra persona o no tiene cola). */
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
  // Un servidor con cola clásico (RecuperaFit) o un multiuso (sus módulos con aprobación).
  if (!fila || (fila.tipo !== "approval-queue" && fila.tipo !== TIPO_MULTIUSO))
    throw noEncontrado();
  // Desconectado por la persona: su cola se queda en el servidor MCP y el panel no la toca (ADR-031).
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  return fila;
}

/** Lo que ve el navegador de una publicación: la del MCP + el servidor de origen. */
function aPost(job: TrabajoCola, fila: FilaServidor) {
  return { ...job, server_id: fila.id, server_name: fila.nombre };
}

/** `If-Match` con la versión (`3`, `"3"` o `W/"3"`). Sin él, o mal formado, `422`. */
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

/** Resuelve la fila y el cliente de las rutas con `:sid`. */
async function contexto(req: Request, srv: Servidor, p: Parametros) {
  const a = await autorizar(req, srv);
  const fila = await servidorDeCola(srv, a.idUsuario, p.sid ?? "");
  return { a, fila, cliente: await colaDe(srv, fila, idiomaDe(req)) };
}

/** La cola del servidor, con la forma común: el cliente clásico, o el adaptador del multiuso. */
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
/* Servidores                                                                                 */
/* ------------------------------------------------------------------------------------------ */

/**
 * `GET /stats`: avisos de la bandeja. Los días que le quedan al token de Instagram (~60 días de vida) y, si algún
 * servidor con cola de aprobación NO tiene anotada la fecha de emisión, `token_date_missing: true`: sin fecha no
 * hay forma de avisar de la caducidad (el fallo sería silencioso).
 */
export async function estadisticas(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const filas = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, s.idUsuario));
  // Un servidor desconectado no da avisos (ADR-031).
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
/* Publicaciones                                                                              */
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

/** `POST /servers/:sid/posts/:id/approve` + `If-Match` (+ `Idempotency-Key`; el MCP ya es idempotente por versión). */
export async function postAprobar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { a, fila, cliente } = await contexto(req, srv, p);
  // Pausa general («modo vacaciones»): no se aprueba nada nuevo; las publicaciones se quedan pendientes.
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
  // El motivo es lo que lee el agente: NO se copia a la auditoría (solo que hubo rechazo).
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

/** Fábrica de `unapprove` / `reopen` / `retry` / `trash` / `restore`: solo llevan la versión. */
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
/** `POST /servers/:sid/posts/:id/reopen` + `If-Match`: un rechazo vuelve a «pendiente de aprobación». */
export const postReabrir = transicion("reopen");
/**
 * `POST /servers/:sid/posts/:id/retry` + `If-Match` (MCP-11, MCP v1.7.0): una publicación FALLIDA vuelve a «pendiente de
 * aprobación». No publica nada: la persona comprueba en Instagram, corrige y aprueba.
 */
export const postReintentar = transicion("retry");
export const postEnviarAPapelera = transicion("trash");
export const postRestaurar = transicion("restore");

/** `DELETE /servers/:sid/posts/:id` + `If-Match`: elimina PARA SIEMPRE (solo desde la papelera). */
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
/* Tiempo real                                                                                */
/* ------------------------------------------------------------------------------------------ */

/** `GET /events` (SSE): los eventos de TODOS los servidores con cola de la persona, ya con `server_id`. */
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
      // Avisos del buzón (ADR-032): viajan por esta misma conexión, solo los de esta persona.
      bajas.push(
        srv.avisos.suscribir(a.idUsuario, (e) =>
          escribir(`event: ${e.nombre}\ndata: ${e.datos}\n\n`),
        ),
      );
      // Un comentario cada 25 s mantiene viva la conexión a través del túnel y los proxies.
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
          /* ya cerrado */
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

/** Para el concentrador: cliente y nombre de un servidor (o `null` si ya no existe). */
export async function resolverDestinoEventos(
  srv: Servidor,
  idServidor: string,
): Promise<DestinoEventos | null> {
  const [fila] = await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor));
  // Un servidor desconectado por la persona (ADR-031) no abre conexión de tiempo real.
  if (!fila || !fila.conectado) return null;
  if (fila.tipo === TIPO_MULTIUSO) {
    // El MCP multiuso no emite eventos: el concentrador lo consulta cada pocos segundos (ver `DestinoEventos`).
    return {
      nombre: fila.nombre,
      sondear: async () => {
        const { cliente, perfil } = await clienteDeMultiuso(srv, fila);
        // Las frases de motivo van en español: un evento se reparte a todas las pestañas por igual.
        const r = await new ColaMultiuso(cliente, perfil, "es").listar({ limite: 100 });
        return r.jobs as unknown as { id: string; status: string; version: number }[];
      },
    };
  }
  return { cliente: clienteDe(srv, fila), nombre: fila.nombre };
}
