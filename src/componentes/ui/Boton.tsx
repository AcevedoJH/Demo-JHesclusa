/**
 * The application's button. It reproduces the mockup's classes:
 * "primary" (main action), "danger" (destructive action), "sm" (small).
 * By default type="button" so as not to submit forms by accident.
 */
import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: "normal" | "primary" | "danger";
  pequeno?: boolean;
  /** Pushes the button to the far right of an action bar. */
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
  // Classes are joined only if they apply (filter(Boolean) discards the empty ones).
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
