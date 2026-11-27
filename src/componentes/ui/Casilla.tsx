/**
 * Casilla de verificación con su texto. Nunca viene premarcada (doc 11 §3.1):
 * el usuario debe marcarla él mismo. El texto es un «children» para poder incluir enlaces.
 */
import { useId, type InputHTMLAttributes, type ReactNode } from "react";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type"> {
  children: ReactNode;
}

export function Casilla({ children, ...atributos }: Props) {
  const id = useId();
  return (
    <div className="check">
      <input id={id} type="checkbox" {...atributos} />
      <label htmlFor={id}>{children}</label>
    </div>
  );
}
