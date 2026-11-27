/**
 * Pinta un texto del diccionario que lleva negritas marcadas como <b>…</b>, SIN usar
 * dangerouslySetInnerHTML (así nunca se interpreta HTML arbitrario). Solo entiende <b>.
 */
import { Fragment } from "react";

export function TextoNegrita({ texto }: { texto: string }) {
  // Al partir por las etiquetas, las posiciones impares del resultado son el texto en negrita.
  const partes = texto.split(/<b>|<\/b>/);
  return (
    <>
      {partes.map((parte, i) => (
        <Fragment key={i}>{i % 2 === 1 ? <b>{parte}</b> : parte}</Fragment>
      ))}
    </>
  );
}
