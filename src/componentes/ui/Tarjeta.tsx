/** Surface with border and shadow (the mockup's "card"). */
import type { HTMLAttributes } from "react";

interface Props extends HTMLAttributes<HTMLDivElement> {
  /** Adds the standard inner padding. */
  relleno?: boolean;
}

export function Tarjeta({ relleno = false, className = "", ...resto }: Props) {
  return <div className={`card ${relleno ? "card-pad" : ""} ${className}`.trim()} {...resto} />;
}
