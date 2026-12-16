/**
 * Texto con formato mínimo, compartido por las páginas legales y la documentación pública
 * (solo texto, nunca HTML): párrafos separados por una línea en blanco, listas con «• », listas numeradas («1. ») y enlaces
 * internos con la forma `[texto](/ruta)` y enlaces externos seguros con la forma `[texto](https://…)` (se abren en otra
 * pestaña con `noopener noreferrer`; solo se admite https).
 */
import Link from "next/link";

/**
 * Convierte el texto de una sección en párrafos y listas. Formato (solo texto, nunca HTML):
 * los párrafos se separan con una línea en blanco y las líneas que empiezan por «• » forman una lista.
 */
/** Convierte `[texto](/ruta)` en enlaces internos dentro de un párrafo o elemento de lista. */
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
