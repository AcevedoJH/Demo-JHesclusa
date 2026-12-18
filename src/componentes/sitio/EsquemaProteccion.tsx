"use client";

/**
 * INFORMATIVE protection diagram, in the style of the home page's diagram: the route of an action (left
 * to right, with arrows) and, below, what accompanies the whole route. A horizontal dashed line acts as a
 * "safety net": EACH card (those above and those below) hangs from it with its own dashed link,
 * to give the feeling that everything forms one net. The cards do not move on mouse hover (they are not
 * clickable): as elsewhere on the site only the flash following the pointer lights up inside (`--mx`/`--my`, set by `MarcoPublico` with
 * `seguirLinterna`, see `linterna.ts`).
 * Only concepts and short phrases: no providers, component names, hosting or connections (the owner
 * was explicit: give no hints to attackers). The texts come from `ESQUEMA_PROTECCION` (`contenido/sitio.ts`), with a
 * banned-words test.
 */
import { ESQUEMA_PROTECCION as E } from "@/contenido/sitio";
import { usePreferencias } from "@/i18n/proveedor";

type Nodo = (typeof E.cadena)[number] | (typeof E.bandas)[number];

function Pieza({ n, idioma, clase }: { n: Nodo; idioma: "es" | "en"; clase: string }) {
  return (
    <div className={`esq2-nodo ${clase}`}>
      <span className="esq2-luz" aria-hidden="true" />
      <h3>{n.titulo[idioma]}</h3>
      <p>{n.linea[idioma]}</p>
    </div>
  );
}

export function EsquemaProteccion() {
  const { idioma: i } = usePreferencias();
  return (
    <figure className="esq2" aria-labelledby="esq2-t">
      <h2 id="esq2-t">{E.titulo[i]}</h2>
      <div className="esq2-cadena">
        {E.cadena.map((n, k) => (
          <div key={n.id} className="esq2-col">
            <Pieza n={n} idioma={i} clase={k === 0 ? "persona" : "capa"} />
            <span className="esq2-pata" aria-hidden="true" />
          </div>
        ))}
      </div>
      <div className="esq2-red" aria-hidden="true" />
      <div className="esq2-bandas">
        {E.bandas.map((n) => (
          <div key={n.id} className="esq2-col">
            <span className="esq2-pata" aria-hidden="true" />
            <Pieza n={n} idioma={i} clase="banda" />
          </div>
        ))}
      </div>
      <figcaption>{E.aviso[i]}</figcaption>
    </figure>
  );
}
