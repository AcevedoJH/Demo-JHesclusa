/**
 * A person's MULTIPURPOSE servers. One panel server = one PROFILE in the multipurpose MCP: it has its own
 * name, its module configuration and its agent token. A person can have several (two Instagram
 * accounts, two businesses…), so the NAME is mandatory and unique per person (case-insensitive).
 *
 * Registration: valid name → not repeated → new profile in the MCP (with the service credential) → row in the panel with
 * the agent token ENCRYPTED for the gateway. If saving the row fails after creating the profile, the profile is
 * deleted (no orphan profiles with credentials are left in the MCP).
 * Removal: first the profile is removed in the MCP and only then is the row deleted: if the MCP does not answer, NOTHING is
 * deleted (deleting only in the panel would leave the person's credentials and data alive in the MCP).
 */
import { registrarError } from "../registro";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { CategoriaServidor } from "@/lib/categoriasServidor";
import { slugDe } from "@/lib/urlServidor";
import { servidoresMcp } from "../bd/esquema";
import type { Servidor } from "../http/contexto";
import { ErrorHttp, noEncontrado, validacion } from "../http/errores";
import { contextoTokenMcp } from "../http/manejadoresCola";
import {
  clienteDelServicio,
  obtenerServicioMcp,
  obtenerServicioMcpPorId,
  SLUG_MULTIUSO,
} from "./servicioMcp";

type Deps = Pick<Servidor, "bd" | "boveda" | "fetchMcp">;
type FilaServidor = typeof servidoresMcp.$inferSelect;

/** Value of `servidores_mcp.tipo` for a multipurpose server. */
export const TIPO_MULTIUSO = "multipurpose";
export const NOMBRE_MAX = 40;

/** Category of the menu section in which each type of multipurpose server appears. */
export const CATEGORIA_POR_MODULO: Record<string, CategoriaServidor> = {
  instagram: "social",
  email: "correo",
  notify: "mensajeria",
  webhook: "otros",
  api: "otros",
  notes: "notas",
};

// Control and direction-change characters of the text (U+202A–202E, U+2066–2069): a name like "Shop ‮lanif"
// would be painted backwards and would confuse in the dropdown.
const PROHIBIDOS = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;

/** The clean name (without extra spaces) or `422` with the `name` field. */
export function validarNombreServidor(nombre: string): string {
  const limpio = nombre.trim();
  const largo = [...limpio].length;
  if (largo < 1 || largo > NOMBRE_MAX || PROHIBIDOS.test(limpio)) {
    throw validacion([{ field: "name", code: "invalid" }]);
  }
  return limpio;
}

/** PostgreSQL error 23505 (repeated unique key), however it comes wrapped. */
function esClaveRepetida(e: unknown): boolean {
  const c = e as { code?: unknown; cause?: { code?: unknown } };
  return c?.code === "23505" || c?.cause?.code === "23505";
}

const nombreRepetido = () =>
  new ErrorHttp(409, "already_exists", { errors: [{ field: "name", code: "taken" }] });

export interface DatosServidorMultiuso {
  propietario: string;
  nombre: string;
  categoria: CategoriaServidor;
}

export async function crearServidorMultiuso(
  deps: Deps,
  d: DatosServidorMultiuso,
  /** Maximum number of servers per person (the same cap as the other registrations). */
  maximo: number,
): Promise<{ id: string; slug: string; perfilMcp: string }> {
  const nombre = validarNombreServidor(d.nombre);
  const propios = await deps.bd
    .select({ nombre: servidoresMcp.nombre, slug: servidoresMcp.slug })
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, d.propietario));
  if (propios.length >= maximo) throw new ErrorHttp(409, "limit_reached");
  if (propios.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) throw nombreRepetido();

  const servicio = await obtenerServicioMcp(deps.bd, SLUG_MULTIUSO);
  // The service is not yet registered in this panel: it is nobody's fault and cannot be retried right now.
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  const cliente = clienteDelServicio(deps.boveda, servicio, deps.fetchMcp);

  // "Shop 1" and "Shop-1" give the same slug: it is numbered so each server gets its own.
  const ocupados = new Set(propios.map((p) => p.slug));
  const base = slugDe(nombre);
  let slug = base;
  for (let n = 2; ocupados.has(slug); n += 1) slug = `${base.slice(0, 36)}-${n}`;

  const { profileId, tokenAgente } = await cliente.crearPerfil();
  const id = randomUUID();
  try {
    await deps.bd.insert(servidoresMcp).values({
      id,
      propietario: d.propietario,
      nombre,
      slug,
      origen: "platform",
      tipo: TIPO_MULTIUSO,
      categoria: d.categoria,
      urlMcp: servicio.urlMcp,
      tokenMcpCifrado: deps.boveda.cifrar(tokenAgente, contextoTokenMcp(id)),
      servicioId: servicio.id,
      perfilMcp: profileId,
    });
  } catch (e) {
    // It could not be saved: the profile just created is deleted so nothing is left alive in the MCP.
    try {
      await cliente.borrarPerfil(profileId);
    } catch {
      registrarError({ mensaje: "perfil_mcp_huerfano", servicio: servicio.slug });
    }
    if (esClaveRepetida(e)) throw nombreRepetido();
    throw e;
  }
  return { id, slug, perfilMcp: profileId };
}

/**
 * Removes a multipurpose server's profile in the MCP (deletes its configuration, credentials and queues there). Does
 * nothing with other types of server. If the profile no longer exists (404), it is taken as done. If the MCP does not answer, it fails
 * (502) and the caller must NOT delete the row.
 */
export async function darDeBajaPerfilMultiuso(deps: Deps, fila: FilaServidor): Promise<void> {
  if (fila.tipo !== TIPO_MULTIUSO) return;
  if (!fila.servicioId || !fila.perfilMcp) return;
  const servicio = await obtenerServicioMcpPorId(deps.bd, fila.servicioId);
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  try {
    await clienteDelServicio(deps.boveda, servicio, deps.fetchMcp).borrarPerfil(fila.perfilMcp);
  } catch (e) {
    if (e instanceof ErrorHttp && e.status === 404) return;
    throw e;
  }
}

/** All of a person's multipurpose servers (for the dropdown and the notices). */
export async function servidoresMultiusoDe(deps: Pick<Deps, "bd">, propietario: string) {
  return deps.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.propietario, propietario), eq(servidoresMcp.tipo, TIPO_MULTIUSO)));
}

/** The service's client and the profile of a multipurpose server (503 if the service is not registered). */
export async function clienteDeMultiuso(deps: Deps, fila: FilaServidor) {
  if (fila.tipo !== TIPO_MULTIUSO || !fila.servicioId || !fila.perfilMcp) throw noEncontrado();
  const servicio = await obtenerServicioMcpPorId(deps.bd, fila.servicioId);
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  return {
    cliente: clienteDelServicio(deps.boveda, servicio, deps.fetchMcp),
    perfil: fila.perfilMcp,
  };
}
