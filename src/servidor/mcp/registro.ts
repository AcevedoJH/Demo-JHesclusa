/**
 * Registration of an MCP server with an approval queue (done by whoever administers the server with a
 * script; the "Add server" screen came later). The `ADMIN_TOKEN` is stored ENCRYPTED.
 *
 * It is safe to repeat: if the server already exists (same owner and `slug`), its address and
 * token are UPDATED (that is how the token is rotated without touching the database by hand).
 */
import { fechaEmisionValida } from "./tokenExterno";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { servidoresMcp } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { contextoTokenAdmin, contextoTokenMcp } from "../http/manejadoresCola";
import type { Boveda } from "../secretos/boveda";

export interface DatosServidorCola {
  propietario: string;
  nombre: string;
  /** Short, stable identifier: lowercase letters, digits and hyphens. */
  slug: string;
  /** INTERNAL address of the administration API, e.g. `http://mcp-instagram:3001`. */
  urlAdmin: string;
  /** The server's `ADMIN_TOKEN` (min. 32 characters). */
  tokenAdmin: string;
  /** Date (YYYY-MM-DD) on which the Instagram token was issued, if known. */
  tokenExternoEmitidoEn?: string;
  /**
   * INTERNAL address of the MCP server itself (the agents' one), e.g. `http://mcp-instagram:3000`: the
   * gateway needs it. It always comes with `tokenMcp`.
   */
  urlMcp?: string;
  /** The server's `MCP_AUTH_TOKEN` (min. 32 characters). */
  tokenMcp?: string;
}

/** Checks that an internal address is http(s) and carries no user or password inside. */
export function validarUrlInterna(valor: string, nombre: string): void {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new Error(`${nombre} no es una dirección válida`);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error(
      `${nombre} debe ser http(s) y sin usuario ni contraseña dentro de la dirección`,
    );
  }
}

export function validarDatosServidorCola(d: DatosServidorCola): void {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(d.slug))
    throw new Error("slug no válido (minúsculas, números y guiones)");
  if (d.tokenAdmin.length < 32)
    throw new Error("El ADMIN_TOKEN debe tener al menos 32 caracteres (doc 05)");
  validarUrlInterna(d.urlAdmin, "urlAdmin");
  // The MCP address and its token go together or neither does (with only one, the gateway could not call).
  if ((d.urlMcp === undefined) !== (d.tokenMcp === undefined)) {
    throw new Error("urlMcp y tokenMcp van juntos: da los dos o ninguno");
  }
  if (d.urlMcp !== undefined) validarUrlInterna(d.urlMcp, "urlMcp");
  if (d.tokenMcp !== undefined && d.tokenMcp.length < 32) {
    throw new Error("El MCP_AUTH_TOKEN debe tener al menos 32 caracteres");
  }
  if (d.tokenMcp !== undefined && d.tokenMcp === d.tokenAdmin) {
    throw new Error("El MCP_AUTH_TOKEN debe ser distinto del ADMIN_TOKEN (doc 05)");
  }
  if (d.tokenExternoEmitidoEn && !fechaEmisionValida(d.tokenExternoEmitidoEn)) {
    throw new Error("tokenExternoEmitidoEn debe ser AAAA-MM-DD");
  }
}

export async function registrarServidorCola(
  bd: Bd,
  boveda: Boveda,
  d: DatosServidorCola,
): Promise<{ id: string; creado: boolean }> {
  validarDatosServidorCola(d);
  const [existente] = await bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.propietario, d.propietario), eq(servidoresMcp.slug, d.slug)));
  const id = existente?.id ?? randomUUID();
  const valores = {
    nombre: d.nombre,
    urlAdmin: d.urlAdmin,
    // The context includes the row's id: the encrypted value cannot be copied to another server.
    tokenAdminCifrado: boveda.cifrar(d.tokenAdmin, contextoTokenAdmin(id)),
    tokenExternoEmitidoEn: d.tokenExternoEmitidoEn ?? existente?.tokenExternoEmitidoEn ?? null,
    // If they are not given, the existing ones are KEPT (repeating the registration just to rotate the ADMIN_TOKEN does not erase them).
    urlMcp: d.urlMcp ?? existente?.urlMcp ?? null,
    tokenMcpCifrado:
      d.tokenMcp !== undefined
        ? boveda.cifrar(d.tokenMcp, contextoTokenMcp(id))
        : (existente?.tokenMcpCifrado ?? null),
  };
  if (existente) {
    await bd.update(servidoresMcp).set(valores).where(eq(servidoresMcp.id, id));
    return { id, creado: false };
  }
  await bd.insert(servidoresMcp).values({
    id,
    propietario: d.propietario,
    slug: d.slug,
    origen: "platform",
    tipo: "approval-queue",
    transporte: "sse",
    ...valores,
  });
  return { id, creado: true };
}
