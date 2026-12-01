/** Campo de texto de varias líneas: etiqueta + área + ayuda opcional, enlazados para accesibilidad. */
import { useId, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { IconoLapiz } from "./Iconos";

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  /** Pie con varios elementos repartidos en la fila (p. ej. contadores de caracteres y de hashtags). */
  pie?: ReactNode;
  /** Marca el campo como editable con un lápiz junto a su etiqueta. */
  editable?: boolean;
  /** Referencia al área (para llevar el foco a ella desde otro sitio). */
  ref?: Ref<HTMLTextAreaElement>;
}

export function AreaTexto({ etiqueta, ayuda, pie, editable = false, ...atributos }: Props) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  return (
    <div className={`field ${editable ? "editable" : ""}`.trim()}>
      <label htmlFor={id}>
        {editable && <IconoLapiz />}
        {etiqueta}
      </label>
      <textarea id={id} aria-describedby={ayuda || pie ? idAyuda : undefined} {...atributos} />
      {ayuda && (
        <div className="hint">
          <span id={idAyuda}>{ayuda}</span>
        </div>
      )}
      {pie && (
        <div className="hint" id={idAyuda}>
          {pie}
        </div>
      )}
    </div>
  );
}
