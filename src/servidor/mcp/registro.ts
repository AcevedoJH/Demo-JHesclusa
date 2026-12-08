/**
 * Alta de un servidor MCP con cola de aprobación (hito 1: lo hace quien administra el servidor con un
 * script; la pantalla «Añadir servidor» llega en el hito 2). El `ADMIN_TOKEN` se guarda CIFRADO.
 *
 * Es seguro repetirlo: si el servidor ya existe (mismo propietario y `slug`), se ACTUALIZA su dirección y
 * su token (así se rota el token sin tocar la base de datos a mano).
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
  /** Identificador corto y estable: letras minúsculas, números y guiones. */
  slug: string;
  /** Dirección INTERNA de la API de administración, p. ej. `http://mcp-instagram:3001`. */
  urlAdmin: string;
  /** El `ADMIN_TOKEN` del servidor (mín. 32 caracteres, doc 05). */
  tokenAdmin: string;
  /** Fecha (AAAA-MM-DD) en que se emitió el token de Instagram, si se conoce. */
  tokenExternoEmitidoEn?: string;
  /**
   * Dirección INTERNA del propio servidor MCP (la de los agentes), p. ej. `http://mcp-instagram:3000`: la
   * necesita el gateway. Va siempre acompañada de `tokenMcp`.
   */
  urlMcp?: string;
  /** El `MCP_AUTH_TOKEN` del servidor (mín. 32 caracteres). */
  tokenMcp?: string;
}

/** Comprueba que una dirección interna es http(s) y no lleva usuario ni contraseña dentro. */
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
  // La dirección del MCP y su token van juntos o no va ninguno (con uno solo, el gateway no podría llamar).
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
    // El contexto incluye el id de la fila: el valor cifrado no se puede copiar a otro servidor.
    tokenAdminCifrado: boveda.cifrar(d.tokenAdmin, contextoTokenAdmin(id)),
    tokenExternoEmitidoEn: d.tokenExternoEmitidoEn ?? existente?.tokenExternoEmitidoEn ?? null,
    // Si no se dan, se CONSERVAN los que ya había (repetir el alta solo para rotar el ADMIN_TOKEN no los borra).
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
