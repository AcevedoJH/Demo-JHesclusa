/**
 * Alta de un servidor MCP con cola de aprobación (hito 1: lo hace quien administra el servidor con un
 * script; la pantalla «Añadir servidor» llega en el hito 2). El `ADMIN_TOKEN` se guarda CIFRADO.
 *
 * Es seguro repetirlo: si el servidor ya existe (mismo propietario y `slug`), se ACTUALIZA su dirección y
 * su token (así se rota el token sin tocar la base de datos a mano).
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { servidoresMcp } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { contextoTokenAdmin } from "../http/manejadoresCola";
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
}

export function validarDatosServidorCola(d: DatosServidorCola): void {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(d.slug))
    throw new Error("slug no válido (minúsculas, números y guiones)");
  if (d.tokenAdmin.length < 32)
    throw new Error("El ADMIN_TOKEN debe tener al menos 32 caracteres (doc 05)");
  let url: URL;
  try {
    url = new URL(d.urlAdmin);
  } catch {
    throw new Error("urlAdmin no es una dirección válida");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("urlAdmin debe ser http(s) y sin usuario ni contraseña dentro de la dirección");
  }
  if (d.tokenExternoEmitidoEn && !/^\d{4}-\d{2}-\d{2}$/.test(d.tokenExternoEmitidoEn)) {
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
