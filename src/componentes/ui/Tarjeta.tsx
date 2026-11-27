/** Superficie con borde y sombra (la «card» de la maqueta). */
import type { HTMLAttributes } from "react";

interface Props extends HTMLAttributes<HTMLDivElement> {
  /** Añade el relleno interior estándar. */
  relleno?: boolean;
}

export function Tarjeta({ relleno = false, className = "", ...resto }: Props) {
  return <div className={`card ${relleno ? "card-pad" : ""} ${className}`.trim()} {...resto} />;
}
