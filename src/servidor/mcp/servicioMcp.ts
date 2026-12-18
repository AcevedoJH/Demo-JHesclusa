/**
 * The multipurpose MCP SERVICE in the panel's database (`servicios_mcp` table): its internal address and the
 * ONLY service credential, the master secret encrypted with the vault. Per-server tokens are derived from it
 * (`tokenDerivado.ts`); the master never leaves here as-is.
 *
 * It is safe to repeat: if the service (same `slug`) already exists, it is UPDATED. That is how the master secret is rotated: ONE
 * value is changed, and the rotation date is recorded so the panel warns after 30 days.
 */
import { eq } from "drizzle-orm";
import { serviciosMcp } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import type { Boveda } from "../secretos/boveda";
import { ClienteMultiuso } from "./clienteMultiuso";
import { validarUrlInterna } from "./registro";
import { fechaEmisionValida } from "./tokenExterno";

export type FilaServicioMcp = typeof serviciosMcp.$inferSelect;

/** Encryption context: binds the secret to THIS row (copying it to another is of no use) and separates it from the other secrets. */
export const contextoSecretoMaestro = (idServicio: string) =>
  `servicio_mcp:${idServicio}:secreto_maestro`;

/** Slug of the multipurpose MCP (today the only service). */
export const SLUG_MULTIUSO = "multiuso";

export interface DatosServicioMcp {
  slug: string;
  /** INTERNAL address of the administration door, e.g. `http://multipurpose-mcp:3001`. */
  urlAdmin: string;
  /** INTERNAL address of the MCP door (the agents' one), e.g. `http://multipurpose-mcp:3000`. */
  urlMcp: string;
  /** The MCP's `ADMIN_TOKEN` (the master secret; min. 32 characters). */
  secretoMaestro: string;
  /** Date (YYYY-MM-DD) on which it was set. If the secret is changed and none is given, today's is recorded. */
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
  // The id is created first so the secret can be bound to its row from the very start.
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

/** The service with that slug, or `null` if it has not been registered. */
export async function obtenerServicioMcp(bd: Bd, slug: string): Promise<FilaServicioMcp | null> {
  const [fila] = await bd.select().from(serviciosMcp).where(eq(serviciosMcp.slug, slug));
  return fila ?? null;
}

/** The service with that id (the one a multipurpose server keeps in `servicio_id`), or `null`. */
export async function obtenerServicioMcpPorId(bd: Bd, id: string): Promise<FilaServicioMcp | null> {
  const [fila] = await bd.select().from(serviciosMcp).where(eq(serviciosMcp.id, id));
  return fila ?? null;
}

/** The service's client, with the master secret decrypted just now (it is stored nowhere). */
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

/** Records ONLY the rotation date (without touching the secret). Returns `false` if the service does not exist. */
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
