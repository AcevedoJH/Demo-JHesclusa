/**
 * Manejadores de la gestión de servidores MCP (BE-5, doc 15):
 *   - `GET /servers`            lista de los servidores de la persona (sin llamar al MCP en cada petición).
 *   - `GET /servers/:sid`       detalle (con `ETag` = versión).
 *   - `PATCH /servers/:sid`     nombre y categoría (`If-Match`).
 * Todo es de la persona dueña: el servidor de otra persona da `404`, igual que si no existiera.
 *
 * El ESTADO («en línea» / «sin conexión») NO se pregunta al MCP en cada petición: se guarda en la base de datos
 * junto con la hora de la última comprobación y solo se vuelve a comprobar cuando tiene más de 5 minutos
 * (paso 5.1) y se refresca solo cada 5 minutos en segundo plano y a petición con `POST /servers/:sid/health-check` (paso 5.2, `mcp/salud.ts`). Un servidor DESCONECTADO por la persona
 * (ADR-031) no se comprueba nunca.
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

/** Categorías de servidor (ADR-029): lista cerrada, la misma que usa la interfaz. */
export const CATEGORIAS = CATEGORIAS_SERVIDOR;

/** El servidor de la persona (cualquier tipo), o `404`. */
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

/** Lo que ve el navegador de un servidor (nunca direcciones internas ni tokens). */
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
    // Desde cuándo está sin conexión de forma continua (`null` si está en línea): el panel avisa de que, si vuelve antes de 1 hora, no hay de qué preocuparse.
    down_since: f.ultimoEstado === "online" ? null : (f.caidoDesde?.toISOString() ?? null),
    tools_count: f.herramientasN,
    last_checked_at: (f.ultimaComprobacion ?? f.creadoEn).toISOString(),
    server_version: f.versionServidor,
    contract_version: f.versionContrato,
    version: f.version,
    // Solo externos: cambió lo que se firmó y hay que reconfirmar para volver a usarlo.
    ...(f.origen === "external"
      ? {
          requires_reconfirmation: f.requiereReconfirmacion,
          // El titular lo desactivó para todos, o su dominio está bloqueado (BE-6, 6.8): no se puede usar.
          disabled_by_owner: f.desactivadoPorTitular,
          host_blocked: hostBloqueado,
        }
      : {}),
    // Solo en servidores con cola: cuándo se emitió el token de Instagram y los días que le quedan (`null` = no se sabe).
    // Con cola y multiuso: vigencia («válido por») y antelación del aviso (`null` = sin aviso).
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
 * Un servidor externo desactivado por el titular, o en un dominio bloqueado, no se consulta (ni se comprueba, ni se
 * explora, ni se reconecta, ni se reconfirma): `403` con el motivo. Quitarlo o desconectarlo sí se puede (BE-6, 6.8).
 */
export async function exigirUsable(srv: Servidor, f: FilaServidor): Promise<void> {
  if (f.origen !== "external") return;
  if (f.desactivadoPorTitular) throw new ErrorHttp(403, "server_disabled");
  if (f.host && (await hostEstaBloqueado(srv.bd, f.host))) throw new ErrorHttp(403, "host_blocked");
}

/** `GET /servers`: los servidores de la persona. */
export async function servidoresListar(req: Request, srv: Servidor): Promise<Response> {
  // Solo lectura: basta la sesión (como hasta ahora). Cambiar algo exige además el 2FA.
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

/** `GET /servers/:sid`: el detalle de un servidor, con su versión en `ETag`. */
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
 * Valida y traduce la caducidad del token de Instagram (fecha de emisión, «válido por» y antelación del aviso) a
 * columnas. Lanza `422` con el campo. Pedir aviso sin fecha conocida no tiene sentido (no habría con qué contar).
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
    /** Fecha (AAAA-MM-DD) en que se emitió el token de Instagram; `null` la borra. Solo servidores con cola. */
    token_issued_on: z.string().nullable().optional(),
    /** Días que vale el token desde que se emitió (1–3650). */
    token_valid_days: z.number().optional(),
    /** Días de antelación del aviso de caducidad (3, 7, 14 o 30); `null` = sin aviso. */
    token_warning_days: z.number().nullable().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "sin cambios" });

/** `If-Match` con la versión (`3`, `"3"` o `W/"3"`); sin él, `422`. */
function versionDe(req: Request): number {
  const crudo = (req.headers.get("if-match") ?? "")
    .trim()
    .replace(/^W\//, "")
    .replace(/^"|"$/g, "");
  if (!/^\d+$/.test(crudo) || Number(crudo) < 1)
    throw validacion([{ field: "if-match", code: "required" }]);
  return Number(crudo);
}

/** `PATCH /servers/:sid` `{ name?, category? }` + `If-Match`: cambia el nombre o la categoría. */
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
  // Atómico: solo cambia si la versión sigue siendo la que vio la persona.
  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set(nuevos)
    .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.version, version)))
    .returning();
  if (!nueva) throw new ErrorHttp(412, "version_conflict", { currentVersion: fila.version + 1 });
  // Al pedir el aviso, la preferencia de la cuenta se activa sola (nunca se apaga sola).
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
 * `POST /servers/:sid/health-check`: comprueba AHORA si el servidor responde y devuelve su estado actualizado.
 * Para no machacar al servidor, si ya se comprobó hace menos de 5 segundos se devuelve lo guardado. Un servidor
 * DESCONECTADO por la persona no se comprueba: `409 server_disconnected` (primero hay que conectarlo).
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
  // Si responde y tiene dirección MCP, aprovecha para refrescar cuántas herramientas anuncia (si falla, no pasa
  // nada: el estado ya consta y el recuento se refresca al abrir el explorador).
  // (Un externo ya cuenta sus herramientas al comprobarlo: no se le pide la lista dos veces.)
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
      /* se deja el recuento anterior */
    }
  }
  return json(servidorAApi(actual), 200, new Headers({ etag: `"${actual.version}"` }));
}

/**
 * `GET /servers/:sid/tools`: las herramientas que anuncia el servidor (se piden al servidor de verdad). Cada una dice
 * si los agentes pueden usarla (`allowed`, según los permisos por herramienta del servidor). Guarda cuántas son
 * (`tools_count`). Un servidor desconectado no se consulta (`409 server_disconnected`); si no responde, `502`
 * genérico sin detalles; sin dirección del MCP (alta anterior al gateway), `503 server_not_configured`.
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
    if (e instanceof ErrorHttp) throw e; // p. ej. 503 server_not_configured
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

/** El servidor tal como queda tras un cambio, con la versión nueva en `ETag`. */
const respuestaServidor = (f: FilaServidor) =>
  json(servidorAApi(f), 200, new Headers({ etag: `"${f.version}"` }));

/**
 * `POST /servers/:sid/disconnect` (ADR-031): la persona DESCONECTA el servidor, de forma temporal y reversible.
 * No se borra nada (su cola y sus datos siguen en el servidor MCP; sus tokens de gateway siguen vivos): el gateway
 * rechaza lo que el agente le pida (`503 server_disconnected`), el panel deja de comprobarlo y de abrir su canal de
 * tiempo real, y su cola de la bandeja da `409 server_disconnected`. Repetirlo no cambia nada (idempotente).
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
  // Se cortan YA las conexiones abiertas con ese servidor (la del gateway y la de tiempo real).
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
 * `POST /servers/:sid/connect` (ADR-031): vuelve a conectar un servidor desconectado. ANTES de darlo por activo se
 * comprueba que responde (si no, `502` y sigue desconectado). Conectar no pide confirmación. Idempotente.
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
    // La comprobación ignora que esté desconectado (es justo lo que se quiere cambiar) y guarda su resultado.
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
/* Eliminar (ADR-031)                                                                         */
/* ------------------------------------------------------------------------------------------ */

/** Los tokens de gateway activos de la persona cuyo alcance incluye este servidor (sin los de alcance «todos»). */
async function tokensConEsteServidor(srv: Servidor, idUsuario: string, sid: string) {
  const activos = await srv.bd
    .select()
    .from(tokensGateway)
    .where(eq(tokensGateway.propietario, idUsuario));
  return activos.filter((t) => !t.revocadoEn && !t.todos && t.servidores.includes(sid));
}

/** Plazo para leer los contadores del servidor al calcular el impacto (si no responde, se dice «no se sabe»). */
const PLAZO_IMPACTO_MS = 3_000;

/**
 * `GET /servers/:sid/deletion-impact`: qué pasaría al ELIMINAR el servidor, para enseñarlo en la primera ventana de
 * confirmación: cuántas publicaciones había pendientes o en cola (`null` si el servidor no responde) y qué tokens de
 * gateway se revocarían (alcance solo a este servidor) o perderían este servidor de su alcance (alcance a varios).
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
      /* no responde: se deja «no se sabe» */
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
 * `DELETE /servers/:sid` `{ confirm_name }` (ADR-031): ELIMINA el servidor del panel, de forma irreversible. Hay que
 * escribir su nombre exacto (segunda confirmación). Se borran la conexión y las credenciales cifradas; se conservan la
 * auditoría y el historial de Actividad; los tokens de gateway con alcance SOLO a este servidor se REVOCAN y a los que
 * tenían varios se les quita este; los de alcance «todos» siguen. No se toca nada del servidor MCP (sus publicaciones
 * y datos siguen allí), SALVO en un servidor multiuso: ahí se da de baja antes su perfil en el MCP (6.2c).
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
  // Servidor MULTIUSO: primero se da de baja su perfil en el MCP (credenciales y colas incluidas). Si el MCP no contesta
  // (502), NO se borra nada aquí: quedarían credenciales y datos de la persona vivos allí sin dueño.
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
    // Las declaraciones de confianza NO se borran (son la constancia): solo se marcan como revocadas.
    await revocarDeclaraciones(tx as unknown as Bd, fila.id, ahora);
    await tx.delete(servidoresMcp).where(eq(servidoresMcp.id, fila.id));
  });
  // Se cortan las conexiones abiertas con ese servidor.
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
/* Alta de servidores de la plataforma                                                        */
/* ------------------------------------------------------------------------------------------ */

/** Máximo de servidores por persona (cuotas por persona, BE-18, lo afinará). */
export const MAX_SERVIDORES_POR_PERSONA = 20;

const AltaPlataforma = z
  .object({
    origin: z.literal("platform"),
    name: z.string().trim().min(1).max(60),
    slug: z.string().trim().optional(),
    /** Dirección INTERNA de la API de administración del servidor. */
    url: z.string().trim().min(1).max(300),
    /** `ADMIN_TOKEN` del servidor. */
    token: z.string().min(1).max(300),
    /** Dirección INTERNA del propio MCP (la de los agentes) y su `MCP_AUTH_TOKEN`: van juntos o no va ninguno. */
    mcp_url: z.string().trim().min(1).max(300).optional(),
    mcp_token: z.string().min(1).max(300).optional(),
    category: z.enum(CATEGORIAS).default("social"),
    /** Fecha (AAAA-MM-DD) en que se emitió el token de Instagram, si se conoce. */
    token_issued_on: z.string().trim().optional(),
    token_valid_days: z.number().optional(),
    token_warning_days: z.number().nullable().optional(),
  })
  .strict();

/** Campo del cuerpo al que se refiere un error de `validarDatosServidorCola`. */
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
 * `POST /servers`: alta de un servidor DE LA PLATAFORMA desde el panel (sustituye al comando `servidor`). Solo el
 * titular, con 2FA y con la contraseña confirmada hace menos de 5 minutos (`POST /auth/reauth`; si no,
 * `403 reauth_required`): las direcciones son INTERNAS y los tokens son secretos. Antes de guardar se comprueba que
 * el servidor responde con ese token y es de tipo cola de aprobación, y que su endpoint MCP acepta su token
 * (`422 server_check_failed` con el motivo). Un `slug` repetido no sobrescribe nada (`409 already_exists`). Los
 * tokens se guardan CIFRADOS y nunca vuelven a salir. Los servidores EXTERNOS (de terceros) llegan con BE-6
 * (declaración de confianza y anti-SSRF completo), en `manejadoresExternos.ts`.
 */
export async function servidorAnadir(req: Request, srv: Servidor): Promise<Response> {
  const a = await autorizar(req, srv);
  limitarLlamadasAlServidor(srv, a.idUsuario);
  const base = await leerJson(req, z.object({ origin: z.string().optional() }).loose());
  // Los servidores de terceros tienen su propio recorrido (declaración de confianza, anti-SSRF): BE-6.
  if (base.origin === "external") return servidorAnadirExterno(req, srv, base);
  if (base.origin !== "platform") throw new ErrorHttp(501, "not_implemented");
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");

  const analizado = AltaPlataforma.safeParse(base);
  if (!analizado.success) {
    throw validacion(
      analizado.error.issues.map((i) => ({
        // Un campo que no existe se nombra a sí mismo; el resto, por su ruta.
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

  // Se comprueba ANTES de guardar: un dato mal escrito falla con el motivo, sin dejar nada a medias.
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
 * `GET /servers/:sid/queue-summary`: los contadores de la cola de aprobación de ESTE servidor (pestaña «Bandeja»
 * de su página): pendientes de aprobación, en cola, publicadas, rechazadas, con error, en la papelera y cuándo es la
 * próxima publicación. Solo para servidores con cola (`404` si no la tienen); desconectado, `409 server_disconnected`;
 * si no responde, `502` genérico.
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
    // El multiuso no tiene estadísticas propias: se cuentan sus propuestas (sin papelera ni próxima fecha).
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
    /** Nuevo `ADMIN_TOKEN` del servidor. */
    admin_token: z.string().min(1).max(300).optional(),
    /** Nuevo `MCP_AUTH_TOKEN` (solo si el servidor tiene dirección MCP). */
    mcp_token: z.string().min(1).max(300).optional(),
  })
  .strict()
  .refine((v) => v.admin_token !== undefined || v.mcp_token !== undefined, {
    message: "sin cambios",
  });

/**
 * `PUT /servers/:sid/credentials` `{ admin_token?, mcp_token? }`: ROTA las credenciales de un servidor de la
 * plataforma. Solo el titular, con 2FA y la contraseña confirmada hace menos de 5 minutos. Los nuevos tokens se
 * comprueban contra el servidor ANTES de guardarlos (si no valen, no se toca nada y se dice cuál falla); se guardan
 * cifrados, se cierra la conexión compartida del gateway para que use el nuevo y la respuesta NUNCA incluye tokens.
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
  // Los tokens vigentes que no se cambian sirven para comprobar que los dos siguen siendo distintos.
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
