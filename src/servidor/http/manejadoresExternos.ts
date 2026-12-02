/**
 * Alta de un servidor MCP EXTERNO (BE-6, paso 6.4): `POST /servers` con `origin: "external"`.
 *
 * Es lo más delicado del panel: se conecta a un servidor de un TERCERO. Por eso, por orden y sin tocar la red
 * hasta que todo lo barato esté bien: sesión con 2FA (a cualquier rol) → límite → contraseña confirmada hace
 * poco → cuerpo válido → declaración de confianza firmada (texto vigente + huella exacta) → URL permitida y host
 * no bloqueado → límites por persona → SOLO ENTONCES la sonda (`tools/list` por el cliente seguro). El servidor y
 * su declaración sellada se guardan en UNA transacción: o quedan los dos o ninguno.
 */
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { olvidarReautenticacion, reautenticadaReciente } from "../auth/reautenticacion";
import { servidoresMcp, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { registrarDeclaracion } from "../confianza/sello";
import { comprobarDeclaracion } from "../confianza/texto";
import { sondearExterno, ErrorSonda } from "../mcp/sondaExterna";
import { ErrorDestino, validarUrlExterna } from "../seguridad/destinoExterno";
import { crearFetchSeguro } from "../seguridad/fetchSeguro";
import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";
import { slugDe } from "@/lib/urlServidor";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { contextoTokenMcp } from "./manejadoresCola";
import { exigirSesion, ipDe, json, type Servidor } from "./contexto";
import { ErrorHttp, validacion } from "./errores";
import { limitarLlamadasAlServidor } from "./limiteUpstream";
import { servidorAApi } from "./manejadoresServidores";

/** Máximo de servidores externos por persona (cada uno es una superficie de riesgo; doc 12). */
export const MAX_EXTERNOS_POR_PERSONA = 5;
const MAX_SERVIDORES_TOTAL = 20;

const AltaExterna = z
  .object({
    origin: z.literal("external"),
    name: z.string().trim().min(1).max(60),
    slug: z.string().trim().optional(),
    /** Dirección PÚBLICA del endpoint MCP (https). */
    url: z.string().trim().min(1).max(2048),
    /** Credencial que acepta ese servidor (se envía como `Authorization: Bearer`). */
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

/** El identificador de sesión NO se guarda tal cual (es una credencial): solo una huella corta. */
const huellaSesion = (token: string) =>
  createHash("sha256").update(token).digest("hex").slice(0, 16);

function camposInvalidos(e: z.ZodError) {
  return e.issues.map((i) => ({
    field: i.code === "unrecognized_keys" ? String(i.keys[0]) : String(i.path[0] ?? "body"),
    code: "invalid",
  }));
}

/** `crudo` es el cuerpo JSON ya leído (el cuerpo de una petición solo se puede leer una vez). */
export async function servidorAnadirExterno(
  req: Request,
  srv: Servidor,
  crudo: Record<string, unknown>,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // Un externo recibe lo que tu agente le envíe: el 2FA se exige a TODOS los roles (doc 20 §3.5).
  if (!persona.twoFactorEnabled) throw new ErrorHttp(403, "two_factor_missing");
  limitarLlamadasAlServidor(srv, s.idUsuario);
  if (!reautenticadaReciente(s.token)) throw new ErrorHttp(403, "reauth_required");

  const { trust_declaration: crudaDeclaracion, ...resto } = crudo;
  const analizado = AltaExterna.safeParse(resto);
  if (!analizado.success) throw validacion(camposInvalidos(analizado.error));
  const c = analizado.data;

  // Declaración de confianza: casilla marcada y texto exacto (versión vigente + huella).
  const d = Declaracion.safeParse(crudaDeclaracion);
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

  // Dirección: https, pública, sin credenciales ni IP; el host no puede estar bloqueado.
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

  // La sonda: una conexión real con límites. El cliente seguro está anclado a ESTE host (el token no viaja a otro).
  const fetchExterno =
    srv.fetchExterno ??
    crearFetchSeguro({
      hostFijo: destino.host,
      hostBloqueado: (h) => hostEstaBloqueado(srv.bd, h),
    });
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
      // El token queda atado a esta fila Y a este uso (no se puede copiar a otro servidor).
      tokenMcpCifrado: srv.boveda.cifrar(c.token, contextoTokenMcp(id)),
      // Lo aceptado al firmar: solo esas herramientas; una nueva queda bloqueada hasta que la persona la active.
      herramientasPermitidas: sonda.herramientas.map((h) => h.name),
      categoria: c.category,
      host: destino.host,
      urlCanonica: destino.canonica,
      huellaHerramientas: sonda.huella,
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
  // La contraseña confirmada se gasta en esta acción: la siguiente alta pide confirmarla otra vez.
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
