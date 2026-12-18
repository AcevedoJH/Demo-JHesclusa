/**
 * Registering an EXTERNAL MCP server: `POST /servers` with `origin: "external"`.
 *
 * It is the most delicate part of the panel: it connects to a THIRD PARTY's server. That is why, in order and without touching the network
 * until everything cheap is fine: session with 2FA (any role) → limit → recently confirmed password → valid body →
 * signed trust declaration (current text + exact fingerprint) → allowed URL and host
 * not blocked → per-person limits → ONLY THEN the probe (`tools/list` through the secure client). The server and
 * its sealed declaration are stored in ONE transaction: either both remain or neither.
 */
import { tieneDosFactoresFuertes } from "../auth/dosFactoresCorreo";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { olvidarReautenticacion, reautenticadaReciente } from "../auth/reautenticacion";
import { servidoresMcp, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { aceptadasDe, comparar } from "../confianza/huella";
import { marcarSiCambio } from "../confianza/reconfirmacion";
import { poolDe } from "../gateway/traductor";
import { registrarDeclaracion } from "../confianza/sello";
import { comprobarDeclaracion } from "../confianza/texto";
import { ErrorSonda, fetchDeExterno, sondearExterno } from "../mcp/sondaExterna";
import { ErrorDestino, validarUrlExterna } from "../seguridad/destinoExterno";
import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";
import { slugDe } from "@/lib/urlServidor";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { contextoTokenMcp } from "./manejadoresCola";
import { exigirSesion, ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { limitarLlamadasAlServidor } from "./limiteUpstream";
import { exigirUsable, servidorAApi, servidorDeLaPersona } from "./manejadoresServidores";

/** Maximum external servers per person (each one is a risk surface). */
export const MAX_EXTERNOS_POR_PERSONA = 5;
const MAX_SERVIDORES_TOTAL = 20;

const AltaExterna = z
  .object({
    origin: z.literal("external"),
    name: z.string().trim().min(1).max(60),
    slug: z.string().trim().optional(),
    /** PUBLIC address of the MCP endpoint (https). */
    url: z.string().trim().min(1).max(2048),
    /** Credential that server accepts (sent as `Authorization: Bearer`). */
    token: z.string().min(1).max(2000),
    category: z.enum(CATEGORIAS_SERVIDOR).default("otros"),
    transport: z.literal("streamable-http").optional(),
  })
  .strict();

const Declaracion = z
  .object({
    accepted: z.boolean(),
    version: z.string().max(40),
    language: z.string().max(5),
    sha256: z.string().max(64),
  })
  .strict();

/** The session identifier is NOT stored as is (it is a credential): only a short fingerprint. */
const huellaSesion = (token: string) =>
  createHash("sha256").update(token).digest("hex").slice(0, 16);

function camposInvalidos(e: z.ZodError) {
  return e.issues.map((i) => ({
    field: i.code === "unrecognized_keys" ? String(i.keys[0]) : String(i.path[0] ?? "body"),
    code: "invalid",
  }));
}

/**
 * Who may sign a declaration (registration or re-confirmation): session, 2FA enabled (for ALL roles: an external server
 * receives whatever your agent sends it), call limit and recently confirmed password.
 */
async function exigirFirmante(req: Request, srv: Servidor) {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  if (!(await tieneDosFactoresFuertes(srv.bd, persona.id)))
    throw new ErrorHttp(403, "two_factor_missing");
  limitarLlamadasAlServidor(srv, s.idUsuario);
  if (!reautenticadaReciente(s.token)) throw new ErrorHttp(403, "reauth_required");
  return s;
}

/** The signed declaration: ticked box and exact text (current version + fingerprint). `422 trust_required` otherwise. */
function leerDeclaracion(cruda: unknown) {
  const d = Declaracion.safeParse(cruda);
  if (!d.success || !d.data.accepted) {
    throw new ErrorHttp(422, "trust_required", {
      errors: [{ field: "trust_declaration", code: "required" }],
    });
  }
  const texto = comprobarDeclaracion(d.data.version, d.data.language, d.data.sha256);
  if (!texto.ok) {
    throw new ErrorHttp(422, "trust_required", {
      errors: [{ field: "trust_declaration", code: texto.code }],
    });
  }
  return texto;
}

/** `crudo` is the JSON body already read (a request body can only be read once). */
export async function servidorAnadirExterno(
  req: Request,
  srv: Servidor,
  crudo: Record<string, unknown>,
): Promise<Response> {
  const s = await exigirFirmante(req, srv);

  const { trust_declaration: crudaDeclaracion, ...resto } = crudo;
  const analizado = AltaExterna.safeParse(resto);
  if (!analizado.success) throw validacion(camposInvalidos(analizado.error));
  const c = analizado.data;

  const texto = leerDeclaracion(crudaDeclaracion);

  // Address: https, public, without credentials or IP; the host cannot be blocked.
  let destino;
  try {
    destino = validarUrlExterna(c.url);
  } catch (e) {
    if (e instanceof ErrorDestino) {
      throw new ErrorHttp(422, "ssrf_blocked", { errors: [{ field: "url", code: e.code }] });
    }
    throw e;
  }
  if (await hostEstaBloqueado(srv.bd, destino.host)) {
    throw new ErrorHttp(422, "host_blocked", {
      errors: [{ field: "url", code: "host_bloqueado" }],
    });
  }

  const slug = c.slug && c.slug !== "" ? c.slug : slugDe(c.name);
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug))
    throw validacion([{ field: "slug", code: "invalid" }]);

  const propios = await srv.bd
    .select({
      slug: servidoresMcp.slug,
      origen: servidoresMcp.origen,
      urlCanonica: servidoresMcp.urlCanonica,
    })
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, s.idUsuario));
  if (propios.length >= MAX_SERVIDORES_TOTAL) throw new ErrorHttp(409, "limit_reached");
  if (propios.filter((p) => p.origen === "external").length >= MAX_EXTERNOS_POR_PERSONA) {
    throw new ErrorHttp(409, "limit_reached", {
      errors: [{ field: "url", code: "external_limit" }],
    });
  }
  if (propios.some((p) => p.slug === slug || p.urlCanonica === destino.canonica)) {
    throw new ErrorHttp(409, "already_exists");
  }

  // The probe: a real connection with limits. The secure client is pinned to THIS host (the token does not travel to another).
  const fetchExterno = fetchDeExterno(srv, destino.host);
  let sonda;
  try {
    sonda = await sondearExterno(destino.canonica, c.token, fetchExterno);
  } catch (e) {
    if (e instanceof ErrorSonda) {
      if (e.destino) {
        throw new ErrorHttp(
          422,
          e.destino.code === "host_bloqueado" ? "host_blocked" : "ssrf_blocked",
          {
            errors: [{ field: "url", code: e.destino.code }],
          },
        );
      }
      const campo = e.motivo === "token_rejected" ? "token" : "url";
      throw new ErrorHttp(422, "server_check_failed", {
        errors: [{ field: campo, code: e.motivo }],
      });
    }
    throw e;
  }

  const id = crypto.randomUUID();
  const ahora = new Date();
  await srv.bd.transaction(async (tx) => {
    await tx.insert(servidoresMcp).values({
      id,
      propietario: s.idUsuario,
      nombre: c.name,
      slug,
      origen: "external",
      tipo: "generic",
      transporte: "streamable-http",
      urlAdmin: null,
      tokenAdminCifrado: null,
      urlMcp: destino.canonica,
      // The token is bound to this row AND to this use (it cannot be copied to another server).
      tokenMcpCifrado: srv.boveda.cifrar(c.token, contextoTokenMcp(id)),
      // What was accepted on signing: only those tools; a new one stays blocked until the person enables it.
      herramientasPermitidas: sonda.herramientas.map((h) => h.name),
      categoria: c.category,
      host: destino.host,
      urlCanonica: destino.canonica,
      huellaHerramientas: sonda.huella,
      herramientasAceptadas: aceptadasDe(sonda.herramientas),
      herramientasN: sonda.herramientas.length,
      versionServidor: sonda.versionServidor,
      ultimoEstado: "online",
      ultimaComprobacion: ahora,
    });
    await registrarDeclaracion(tx as unknown as Bd, srv.claveSello, {
      usuario: s.idUsuario,
      servidorId: id,
      servidorNombre: c.name,
      urlCanonica: destino.canonica,
      host: destino.host,
      textoVersion: texto.declaracion.textoVersion,
      textoSha256: texto.declaracion.textoSha256,
      terminosVersion: texto.declaracion.terminosVersion,
      confirmadoCon: "password",
      sesionId: huellaSesion(s.token),
      ip: ipDe(req),
      userAgent: req.headers.get("user-agent"),
      huellaHerramientas: sonda.huella,
      motivo: "alta",
    });
  });
  // The confirmed password is spent on this action: the next registration asks to confirm it again.
  olvidarReautenticacion(s.token);
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "servidor.registrar_externo",
    servidor: id,
    detalles: {
      slug,
      host: destino.host,
      herramientas: sonda.herramientas.length,
      texto: texto.declaracion.textoVersion,
      via: "panel",
    },
    ip: ipDe(req),
  });
  const [fila] = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.id, id), eq(servidoresMcp.propietario, s.idUsuario)));
  return json(
    servidorAApi(fila!),
    201,
    new Headers({ etag: `"${fila!.version}"`, location: `/api/v1/servers/${id}` }),
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Re-confirmation */
/* ------------------------------------------------------------------------------------------ */

/** The person's external server, connected; `404` if it is not theirs or not external. */
async function externoDeLaPersona(srv: Servidor, idUsuario: string, sid: string) {
  const fila = await servidorDeLaPersona(srv, idUsuario, sid);
  if (fila.origen !== "external" || !fila.urlMcp || !fila.tokenMcpCifrado || !fila.host) {
    throw noEncontrado();
  }
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  await exigirUsable(srv, fila);
  return { ...fila, urlMcp: fila.urlMcp, tokenMcpCifrado: fila.tokenMcpCifrado, host: fila.host };
}

/** Connects to the external server NOW and returns what it advertises. Same errors as registration. */
async function sondaActual(srv: Servidor, f: Awaited<ReturnType<typeof externoDeLaPersona>>) {
  const token = srv.boveda.descifrar(f.tokenMcpCifrado, contextoTokenMcp(f.id));
  try {
    return await sondearExterno(f.urlMcp, token, fetchDeExterno(srv, f.host));
  } catch (e) {
    if (e instanceof ErrorSonda) {
      if (e.destino) {
        throw new ErrorHttp(
          422,
          e.destino.code === "host_bloqueado" ? "host_blocked" : "ssrf_blocked",
          {
            errors: [{ field: "url", code: e.destino.code }],
          },
        );
      }
      throw new ErrorHttp(422, "server_check_failed", {
        errors: [{ field: e.motivo === "token_rejected" ? "token" : "url", code: e.motivo }],
      });
    }
    throw e;
  }
}

/**
 * `GET /servers/:sid/reconfirmation`: what changed on the server since it was signed (names of added,
 * removed and modified tools), asking it NOW. Read-only: it changes nothing. It serves to read it BEFORE re-confirming.
 */
export async function servidorRevisarCambios(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  limitarLlamadasAlServidor(srv, s.idUsuario);
  const f = await externoDeLaPersona(srv, s.idUsuario, p.sid ?? "");
  const sonda = await sondaActual(srv, f);
  const dif = comparar(f.herramientasAceptadas, sonda.herramientas);
  const cambio = f.huellaHerramientas !== sonda.huella;
  // If what it advertises is no longer what was signed, it is flagged (even if the review is the first thing looked at).
  if (cambio) await marcarSiCambio(srv.bd, f, sonda.herramientas);
  return json({
    requires_reconfirmation: f.requiereReconfirmacion || cambio,
    changed: cambio,
    host: f.host,
    url: f.urlCanonica,
    tools_count: sonda.herramientas.length,
    added: dif.anadidas,
    removed: dif.quitadas,
    modified: dif.modificadas,
  });
}

/**
 * `POST /servers/:sid/reconfirm` `{ trust_declaration }`: the person has read what changed and signs again. Same
 * requirements as registration (2FA, recently confirmed password —spent—, current text with its fingerprint). It connects
 * to the server again and stores NOW's list as the signed one. Permissions are kept for the tools that
 * remain; a NEW tool stays blocked until the person enables it.
 */
export async function servidorReconfirmar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const s = await exigirFirmante(req, srv);
  const cuerpo = await leerJson(req, z.object({ trust_declaration: z.unknown() }).strict());
  const texto = leerDeclaracion(cuerpo.trust_declaration);
  const f = await externoDeLaPersona(srv, s.idUsuario, p.sid ?? "");
  if (!f.requiereReconfirmacion) throw new ErrorHttp(409, "invalid_state");
  const sonda = await sondaActual(srv, f);

  const ahora = new Date();
  const previas = f.herramientasPermitidas;
  const nombres = new Set(sonda.herramientas.map((h) => h.name));
  await srv.bd.transaction(async (tx) => {
    await tx
      .update(servidoresMcp)
      .set({
        requiereReconfirmacion: false,
        huellaHerramientas: sonda.huella,
        herramientasAceptadas: aceptadasDe(sonda.herramientas),
        herramientasN: sonda.herramientas.length,
        versionServidor: sonda.versionServidor,
        ultimoEstado: "online",
        ultimaComprobacion: ahora,
        // What the person had enabled and still exists is kept; what is new, blocked.
        herramientasPermitidas: previas === null ? null : previas.filter((n) => nombres.has(n)),
        version: f.version + 1,
      })
      .where(eq(servidoresMcp.id, f.id));
    await registrarDeclaracion(tx as unknown as Bd, srv.claveSello, {
      usuario: s.idUsuario,
      servidorId: f.id,
      servidorNombre: f.nombre,
      urlCanonica: f.urlCanonica ?? f.urlMcp,
      host: f.host,
      textoVersion: texto.declaracion.textoVersion,
      textoSha256: texto.declaracion.textoSha256,
      terminosVersion: texto.declaracion.terminosVersion,
      confirmadoCon: "password",
      sesionId: huellaSesion(s.token),
      ip: ipDe(req),
      userAgent: req.headers.get("user-agent"),
      huellaHerramientas: sonda.huella,
      motivo: "reconfirmacion",
    });
  });
  olvidarReautenticacion(s.token);
  // The gateway's connection was with the previous list: a clean one is opened.
  await poolDe(srv).cerrarServidor(f.id);
  const dif = comparar(f.herramientasAceptadas, sonda.herramientas);
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "servidor.reconfirmar",
    servidor: f.id,
    detalles: {
      host: f.host,
      anadidas: dif.anadidas.length,
      quitadas: dif.quitadas.length,
      modificadas: dif.modificadas.length,
      texto: texto.declaracion.textoVersion,
    },
    ip: ipDe(req),
  });
  const [fila] = await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, f.id));
  return json(servidorAApi(fila!), 200, new Headers({ etag: `"${fila!.version}"` }));
}
