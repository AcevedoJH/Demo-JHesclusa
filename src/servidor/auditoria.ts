/**
 * Anotar en la auditoría (tabla de solo añadir). Doc 04 §B, doc 06.
 * REGLA: solo metadatos (quién, qué, cuándo, desde dónde). Jamás secretos ni el contenido de las
 * publicaciones (captions, medios): en `detalles` van cosas como el campo editado o la versión.
 */
import { auditoria } from "./bd/esquema";
import type { Bd } from "./bd/tipos";

export interface Anotacion {
  /** Quién lo hizo: id de usuario o `sistema`. */
  actor: string;
  /** Código estable de la acción: `titular.sembrar`, `publicacion.aprobar`… */
  accion: string;
  propietario?: string;
  servidor?: string;
  referencia?: string;
  detalles?: Record<string, unknown>;
  ip?: string;
}

export async function anotar(bd: Bd, a: Anotacion): Promise<void> {
  await bd.insert(auditoria).values({
    actor: a.actor,
    accion: a.accion,
    propietario: a.propietario ?? null,
    servidor: a.servidor ?? null,
    referencia: a.referencia ?? null,
    detalles: a.detalles ?? null,
    ip: a.ip ?? null,
  });
}
