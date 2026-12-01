/**
 * Manejadores de la gestión de servidores MCP (BE-5, doc 15):
 *   - `GET /servers`            lista de los servidores de la persona (sin llamar al MCP en cada petición).
 *   - `GET /servers/:sid`       detalle (con `ETag` = versión).
 *   - `PATCH /servers/:sid`     nombre y categoría (`If-Match`).
 * Todo es de la persona dueña: el servidor de otra persona da `404`, igual que si no existiera.
 *
 * El ESTADO («en línea» / «sin conexión») NO se pregunta al MCP en cada petición: se guarda en la base de datos
 * junto con la hora de la última comprobación y solo se vuelve a comprobar cuando tiene más de 5 minutos
 * (paso 5.1; el 5.2 añade la comprobación periódica y bajo demanda). Un servidor DESCONECTADO por la persona
 * (ADR-031) no se comprueba nunca.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { servidoresMcp } from "../bd/esquema";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { autorizar, clienteDe } from "./manejadoresCola";
import { exigirSesion, ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/** Categorías de servidor (ADR-029): lista cerrada, la misma que usa la interfaz. */
export const CATEGORIAS = CATEGORIAS_SERVIDOR;

/** Pasado este tiempo, el estado guardado se considera viejo y se vuelve a comprobar. */
export const VALIDEZ_ESTADO_MS = 5 * 60_000;
/** Plazo de la comprobación (si el MCP no responde antes, se anota «sin conexión»). */
const PLAZO_COMPROBACION_MS = 3_000;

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

/**
 * Devuelve la fila con el estado al día: si la comprobación guardada es reciente (o el servidor está desconectado,
 * o no tiene API de administración que preguntar) se usa tal cual; si no, se pregunta ahora al servidor
 * (su manifiesto) y se guarda el resultado.
 */
export async function conEstadoAlDia(
  srv: Servidor,
  fila: FilaServidor,
  ahora = Date.now(),
): Promise<FilaServidor> {
  const reciente =
    fila.ultimaComprobacion !== null &&
    ahora - fila.ultimaComprobacion.getTime() < VALIDEZ_ESTADO_MS;
  if (!fila.conectado || fila.tipo !== "approval-queue" || reciente) return fila;
  let cambios: Partial<FilaServidor>;
  try {
    const m = await clienteDe(srv, fila).manifiesto(PLAZO_COMPROBACION_MS);
    cambios = {
      ultimoEstado: "online",
      ultimaComprobacion: new Date(ahora),
      versionServidor: m.version.slice(0, 40),
      versionContrato: m.contract_version.slice(0, 20),
    };
  } catch {
    cambios = { ultimoEstado: "offline", ultimaComprobacion: new Date(ahora) };
  }
  await srv.bd.update(servidoresMcp).set(cambios).where(eq(servidoresMcp.id, fila.id));
  return { ...fila, ...cambios };
}

/** Lo que ve el navegador de un servidor (nunca direcciones internas ni tokens). */
export function servidorAApi(f: FilaServidor) {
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
    tools_count: f.herramientasN,
    last_checked_at: (f.ultimaComprobacion ?? f.creadoEn).toISOString(),
    server_version: f.versionServidor,
    contract_version: f.versionContrato,
    version: f.version,
  };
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
  return json({ items: alDia.map(servidorAApi), next_cursor: null });
}

/** `GET /servers/:sid`: el detalle de un servidor, con su versión en `ETag`. */
export async function servidorObtener(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = { idUsuario: (await exigirSesion(req, srv)).idUsuario };
  const fila = await conEstadoAlDia(srv, await servidorDeLaPersona(srv, a.idUsuario, p.sid ?? ""));
  return json(servidorAApi(fila), 200, new Headers({ etag: `"${fila.version}"` }));
}

const Edicion = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    category: z.enum(CATEGORIAS).optional(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.category !== undefined, { message: "sin cambios" });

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
  const nuevos: Partial<FilaServidor> = {
    ...(cambios.name !== undefined ? { nombre: cambios.name } : {}),
    ...(cambios.category !== undefined ? { categoria: cambios.category } : {}),
    version: fila.version + 1,
  };
  // Atómico: solo cambia si la versión sigue siendo la que vio la persona.
  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set(nuevos)
    .where(and(eq(servidoresMcp.id, fila.id), eq(servidoresMcp.version, version)))
    .returning();
  if (!nueva) throw new ErrorHttp(412, "version_conflict", { currentVersion: fila.version + 1 });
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
