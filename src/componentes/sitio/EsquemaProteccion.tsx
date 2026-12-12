"use client";

/**
 * Esquema INFORMATIVO de protección, en el estilo del esquema de la portada: el recorrido de una acción (de izquierda
 * a derecha, con flechas) y, debajo, lo que acompaña a todo el recorrido. Una línea discontinua horizontal hace de
 * «red de seguridad»: CADA tarjeta (las de arriba y las de abajo) cuelga de ella con su propio enlace discontinuo,
 * para dar la sensación de que todo forma una misma red. Las tarjetas no se mueven al pasar el ratón (no son
 * clicables): como en el resto del sitio solo se ilumina por dentro el destello que sigue al puntero (`--mx`/`--my`).
 * Solo conceptos y frases cortas: nada de proveedores, nombres de componentes, alojamiento ni conexiones (el titular
 * fue explícito: no dar pistas a atacantes). Los textos salen de `ESQUEMA_PROTECCION` (`contenido/sitio.ts`), con un
 * test de palabras vetadas.
 */
import { ESQUEMA_PROTECCION as E } from "@/contenido/sitio";
import { usePreferencias } from "@/i18n/proveedor";

type Nodo = (typeof E.cadena)[number] | (typeof E.bandas)[number];

/** Guarda la posición del puntero dentro de la tarjeta para que el CSS pinte el destello en ese punto. */
function seguirRaton(e: React.PointerEvent<HTMLElement>) {
  const tarjeta = (e.target as HTMLElement).closest<HTMLElement>(".esq2-nodo");
  if (!tarjeta) return;
  const r = tarjeta.getBoundingClientRect();
  tarjeta.style.setProperty("--mx", `${e.clientX - r.left}px`);
  tarjeta.style.setProperty("--my", `${e.clientY - r.top}px`);
}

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
    <figure className="esq2" aria-labelledby="esq2-t" onPointerMove={seguirRaton}>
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
