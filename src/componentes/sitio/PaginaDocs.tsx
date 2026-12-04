"use client";

/**
 * Documentación pública (`/docs`) y tutoriales (`/aprender`), doc 35. Los tutoriales reutilizan los artículos
 * de la Ayuda que no son de administración (una sola copia del texto).
 */
import Link from "next/link";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { CabeceraSitio } from "@/componentes/sitio/CabeceraSitio";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { DOCUMENTACION, ETIQUETAS_SECCIONES as S, TUTORIALES_PUBLICOS } from "@/contenido/sitio";
import { usePreferencias } from "@/i18n/proveedor";

const TUTORIALES = TUTORIALES_PUBLICOS.map((id) => ARTICULOS_AYUDA.find((a) => a.id === id)).filter(
  (a): a is NonNullable<typeof a> => !!a && !a.requiere,
);

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div className="sitio">
      <CabeceraSitio />
      <main id="contenido" tabIndex={-1} className="sitio-pagina legal">
        {children}
      </main>
      <PieLegal />
    </div>
  );
}

export function IndiceDocs() {
  const { idioma: i } = usePreferencias();
  return (
    <Marco>
      <h1>{S.docsTitulo[i]}</h1>
      <p className="muted">{S.docsIntro[i]}</p>
      <ul className="sitio-lista-paginas">
        {DOCUMENTACION.map((d) => (
          <li key={d.slug}>
            <h2>
              <Link href={`/docs/${d.slug}`}>{d.titulo[i]}</Link>
            </h2>
            <p>{d.resumen[i]}</p>
          </li>
        ))}
      </ul>
    </Marco>
  );
}

export function PaginaDocumentacion({ slug }: { slug: string }) {
  const { idioma: i } = usePreferencias();
  const pagina = DOCUMENTACION.find((d) => d.slug === slug);
  if (!pagina)
    return (
      <Marco>
        <p>{S.noEncontrada[i]}</p>
        <p>
          <Link href="/docs">{S.volverDocs[i]}</Link>
        </p>
      </Marco>
    );
  return (
    <Marco>
      <p className="small">
        <Link href="/docs">{S.volverDocs[i]}</Link>
      </p>
      <h1>{pagina.titulo[i]}</h1>
      {pagina.secciones.map((s) => (
        <section key={s.titulo.es}>
          <h2>{s.titulo[i]}</h2>
          <TextoRico texto={s.texto[i]} />
        </section>
      ))}
    </Marco>
  );
}

export function IndiceTutoriales() {
  const { idioma: i } = usePreferencias();
  return (
    <Marco>
      <h1>{S.aprenderTitulo[i]}</h1>
      <p className="muted">{S.aprenderIntro[i]}</p>
      <ul className="sitio-lista-paginas">
        {TUTORIALES.map((a) => (
          <li key={a.id}>
            <h2>
              <Link href={`/aprender/${a.id}`}>{a.titulo[i]}</Link>
            </h2>
            <p>{a.resumen[i]}</p>
          </li>
        ))}
      </ul>
      <p className="small muted">{S.requiereCuenta[i]}</p>
    </Marco>
  );
}

export function PaginaTutorial({ slug }: { slug: string }) {
  const { idioma: i } = usePreferencias();
  const a = TUTORIALES.find((x) => x.id === slug);
  if (!a)
    return (
      <Marco>
        <p>{S.noEncontrada[i]}</p>
        <p>
          <Link href="/aprender">{S.volverAprender[i]}</Link>
        </p>
      </Marco>
    );
  return (
    <Marco>
      <p className="small">
        <Link href="/aprender">{S.volverAprender[i]}</Link>
      </p>
      <h1>{a.titulo[i]}</h1>
      {a.cuerpo[i].map((p) => (
        <p key={p}>{p}</p>
      ))}
      <p className="small muted">{S.requiereCuenta[i]}</p>
    </Marco>
  );
}
