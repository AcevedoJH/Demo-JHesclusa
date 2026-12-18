/**
 * Handlers for MCP server management:
 *   - `GET /servers`            list of the person's servers (without calling the MCP on every request).
 *   - `GET /servers/:sid`       detail (with `ETag` = version).
 *   - `PATCH /servers/:sid`     name and category (`If-Match`).
 * Everything belongs to the owning person: another person's server gives `404`, same as if it did not exist.
 *
 * The STATE ("online" / "offline") is NOT asked of the MCP on every request: it is stored in the database
 * with the time of the last check and only re-checked when it is more than 5 minutes old,
 * refreshed by itself every 5 minutes in the background and on demand with `POST /servers/:sid/health-check` (`mcp/salud.ts`). A server DISCONNECTED by the person
 * is never checked.
 */
import { registrarError } from "../registro";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import type { Bd } from "../bd/tipos";
import { revocarDeclaraciones } from "../confianza/sello";
import { reautenticadaReciente } from "../auth/reautenticacion";
import { servidoresMcp, tokensGateway } from "../bd/esquema";
import {
  comprobarEndpointMcp,
  comprobarManifiesto,
  ErrorComprobacion,
} from "../mcp/comprobacionAlta";
import { registrarServidorCola, validarDatosServidorCola } from "../mcp/registro";
import { activarAlertaToken } from "../ajustes/preferencias";
import {
  antelacionValida,
  diasRestantesToken,
  fechaEmisionRazonable,
  fechaEmisionValida,
  vigenciaValida,
} from "../mcp/tokenExterno";
import { slugDe } from "@/lib/urlServidor";
import { clienteDeMultiuso, darDeBajaPerfilMultiuso, TIPO_MULTIUSO } from "../mcp/servidorMultiuso";
import { ColaMultiuso } from "../mcp/colaMultiuso";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { comprobarServidor, conEstadoAlDia, ESPERA_ENTRE_COMPROBACIONES_MS } from "../mcp/salud";
import { anunciarHerramientas } from "../gateway/herramientas";
import { poolDe } from "../gateway/traductor";
import { herramientaPermitida } from "../gateway/permisos";
import { autorizar, clienteDe, contextoTokenAdmin, contextoTokenMcp } from "./manejadoresCola";
import {
  exigirSesion,
  idiomaDe,
  ipDe,
  json,
  leerJson,
  type Parametros,
  type Servidor,
} from "./contexto";
import { ErrorHttp, errorDelServidorDeOrigen, noEncontrado, validacion } from "./errores";
import { limitarLlamadasAlServidor } from "./limiteUpstream";
import { servidorAnadirExterno } from "./manejadoresExternos";

import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/** Server categories: closed list, the same one the interface uses. */
export const CATEGORIAS = CATEGORIAS_SERVIDOR;

/** The person's server (any type), or `404`. */
export async function servidorDeLaPersona(
  srv: Servidor,
  idUsuario: string,
  sid: string,
): Promise<FilaServidor> {
  if (!/^[0-9a-f-]{36}$/i.test(sid)) throw noEncontrado();
  const [fila] = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.id, sid), eq(servidoresMcp.propietario, idUsuario)));
  if (!fila) throw noEncontrado();
  return fila;
}

/** What the browser sees of a server (never internal addresses or tokens). */
export function servidorAApi(f: FilaServidor, hostBloqueado = false) {
  return {
    id: f.id,
    name: f.nombre,
    slug: f.slug,
    origin: f.origen,
    type: f.tipo,
    transport: f.transporte,
    category: f.categoria,
    connected: f.conectado,
    status: f.ultimoEstado === "online" ? "online" : "offline",
    // Since when it has been continuously offline (`null` if online): the panel says that, if it returns within 1 hour, there is nothing to worry about.
    down_since: f.ultimoEstado === "online" ? null : (f.caidoDesde?.toISOString() ?? null),
    tools_count: f.herramientasN,
    last_checked_at: (f.ultimaComprobacion ?? f.creadoEn).toISOString(),
    server_version: f.versionServidor,
    contract_version: f.versionContrato,
    version: f.version,
    // External only: what was signed changed and it must be re-confirmed to use it again.
    ...(f.origen === "external"
      ? {
          requires_reconfirmation: f.requiereReconfirmacion,
          // The owner disabled it for everybody, or its domain is blocked: it cannot be used.
          disabled_by_owner: f.desactivadoPorTitular,
          host_blocked: hostBloqueado,
        }
      : {}),
    // Only on servers with a queue: when the Instagram token was issued and the days left (`null` = unknown).
    // With queue and multipurpose: validity ("valid for") and warning lead time (`null` = no warning).
    ...(f.tipo === "approval-queue" || f.tipo === "multipurpose"
      ? {
          token_issued_on: f.tokenExternoEmitidoEn ?? null,
          token_valid_days: f.tokenExternoVigenciaDias,
          token_warning_days: f.tokenExternoAvisoDias,
          token_days_left: diasRestantesToken(
            f.tokenExternoEmitidoEn,
            Date.now(),
            f.tokenExternoVigenciaDias,
          ),
        }
      : {}),
  };
}

/**
 * An external server disabled by the owner, or on a blocked domain, is not queried (neither checked, nor
 * explored, nor reconnected, nor re-confirmed): `403` with the reason. Removing or disconnecting it is allowed.
 */
export async function exigirUsable(srv: Servidor, f: FilaServidor): Promise<void> {
  if (f.origen !== "external") return;
  if (f.desactivadoPorTitular) throw new ErrorHttp(403, "server_disabled");
  if (f.host && (await hostEstaBloqueado(srv.bd, f.host))) throw new ErrorHttp(403, "host_blocked");
}

/** `GET /servers`: the person's servers. */
export async function servidoresListar(req: Request, srv: Servidor): Promise<Response> {
  // Read-only: the session is enough (as until now). Changing anything also requires 2FA.
  const a = { idUsuario: (await exigirSesion(req, srv)).idUsuario };
  const filas = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, a.idUsuario));
  const alDia = await Promise.all(filas.map((f) => conEstadoAlDia(srv, f)));
  alDia.sort((x, y) => x.nombre.localeCompare(y.nombre, "es") || x.slug.localeCompare(y.slug));
  const bloqueados = await Promise.all(
    alDia.map((f) => (f.host ? hostEstaBloqueado(srv.bd, f.host) : false)),
  );
  return json({ items: alDia.map((f, i) => servidorAApi(f, bloqueados[i])), next_cursor: null });
}

/** `GET /servers/:sid`: a server's detail, with its version in `ETag`. */
export async function servidorObtener(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = { idUsuario: (await exigirSesion(req, srv)).idUsuario };
  const fila = await conEstadoAlDia(srv, await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? ""));
  const bloqueado = fila.host ? await hostEstaBloqueado(srv.bd, fila.host) : false;
  return json(servidorAApi(fila, bloqueado), 200, new Headers({ etag: `"${fila.version}"` }));
}

/**
 * Validates and translates the Instagram token's expiry (issue date, "valid for" and warning lead time) into
 * columns. Throws `422` with the field. Asking for a warning without a known date makes no sense (there would be nothing to count from).
 */
export function validarCaducidadToken(
  c: {
    issuedOn?: string | null;
    validDays?: number;
    warningDays?: number | null;
  },
  actual: Pick<FilaServidor, "tokenExternoEmitidoEn"> | null,
): Partial<FilaServidor> {
  const r: Partial<FilaServidor> = {};
  if (c.issuedOn !== undefined) {
    if (c.issuedOn !== null && !fechaEmisionRazonable(c.issuedOn))
      throw validacion([{ field: "token_issued_on", code: "invalid" }]);
    r.tokenExternoEmitidoEn = c.issuedOn;
  }
  if (c.validDays !== undefined) {
    if (!vigenciaValida(c.validDays))
      throw validacion([{ field: "token_valid_days", code: "invalid" }]);
    r.tokenExternoVigenciaDias = c.validDays;
  }
  if (c.warningDays !== undefined) {
    if (c.warningDays !== null && !antelacionValida(c.warningDays))
      throw validacion([{ field: "token_warning_days", code: "invalid" }]);
    const fecha =
      r.tokenExternoEmitidoEn !== undefined
        ? r.tokenExternoEmitidoEn
        : (actual?.tokenExternoEmitidoEn ?? null);
    if (c.warningDays !== null && !fecha)
      throw validacion([{ field: "token_issued_on", code: "required" }]);
    r.tokenExternoAvisoDias = c.warningDays;
  }
  return r;
}

const Edicion = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    category: z.enum(CATEGORIAS).optional(),
    /** Date (YYYY-MM-DD) on which the Instagram token was issued; `null` deletes it. Servers with a queue only. */
    token_issued_on: z.string().nullable().optional(),
    /** Days the token is valid from issue (1–3650). */
    token_valid_days: z.number().optional(),
    /** Days of lead time for the expiry warning (3, 7, 14 or 30); `null` = no warning. */
    token_warning_days: z.number().nullable().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "sin cambios" });

/** `If-Match` with the version (`3`, `"3"` or `W/"3"`); without it, `422`. */
function versionDe(req: Request): number {
  const crudo = (req.headers.get("if-match") ?? "")
    .trim()
    .replace(/^W\//, "")
    .replace(/^"|"$/g, "");
  if (!/^\d+$/.test(crudo) || Number(crudo) < 1)
    throw validacion([{ field: "if-match", code: "required" }]);
  return Number(crudo);
}

/** `PATCH /servers/:sid` `{ name?, category? }` + `If-Match`: changes the name or category. */
export async function servidorEditar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await autorizar(req, srv);
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  const version = versionDe(req);
  const cambios = await leerJson(req, Edicion);
  if (version !== fila.version) {
    throw new ErrorHttp(412, "version_conflict", { currentVersion: fila.version });
  }
  const quiereToken =
    cambios.token_issued_on !== undefined ||
    cambios.token_valid_days !== undefined ||
    cambios.token_warning_days !== undefined;
  if (quiereToken && fila.tipo !== "approval-queue" && fila.tipo !== "multipurpose")
    throw validacion([{ field: "token_issued_on", code: "invalid" }]);
  const caducidad = validarCaducidadToken(
    {
      issuedOn: cambios.token_issued_on,
      validDays: cambios.token_valid_days,
      warningDays: cambios.token_warning_days,
    },
    fila,
  );
  const nuevos: Partial<FilaServidor> = {
    ...(cambios.name !== undefined ? { nombre: cambios.name } : {}),
    ...(cambios.category !== undefined ? { categoria: cambios.category } : {}),
    ...caducidad,
    version: fila.version + 1,
  };
  // Atomic: it only changes if the version is still the one the person saw.
  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set(nuevos)
    .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.version, version)))
    .returning();
  if (!nueva) throw new ErrorHttp(412, "version_conflict", { currentVersion: fila.version + 1 });
  // When asking for the warning, the account's preference is switched on by itself (never switched off by itself).
  if (typeof cambios.token_warning_days === "number")
    await activarAlertaToken(srv.bd, a.idUsuario, "instagram");
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "servidor.editar",
    servidor: fila.id,
    detalles: { campos: Object.keys(cambios), version: nueva.version },
    ip: ipDe(req),
  });
  return json(servidorAApi(nueva), 200, new Headers({ etag: `"${nueva.version}"` }));
}

/**
 * `POST /servers/:sid/health-check`: checks NOW whether the server responds and returns its updated state.
 * So as not to hammer the server, if it was checked less than 5 seconds ago the stored value is returned. A server
 * DISCONNECTED by the person is not checked: `409 server_disconnected` (it must be connected first).
 */
export async function servidorComprobar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await autorizar(req, srv);
  limitarLlamadasAlServidor(srv, a.idUsuario);
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  await exigirUsable(srv, fila);
  const ahora = Date.now();
  const muyReciente =
    fila.ultimaComprobacion !== null &&
    ahora - fila.ultimaComprobacion.getTime() < ESPERA_ENTRE_COMPROBACIONES_MS;
  let actual = muyReciente ? fila : await comprobarServidor(srv, fila, ahora);
  // If it responds and has an MCP address, it takes the chance to refresh how many tools it advertises (if that fails, no harm
  // done: the state is already recorded and the count is refreshed when opening the explorer).
  // (An external one already counts its tools when checked: the list is not requested twice.)
  if (
    !muyReciente &&
    actual.ultimoEstado === "online" &&
    actual.urlMcp &&
    actual.origen !== "external"
  ) {
    try {
      const n = (await anunciarHerramientas(srv, actual)).length;
      await srv.bd
        .update(servidoresMcp)
        .set({ herramientasN: n })
        .where(eq(servidoresMcp.id, fila.id));
      actual = { ...actual, herramientasN: n };
    } catch {
      /* the previous count is kept */
    }
  }
  return json(servidorAApi(actual), 200, new Headers({ etag: `"${actual.version}"` }));
}

/**
 * `GET /servers/:sid/tools`: the tools the server advertises (really requested from the server). Each one says
 * whether agents may use it (`allowed`, according to the server's per-tool permissions). It stores how many there are
 * (`tools_count`). A disconnected server is not queried (`409 server_disconnected`); if it does not answer, a generic `502`
 * without details; without an MCP address, `503 server_not_configured`.
 */
export async function servidorHerramientas(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = { idUsuario: (await exigirSesion(req, srv)).idUsuario };
  limitarLlamadasAlServidor(srv, a.idUsuario);
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  await exigirUsable(srv, fila);
  let lista;
  try {
    lista = await anunciarHerramientas(srv, fila);
  } catch (e) {
    if (e instanceof ErrorHttp) throw e; // e.g. 503 server_not_configured
    registrarError({ mensaje: "herramientas_no_obtenidas" });
    throw errorDelServidorDeOrigen();
  }
  await srv.bd
    .update(servidoresMcp)
    .set({ herramientasN: lista.length })
    .where(eq(servidoresMcp.id, fila.id));
  const politica = fila.herramientasPermitidas ?? null;
  return json({
    items: lista.map((h) => ({ ...h, allowed: herramientaPermitida(politica, h.name) })),
  });
}

/** The server as it stands after a change, with the new version in `ETag`. */
const respuestaServidor = (f: FilaServidor) =>
  json(servidorAApi(f), 200, new Headers({ etag: `"${f.version}"` }));

/**
 * `POST /servers/:sid/disconnect`: the person DISCONNECTS the server, temporarily and reversibly.
 * Nothing is deleted (its queue and data stay in the MCP server; its gateway tokens stay alive): the gateway
 * rejects what the agent asks of it (`503 server_disconnected`), the panel stops checking it and opening its real-time
 * channel, and its inbox queue gives `409 server_disconnected`. Repeating it changes nothing (idempotent).
 */
export async function servidorDesconectar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await autorizar(req, srv);
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  if (!fila.conectado) return respuestaServidor(fila);
  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set({ conectado: false, desconectadoEn: new Date(), version: fila.version + 1 })
    .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.conectado, true)))
    .returning();
  if (!nueva) return respuestaServidor(await servidorDeLaPersona(srv, a.idUsuario, fila.id));
  // Open connections to that server are cut NOW (the gateway's and the real-time one).
  srv.eventos.pausar(fila.id);
  await poolDe(srv).cerrarServidor(fila.id);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "servidor.desconectar",
    servidor: fila.id,
    ip: ipDe(req),
  });
  return respuestaServidor(nueva);
}

/**
 * `POST /servers/:sid/connect`: reconnects a disconnected server. BEFORE counting it as active it is
 * checked that it responds (otherwise `502` and it stays disconnected). Connecting asks for no confirmation. Idempotent.
 */
export async function servidorConectar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await autorizar(req, srv);
  limitarLlamadasAlServidor(srv, a.idUsuario);
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  if (fila.conectado) return respuestaServidor(fila);
  await exigirUsable(srv, fila);
  if (fila.tipo === "approval-queue" || fila.origen === "external") {
    // The check ignores that it is disconnected (that is exactly what is being changed) and stores its result.
    const prueba = await comprobarServidor(srv, { ...fila, conectado: true });
    if (prueba.ultimoEstado !== "online") throw errorDelServidorDeOrigen();
  }
  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set({ conectado: true, desconectadoEn: null, version: fila.version + 1 })
    .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.conectado, false)))
    .returning();
  if (!nueva) return respuestaServidor(await servidorDeLaPersona(srv, a.idUsuario, fila.id));
  srv.eventos.reanudar(fila.id);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "servidor.conectar",
    servidor: fila.id,
    ip: ipDe(req),
  });
  return respuestaServidor(nueva);
}

/* ------------------------------------------------------------------------------------------ */
/* Delete */
/* ------------------------------------------------------------------------------------------ */

/** The person's active gateway tokens whose scope includes this server (without those with scope "all"). */
async function tokensConEsteServidor(srv: Servidor, idUsuario: string, sid: string) {
  const activos = await srv.bd
    .select()
    .from(tokensGateway)
    .where(eq(tokensGateway.propietario, idUsuario));
  return activos.filter((t) => !t.revocadoEn && !t.todos && t.servidores.includes(sid));
}

/** Time allowed to read the server's counters when computing the impact (if it does not answer, "unknown" is reported). */
const PLAZO_IMPACTO_MS = 3_000;

/**
 * `GET /servers/:sid/deletion-impact`: what would happen on DELETING the server, to show in the first confirmation
 * window: how many publications were pending or queued (`null` if the server does not answer) and which gateway
 * tokens would be revoked (scope only this server) or would lose this server from their scope (scope of several).
 */
export async function servidorImpactoEliminar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = { idUsuario: (await exigirSesion(req, srv)).idUsuario };
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  let pendientes: number | null = null;
  let enCola: number | null = null;
  if (fila.tipo === "approval-queue") {
    try {
      const e = await Promise.race([
        clienteDe(srv, fila).estadisticas(),
        new Promise<never>((_, no) => setTimeout(() => no(new Error("plazo")), PLAZO_IMPACTO_MS)),
      ]);
      pendientes = e.counts.pending_approval ?? 0;
      enCola = (e.counts.pending ?? 0) + (e.counts.processing ?? 0);
    } catch {
      /* does not answer: "unknown" is left */
    }
  }
  const tokens = await tokensConEsteServidor(srv, a.idUsuario, fila.id);
  const resumen = (t: (typeof tokens)[number]) => ({ id: t.id, name: t.nombre });
  return json({
    pending_approval: pendientes,
    queued: enCola,
    tokens_revoked: tokens.filter((t) => t.servidores.length === 1).map(resumen),
    tokens_trimmed: tokens.filter((t) => t.servidores.length > 1).map(resumen),
  });
}

const Eliminacion = z.object({ confirm_name: z.string().trim().min(1).max(120) }).strict();

/**
 * `DELETE /servers/:sid` `{ confirm_name }`: DELETES the server from the panel, irreversibly. Its exact name must be
 * typed (second confirmation). The connection and encrypted credentials are deleted; the audit trail and the Activity history are kept;
 * gateway tokens scoped to ONLY this server are REVOKED and those that had several lose this one; those with scope "all" continue. Nothing is touched in the MCP server (its publications
 * and data stay there), EXCEPT on a multipurpose server: there its profile is first deregistered in the MCP.
 */
export async function servidorEliminar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await autorizar(req, srv);
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  const { confirm_name } = await leerJson(req, Eliminacion);
  if (confirm_name !== fila.nombre) {
    throw validacion([{ field: "confirm_name", code: "mismatch" }]);
  }
  // MULTIPURPOSE server: its profile is deregistered in the MCP first (credentials and queues included). If the MCP does not answer
  // (502), NOTHING is deleted here: the person's credentials and data would be left alive there with no owner.
  await darDeBajaPerfilMultiuso(srv, fila);
  const afectados = await tokensConEsteServidor(srv, a.idUsuario, fila.id);
  const ahora = new Date();
  let revocados = 0;
  let recortados = 0;
  await srv.bd.transaction(async (tx) => {
    for (const t of afectados) {
      const resto = t.servidores.filter((s) => s !== fila.id);
      if (resto.length === 0) {
        await tx.update(tokensGateway).set({ revocadoEn: ahora }).where(eq(tokensGateway.id, t.id));
        revocados += 1;
      } else {
        await tx.update(tokensGateway).set({ servidores: resto }).where(eq(tokensGateway.id, t.id));
        recortados += 1;
      }
    }
    // Trust declarations are NOT deleted (they are the record): they are only marked as revoked.
    await revocarDeclaraciones(tx as unknown as Bd, fila.id, ahora);
    await tx.delete(servidoresMcp).where(eq(servidoresMcp.id, fila.id));
  });
  // Open connections to that server are cut.
  srv.eventos.pausar(fila.id);
  await poolDe(srv).cerrarServidor(fila.id);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "servidor.eliminar",
    servidor: fila.id,
    detalles: { slug: fila.slug, tokens_revocados: revocados, tokens_recortados: recortados },
    ip: ipDe(req),
  });
  return json({ deleted: true, tokens_revoked: revocados, tokens_trimmed: recortados });
}

/* ------------------------------------------------------------------------------------------ */
/* Registering platform servers */
/* ------------------------------------------------------------------------------------------ */

/** Maximum servers per person. */
export const MAX_SERVIDORES_POR_PERSONA = 20;

const AltaPlataforma = z
  .object({
    origin: z.literal("platform"),
    name: z.string().trim().min(1).max(60),
    slug: z.string().trim().optional(),
    /** INTERNAL address of the server's administration API. */
    url: z.string().trim().min(1).max(300),
    /** The server's `ADMIN_TOKEN`. */
    token: z.string().min(1).max(300),
    /** INTERNAL address of the MCP itself (the agents' one) and its `MCP_AUTH_TOKEN`: they go together or neither goes. */
    mcp_url: z.string().trim().min(1).max(300).optional(),
    mcp_token: z.string().min(1).max(300).optional(),
    category: z.enum(CATEGORIAS).default("social"),
    /** Date (YYYY-MM-DD) on which the Instagram token was issued, if known. */
    token_issued_on: z.string().trim().optional(),
    token_valid_days: z.number().optional(),
    token_warning_days: z.number().nullable().optional(),
  })
  .strict();

/** Body field an error from `validarDatosServidorCola` refers to. */
function campoDeError(mensaje: string): string {
  if (mensaje.startsWith("slug")) return "slug";
  if (mensaje.includes("MCP_AUTH_TOKEN")) return "mcp_token";
  if (mensaje.includes("ADMIN_TOKEN")) return "token";
  if (mensaje.startsWith("urlAdmin")) return "url";
  if (mensaje.startsWith("urlMcp")) return "mcp_url";
  if (mensaje.includes("tokenExterno")) return "token_issued_on";
  return "body";
}

/**
 * `POST /servers`: registers a PLATFORM server from the panel (replaces the `servidor` command). Owner
 * only, with 2FA and with the password confirmed less than 5 minutes ago (`POST /auth/reauth`; otherwise
 * `403 reauth_required`): the addresses are INTERNAL and the tokens are secrets. Before saving it is checked that the
 * server responds with that token and is of approval-queue type, and that its MCP endpoint accepts its token
 * (`422 server_check_failed` with the reason). A repeated `slug` overwrites nothing (`409 already_exists`). Tokens
 * are stored ENCRYPTED and never come out again. EXTERNAL servers (third-party) have their own route in `manejadoresExternos.ts`
 * (trust declaration and full anti-SSRF).
 */
export async function servidorAnadir(req: Request, srv: Servidor): Promise<Response> {
  const a = await autorizar(req, srv);
  limitarLlamadasAlServidor(srv, a.idUsuario);
  const base = await leerJson(req, z.object({ origin: z.string().optional() }).loose());
  // Third-party servers have their own route (trust declaration, anti-SSRF).
  if (base.origin === "external") return servidorAnadirExterno(req, srv, base);
  if (base.origin !== "platform") throw new ErrorHttp(501, "not_implemented");
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");

  const analizado = AltaPlataforma.safeParse(base);
  if (!analizado.success) {
    throw validacion(
      analizado.error.issues.map((i) => ({
        // A field that does not exist names itself; the rest, by their path.
        field: i.code === "unrecognized_keys" ? String(i.keys[0]) : String(i.path[0] ?? "body"),
        code: "invalid",
      })),
    );
  }
  const c = analizado.data;
  const datos = {
    propietario: a.idUsuario,
    nombre: c.name,
    slug: c.slug && c.slug !== "" ? c.slug : slugDe(c.name),
    urlAdmin: c.url,
    tokenAdmin: c.token,
    ...(c.token_issued_on ? { tokenExternoEmitidoEn: c.token_issued_on } : {}),
    ...(c.mcp_url !== undefined ? { urlMcp: c.mcp_url } : {}),
    ...(c.mcp_token !== undefined ? { tokenMcp: c.mcp_token } : {}),
  };
  try {
    validarDatosServidorCola(datos);
    if (c.token_issued_on && !fechaEmisionValida(c.token_issued_on))
      throw new Error("tokenExterno fecha");
  } catch (e) {
    throw validacion([
      { field: campoDeError(e instanceof Error ? e.message : ""), code: "invalid" },
    ]);
  }

  const caducidad = validarCaducidadToken(
    {
      issuedOn: c.token_issued_on,
      validDays: c.token_valid_days,
      warningDays: c.token_warning_days,
    },
    null,
  );

  const propios = await srv.bd
    .select({ slug: servidoresMcp.slug })
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, a.idUsuario));
  if (propios.length >= MAX_SERVIDORES_POR_PERSONA) throw new ErrorHttp(409, "limit_reached");
  if (propios.some((p) => p.slug === datos.slug)) throw new ErrorHttp(409, "already_exists");

  // Checked BEFORE saving: a mistyped value fails with the reason, leaving nothing half-done.
  try {
    await comprobarManifiesto(datos.urlAdmin, datos.tokenAdmin, srv.fetchMcp);
    if (datos.urlMcp !== undefined && datos.tokenMcp !== undefined) {
      await comprobarEndpointMcp(datos.urlMcp, datos.tokenMcp, srv.fetchMcp);
    }
  } catch (e) {
    if (e instanceof ErrorComprobacion) {
      const campo = e.motivo.startsWith("endpoint")
        ? e.motivo === "endpoint_token_rejected"
          ? "mcp_token"
          : "mcp_url"
        : e.motivo === "token_rejected"
          ? "token"
          : "url";
      throw new ErrorHttp(422, "server_check_failed", {
        errors: [{ field: campo, code: e.motivo }],
      });
    }
    throw e;
  }

  const { id } = await registrarServidorCola(srv.bd, srv.boveda, datos);
  await srv.bd
    .update(servidoresMcp)
    .set({ categoria: c.category, ...caducidad })
    .where(eq(servidoresMcp.id, id));
  if (typeof c.token_warning_days === "number")
    await activarAlertaToken(srv.bd, a.idUsuario, "instagram");
  const [fila] = await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, id));
  const alDia = await comprobarServidor(srv, fila!);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "servidor.registrar",
    servidor: id,
    detalles: { slug: datos.slug, categoria: c.category, via: "panel" },
    ip: ipDe(req),
  });
  return json(
    servidorAApi(alDia),
    201,
    new Headers({ etag: `"${alDia.version}"`, location: `/api/v1/servers/${id}` }),
  );
}

/**
 * `GET /servers/:sid/queue-summary`: the counters of THIS server's approval queue (its page's "Inbox" tab):
 * pending approval, queued, published, rejected, with error, in the trash and when the next publication is.
 * Only for servers with a queue (`404` if they have none); disconnected, `409 server_disconnected`;
 * if it does not answer, generic `502`.
 */
export async function servidorResumenCola(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = { idUsuario: (await exigirSesion(req, srv)).idUsuario };
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  if (fila.tipo !== "approval-queue" && fila.tipo !== TIPO_MULTIUSO) throw noEncontrado();
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  if (fila.tipo === TIPO_MULTIUSO) {
    // The multipurpose server has no stats of its own: its proposals are counted (no trash or next date).
    try {
      const { cliente, perfil } = await clienteDeMultiuso(srv, fila);
      const n = await new ColaMultiuso(cliente, perfil, idiomaDe(req)).resumen();
      return json({
        pending_approval: n.pending_approval ?? 0,
        queued: (n.pending ?? 0) + (n.processing ?? 0),
        published: n.published ?? 0,
        rejected: n.rejected ?? 0,
        failed: n.failed ?? 0,
        trashed: 0,
        next_publish_at: null,
      });
    } catch (err) {
      if (err instanceof ErrorHttp) throw err;
      throw errorDelServidorDeOrigen();
    }
  }
  let e;
  try {
    e = await clienteDe(srv, fila).estadisticas();
  } catch (err) {
    if (err instanceof ErrorHttp) throw err;
    throw errorDelServidorDeOrigen();
  }
  const n = (clave: string) => e.counts[clave] ?? 0;
  return json({
    pending_approval: n("pending_approval"),
    queued: n("pending") + n("processing"),
    published: n("published"),
    rejected: n("rejected"),
    failed: n("failed"),
    trashed: e.trashed,
    next_publish_at: e.next_publish_at,
  });
}

const Credenciales = z
  .object({
    /** New `ADMIN_TOKEN` for the server. */
    admin_token: z.string().min(1).max(300).optional(),
    /** New `MCP_AUTH_TOKEN` (only if the server has an MCP address). */
    mcp_token: z.string().min(1).max(300).optional(),
  })
  .strict()
  .refine((v) => v.admin_token !== undefined || v.mcp_token !== undefined, {
    message: "sin cambios",
  });

/**
 * `PUT /servers/:sid/credentials` `{ admin_token?, mcp_token? }`: ROTATES the credentials of a platform
 * server. Owner only, with 2FA and the password confirmed less than 5 minutes ago. The new tokens are
 * checked against the server BEFORE saving (if they are not valid, nothing is touched and it says which fails); they are stored
 * encrypted, the gateway's shared connection is closed so it uses the new one, and the response NEVER includes tokens.
 */
export async function servidorRotarCredenciales(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await autorizar(req, srv);
  limitarLlamadasAlServidor(srv, a.idUsuario);
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");
  const fila = await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? "");
  if (fila.origen !== "platform" || fila.tipo !== "approval-queue") throw noEncontrado();
  if (!fila.urlAdmin || !fila.tokenAdminCifrado) throw noEncontrado();
  const urlAdmin = fila.urlAdmin;
  const tokenAdminCifrado = fila.tokenAdminCifrado;
  const c = await leerJson(req, Credenciales);
  if (c.mcp_token !== undefined && !fila.urlMcp) {
    throw validacion([{ field: "mcp_token", code: "invalid" }]);
  }
  // The current tokens that are not changed serve to check that the two are still different.
  const adminFinal =
    c.admin_token ?? srv.boveda.descifrar(tokenAdminCifrado, contextoTokenAdmin(fila.id));
  const mcpFinal =
    c.mcp_token ??
    (fila.tokenMcpCifrado
      ? srv.boveda.descifrar(fila.tokenMcpCifrado, contextoTokenMcp(fila.id))
      : undefined);
  const errores: { field: string; code: string }[] = [];
  if (c.admin_token !== undefined && c.admin_token.length < 32)
    errores.push({ field: "admin_token", code: "too_short" });
  if (c.mcp_token !== undefined && c.mcp_token.length < 32)
    errores.push({ field: "mcp_token", code: "too_short" });
  if (mcpFinal !== undefined && mcpFinal === adminFinal)
    errores.push({ field: c.mcp_token !== undefined ? "mcp_token" : "admin_token", code: "same" });
  if (errores.length > 0) throw validacion(errores);

  try {
    if (c.admin_token !== undefined)
      await comprobarManifiesto(urlAdmin, c.admin_token, srv.fetchMcp);
    if (c.mcp_token !== undefined && fila.urlMcp)
      await comprobarEndpointMcp(fila.urlMcp, c.mcp_token, srv.fetchMcp);
  } catch (e) {
    if (e instanceof ErrorComprobacion) {
      const campo = e.motivo.startsWith("endpoint") ? "mcp_token" : "admin_token";
      throw new ErrorHttp(422, "server_check_failed", {
        errors: [{ field: campo, code: e.motivo }],
      });
    }
    throw e;
  }

  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set({
      ...(c.admin_token !== undefined
        ? { tokenAdminCifrado: srv.boveda.cifrar(c.admin_token, contextoTokenAdmin(fila.id)) }
        : {}),
      ...(c.mcp_token !== undefined
        ? { tokenMcpCifrado: srv.boveda.cifrar(c.mcp_token, contextoTokenMcp(fila.id)) }
        : {}),
      version: fila.version + 1,
    })
    .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.version, fila.version)))
    .returning();
  if (!nueva) throw new ErrorHttp(412, "version_conflict", { currentVersion: fila.version + 1 });
  await poolDe(srv).cerrarServidor(fila.id);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: a.idUsuario,
    accion: "servidor.credenciales",
    servidor: fila.id,
    detalles: {
      campos: [
        ...(c.admin_token !== undefined ? ["admin_token"] : []),
        ...(c.mcp_token !== undefined ? ["mcp_token"] : []),
      ],
    },
    ip: ipDe(req),
  });
  return json(servidorAApi(nueva), 200, new Headers({ etag: `"${nueva.version}"` }));
}
