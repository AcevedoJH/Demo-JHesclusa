/**
 * Writing to the audit trail (append-only table).
 * RULE: metadata only (who, what, when, from where). Never secrets nor the content of
 * publications (captions, media): `detalles` holds things like the edited field or the version.
 */
import { auditoria } from "./bd/esquema";
import type { Bd } from "./bd/tipos";

export interface Anotacion {
  /** Who did it: user id or `sistema`. */
  actor: string;
  /** Stable action code: `titular.sembrar`, `publicacion.aprobar`… */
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
