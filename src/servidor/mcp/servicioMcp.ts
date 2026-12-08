/**
 * El SERVICIO MCP multiuso en la base del panel (tabla `servicios_mcp`, doc 36 · 6.2b): su dirección interna y la
 * ÚNICA credencial de servicio, el secreto maestro cifrado con la bóveda. De él se derivan los tokens por servidor
 * (`tokenDerivado.ts`); el maestro nunca sale de aquí tal cual.
 *
 * Es seguro repetirlo: si el servicio (mismo `slug`) ya existe, se ACTUALIZA. Así se rota el secreto maestro: se cambia
 * UN valor, y la fecha de rotación se anota para que el panel avise a los 30 días.
 */
import { eq } from "drizzle-orm";
import { serviciosMcp } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import type { Boveda } from "../secretos/boveda";
import { ClienteMultiuso } from "./clienteMultiuso";
import { validarUrlInterna } from "./registro";
import { fechaEmisionValida } from "./tokenExterno";

export type FilaServicioMcp = typeof serviciosMcp.$inferSelect;

/** Contexto de cifrado: ata el secreto a ESTA fila (copiarlo a otra no sirve) y lo separa de los demás secretos. */
export const contextoSecretoMaestro = (idServicio: string) =>
  `servicio_mcp:${idServicio}:secreto_maestro`;

/** Slug del MCP multiuso (hoy el único servicio). */
export const SLUG_MULTIUSO = "multiuso";

export interface DatosServicioMcp {
  slug: string;
  /** Dirección INTERNA de la puerta de administración, p. ej. `http://multipurpose-mcp:3001`. */
  urlAdmin: string;
  /** Dirección INTERNA de la puerta MCP (la de los agentes), p. ej. `http://multipurpose-mcp:3000`. */
  urlMcp: string;
  /** El `ADMIN_TOKEN` del MCP (el secreto maestro; mín. 32 caracteres). */
  secretoMaestro: string;
  /** Fecha (AAAA-MM-DD) en que se estableció. Si se cambia el secreto y no se indica, se anota la de hoy. */
  rotadoEn?: string;
}

export function validarDatosServicioMcp(d: DatosServicioMcp): void {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(d.slug))
    throw new Error("slug no válido (minúsculas, números y guiones)");
  if (d.secretoMaestro.length < 32)
    throw new Error("El ADMIN_TOKEN del MCP debe tener al menos 32 caracteres");
  validarUrlInterna(d.urlAdmin, "urlAdmin");
  validarUrlInterna(d.urlMcp, "urlMcp");
  if (d.urlAdmin === d.urlMcp)
    throw new Error("urlAdmin y urlMcp deben ser distintas: son dos puertas distintas");
  if (d.rotadoEn !== undefined && !fechaEmisionValida(d.rotadoEn))
    throw new Error("rotadoEn debe ser AAAA-MM-DD");
}

export async function registrarServicioMcp(
  bd: Bd,
  boveda: Boveda,
  d: DatosServicioMcp,
  ahora: () => number = Date.now,
): Promise<{ id: string; creado: boolean }> {
  validarDatosServicioMcp(d);
  const rotadoEn = d.rotadoEn ?? new Date(ahora()).toISOString().slice(0, 10);
  const [existente] = await bd.select().from(serviciosMcp).where(eq(serviciosMcp.slug, d.slug));
  if (existente) {
    await bd
      .update(serviciosMcp)
      .set({
        urlAdmin: d.urlAdmin,
        urlMcp: d.urlMcp,
        secretoMaestroCifrado: boveda.cifrar(
          d.secretoMaestro,
          contextoSecretoMaestro(existente.id),
        ),
        rotadoEn,
        version: existente.version + 1,
        actualizadoEn: new Date(ahora()),
      })
      .where(eq(serviciosMcp.id, existente.id));
    return { id: existente.id, creado: false };
  }
  // El id se crea antes para poder atar el secreto a su fila desde el primer momento.
  const id = crypto.randomUUID();
  await bd.insert(serviciosMcp).values({
    id,
    slug: d.slug,
    urlAdmin: d.urlAdmin,
    urlMcp: d.urlMcp,
    secretoMaestroCifrado: boveda.cifrar(d.secretoMaestro, contextoSecretoMaestro(id)),
    rotadoEn,
  });
  return { id, creado: true };
}

/** El servicio con ese slug, o `null` si no se ha dado de alta. */
export async function obtenerServicioMcp(bd: Bd, slug: string): Promise<FilaServicioMcp | null> {
  const [fila] = await bd.select().from(serviciosMcp).where(eq(serviciosMcp.slug, slug));
  return fila ?? null;
}

/** El servicio con ese id (el que guarda un servidor multiuso en `servicio_id`), o `null`. */
export async function obtenerServicioMcpPorId(bd: Bd, id: string): Promise<FilaServicioMcp | null> {
  const [fila] = await bd.select().from(serviciosMcp).where(eq(serviciosMcp.id, id));
  return fila ?? null;
}

/** El cliente del servicio, con el secreto maestro descifrado justo ahora (no se guarda en ningún sitio). */
export function clienteDelServicio(
  boveda: Boveda,
  fila: FilaServicioMcp,
  peticionar?: typeof fetch,
): ClienteMultiuso {
  const secretoMaestro = boveda.descifrar(
    fila.secretoMaestroCifrado,
    contextoSecretoMaestro(fila.id),
  );
  return new ClienteMultiuso(
    { urlBase: fila.urlAdmin.replace(/\/+$/, ""), secretoMaestro },
    peticionar,
  );
}

/** Anota SOLO la fecha de rotación (sin tocar el secreto). Devuelve `false` si el servicio no existe. */
export async function anotarFechaRotacion(
  bd: Bd,
  slug: string,
  rotadoEn: string,
  ahora: () => number = Date.now,
): Promise<boolean> {
  if (!fechaEmisionValida(rotadoEn)) throw new Error("rotadoEn debe ser AAAA-MM-DD");
  const r = await bd
    .update(serviciosMcp)
    .set({ rotadoEn, actualizadoEn: new Date(ahora()) })
    .where(eq(serviciosMcp.slug, slug))
    .returning({ id: serviciosMcp.id });
  return r.length > 0;
}
