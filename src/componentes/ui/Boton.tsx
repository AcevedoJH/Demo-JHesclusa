/**
 * Botón de la aplicación. Reproduce las clases de la maqueta:
 * «primary» (acción principal), «danger» (acción destructiva), «sm» (pequeño).
 * Por defecto type="button" para no enviar formularios sin querer.
 */
import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: "normal" | "primary" | "danger";
  pequeno?: boolean;
  /** Empuja el botón al extremo derecho de una barra de acciones. */
  alFinal?: boolean;
}

export function Boton({
  variante = "normal",
  pequeno = false,
  alFinal = false,
  className = "",
  type = "button",
  ...resto
}: Props) {
  // Se juntan las clases solo si aplican (filter(Boolean) descarta las vacías).
  const clases = [
    "btn",
    variante !== "normal" ? variante : "",
    pequeno ? "sm" : "",
    alFinal ? "push" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <button type={type} className={clases} {...resto} />;
}
