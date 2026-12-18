/**
 * Checkbox with its text. It never comes pre-ticked:
 * the user must tick it themself. The text is a "children" so links can be included.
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
