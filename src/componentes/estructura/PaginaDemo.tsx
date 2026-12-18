"use client";

/** Provisional demo page (`/demo`): it asks for no data nor promises dates; it links to what already exists. */
import Link from "next/link";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { DEMO as D } from "@/contenido/paginasSitio";
import { URL_DEMO } from "@/contenido/sitio";
import { usePreferencias } from "@/i18n/proveedor";

export function PaginaDemo() {
  const { idioma: i } = usePreferencias();
  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{D.titulo[i]}</h1>
        <p className="muted">{D.intro[i]}</p>
        <section aria-labelledby="demo-que">
          <h2 id="demo-que">{D.seccionTitulo[i]}</h2>
          <TextoRico texto={D.texto[i]} />
        </section>
        <section aria-labelledby="demo-mientras">
          <h2 id="demo-mientras">{D.mientras[i]}</h2>
          <ul>
            <li>
              <Link href="/docs/como-funciona">{D.enlaces.como[i]}</Link>
            </li>
            <li>
              <Link href="/docs">{D.enlaces.docs[i]}</Link>
            </li>
            <li>
              <Link href="/">{D.enlaces.portada[i]}</Link>
            </li>
            {URL_DEMO && (
              <li>
                <a href={URL_DEMO} rel="noopener">
                  {D.enlaces.abrir[i]}
                </a>
              </li>
            )}
          </ul>
        </section>
      </Tarjeta>
    </MarcoPublico>
  );
}
