/**
 * Renders a dictionary text carrying bold marked as <b>…</b>, WITHOUT using
 * dangerouslySetInnerHTML (so arbitrary HTML is never interpreted). It only understands <b>.
 */
import { Fragment } from "react";

export function TextoNegrita({ texto }: { texto: string }) {
  // When splitting by the tags, the odd positions of the result are the bold text.
  const partes = texto.split(/<b>|<\/b>/);
  return (
    <>
      {partes.map((parte, i) => (
        <Fragment key={i}>{i % 2 === 1 ? <b>{parte}</b> : parte}</Fragment>
      ))}
    </>
  );
}
