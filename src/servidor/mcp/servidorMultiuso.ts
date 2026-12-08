/**
 * Servidores MULTIUSO de una persona (F6 · 6.2c). Un servidor del panel = un PERFIL en el MCP multiuso: tiene su
 * nombre, su configuración de módulos y su token de agente. Una persona puede tener varios (dos cuentas de
 * Instagram, dos negocios…), por eso el NOMBRE es obligatorio y único por persona (sin distinguir mayúsculas).
 *
 * Alta: nombre válido → no repetido → perfil nuevo en el MCP (con la credencial de servicio) → fila en el panel con
 * el token del agente CIFRADO para el gateway. Si guardar la fila falla después de crear el perfil, el perfil se
 * borra (no quedan perfiles huérfanos con credenciales en el MCP).
 * Baja: primero se da de baja el perfil en el MCP y solo después se borra la fila: si el MCP no contesta, NO se
 * borra nada (borrar solo en el panel dejaría credenciales y datos de la persona vivos en el MCP).
 */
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

/** Valor de `servidores_mcp.tipo` de un servidor multiuso. */
export const TIPO_MULTIUSO = "multipurpose";
export const NOMBRE_MAX = 40;

/** Categoría de la sección del menú en que aparece cada tipo de servidor multiuso (ADR-029). */
export const CATEGORIA_POR_MODULO: Record<string, CategoriaServidor> = {
  instagram: "social",
  email: "correo",
  notify: "mensajeria",
  webhook: "otros",
  api: "otros",
  notes: "notas",
};

// Caracteres de control y de cambio de dirección del texto (U+202A–202E, U+2066–2069): un nombre como «Tienda ‮lanif»
// se pintaría al revés y confundiría en el desplegable.
const PROHIBIDOS = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;

/** El nombre limpio (sin espacios sobrantes) o `422` con el campo `name`. */
export function validarNombreServidor(nombre: string): string {
  const limpio = nombre.trim();
  const largo = [...limpio].length;
  if (largo < 1 || largo > NOMBRE_MAX || PROHIBIDOS.test(limpio)) {
    throw validacion([{ field: "name", code: "invalid" }]);
  }
  return limpio;
}

/** El error 23505 de PostgreSQL (clave única repetida), venga como venga envuelto. */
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
  /** Máximo de servidores de la persona (el mismo tope que el resto de altas). */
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
  // El servicio aún no está dado de alta en este panel: no es culpa de la persona ni se puede reintentar ya.
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  const cliente = clienteDelServicio(deps.boveda, servicio, deps.fetchMcp);

  // «Tienda 1» y «Tienda-1» dan el mismo slug: se numera para que cada servidor tenga el suyo.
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
    // No se pudo guardar: el perfil recién creado se borra para no dejar nada vivo en el MCP.
    try {
      await cliente.borrarPerfil(profileId);
    } catch {
      console.error(
        JSON.stringify({ nivel: "error", mensaje: "perfil_mcp_huerfano", servicio: servicio.slug }),
      );
    }
    if (esClaveRepetida(e)) throw nombreRepetido();
    throw e;
  }
  return { id, slug, perfilMcp: profileId };
}

/**
 * Da de baja el perfil de un servidor multiuso en el MCP (borra su configuración, credenciales y colas allí). No hace
 * nada con otros tipos de servidor. Si el perfil ya no existe (404), se da por hecho. Si el MCP no contesta, falla
 * (502) y quien llama NO debe borrar la fila.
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

/** Todos los servidores multiuso de una persona (para el desplegable y los avisos). */
export async function servidoresMultiusoDe(deps: Pick<Deps, "bd">, propietario: string) {
  return deps.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.propietario, propietario), eq(servidoresMcp.tipo, TIPO_MULTIUSO)));
}

/** El cliente del servicio y el perfil de un servidor multiuso (503 si el servicio no está dado de alta). */
export async function clienteDeMultiuso(deps: Deps, fila: FilaServidor) {
  if (fila.tipo !== TIPO_MULTIUSO || !fila.servicioId || !fila.perfilMcp) throw noEncontrado();
  const servicio = await obtenerServicioMcpPorId(deps.bd, fila.servicioId);
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  return {
    cliente: clienteDelServicio(deps.boveda, servicio, deps.fetchMcp),
    perfil: fila.perfilMcp,
  };
}
