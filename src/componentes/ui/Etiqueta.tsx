/**
 * Status label ("pill"). The state decides the colour (see componentes.css):
 * pending_approval, pending, published, rejected, failed, processing, online, offline.
 */
import type { HTMLAttributes } from "react";

export type EstadoEtiqueta =
  | "pending_approval"
  | "pending"
  | "published"
  | "rejected"
  | "failed"
  | "processing"
  | "online"
  | "offline";

interface Props extends HTMLAttributes<HTMLSpanElement> {
  estado: EstadoEtiqueta;
  /** Shows the status dot on the left (online/offline). */
  punto?: boolean;
}

export function Etiqueta({ estado, punto = false, className = "", children, ...resto }: Props) {
  return (
    <span className={`pill ${estado} ${className}`.trim()} {...resto}>
      {punto && <span className="dot" />}
      {children}
    </span>
  );
}
