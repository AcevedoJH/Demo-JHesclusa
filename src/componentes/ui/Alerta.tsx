/**
 * Alerta en línea. Tipos: warn (aviso), err (error), ok (correcto), info (información).
 * Los errores se anuncian al instante (role="alert"); el resto con calma (role="status").
 */
import type { HTMLAttributes } from "react";

interface Props extends HTMLAttributes<HTMLDivElement> {
  tipo: "warn" | "err" | "ok" | "info";
}

export function Alerta({ tipo, className = "", ...resto }: Props) {
  return (
    <div
      className={`alert ${tipo} ${className}`.trim()}
      role={tipo === "err" ? "alert" : "status"}
      {...resto}
    />
  );
}
