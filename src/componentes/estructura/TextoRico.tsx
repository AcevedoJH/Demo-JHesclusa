/**
 * Text with minimal formatting, shared by the legal pages and the public documentation
 * (text only, never HTML): paragraphs separated by a blank line, lists with "• ", numbered lists ("1. ") and internal
 * links with the form `[text](/path)` and safe external links with the form `[text](https://…)` (they open in another
 * tab with `noopener noreferrer`; only https is accepted).
 */
import Link from "next/link";

/**
 * Turns a section's text into paragraphs and lists. Format (text only, never HTML):
 * paragraphs are separated by a blank line and lines starting with "• " form a list.
 */
/** Turns `[text](/path)` into internal links inside a paragraph or list item. */
function Enlazado({ texto }: { texto: string }) {
  const partes = texto.split(/(\[[^\]]+\]\((?:\/|https:\/\/)[^)\s]*\))/g);
  return (
    <>
      {partes.map((parte, i) => {
        const m = /^\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]*)\)$/.exec(parte);
        if (m && m[2].startsWith("https://"))
          return (
            <a
              key={i}
              href={m[2]}
              className="legal-enlace"
              target="_blank"
              rel="noopener noreferrer"
            >
              {m[1]}
            </a>
          );
        return m ? (
          <Link key={i} href={m[2]} className="legal-enlace">
            {m[1]}
          </Link>
        ) : (
          parte
        );
      })}
    </>
  );
}

export function TextoRico({ texto }: { texto: string }) {
  return (
    <>
      {texto.split("\n\n").map((bloque, i) => {
        const lineas = bloque.split("\n");
        if (lineas.every((l) => l.startsWith("• "))) {
          return (
            <ul key={i}>
              {lineas.map((l, j) => (
                <li key={j}>
                  <Enlazado texto={l.slice(2)} />
                </li>
              ))}
            </ul>
          );
        }
        if (lineas.every((l) => /^\d+\. /.test(l))) {
          return (
            <ol key={i}>
              {lineas.map((l, j) => (
                <li key={j}>
                  <Enlazado texto={l.replace(/^\d+\. /, "")} />
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i}>
            <Enlazado texto={bloque} />
          </p>
        );
      })}
    </>
  );
}
