/**
 * Etiqueta de estado («pill»). El estado decide el color (ver componentes.css):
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
  /** Muestra el punto de estado a la izquierda (online/offline). */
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
