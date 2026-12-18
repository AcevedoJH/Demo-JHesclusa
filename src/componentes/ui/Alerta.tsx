/**
 * Inline alert. Types: warn (warning), err (error), ok (correct), info (information).
 * Errors are announced at once (role="alert"); the rest calmly (role="status").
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
