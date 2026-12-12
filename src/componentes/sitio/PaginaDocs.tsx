"use client";

/**
 * Documentación pública (`/docs`) y tutoriales (`/aprender`), doc 35. Los tutoriales reutilizan los artículos
 * de la Ayuda que no son de administración (una sola copia del texto).
 */
import Link from "next/link";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { Desplegables } from "@/componentes/sitio/Desplegables";
import { EsquemaProteccion } from "@/componentes/sitio/EsquemaProteccion";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { DOCUMENTACION, ETIQUETAS_SECCIONES as S, TUTORIALES_PUBLICOS } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";
import { enlaceAlPanel } from "@/lib/volver";

const TUTORIALES = TUTORIALES_PUBLICOS.map((id) => ARTICULOS_AYUDA.find((a) => a.id === id)).filter(
  (a): a is NonNullable<typeof a> => !!a && !a.requiere,
);

const Marco = MarcoPublico;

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
      {pagina.esquema === "proteccion" && <EsquemaProteccion />}
      {pagina.desplegable ? (
        <Desplegables secciones={pagina.secciones} />
      ) : (
        pagina.secciones.map((s) => (
          <section key={s.titulo.es}>
            <h2>{s.titulo[i]}</h2>
            <TextoRico texto={s.texto[i]} />
          </section>
        ))
      )}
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

/** Un párrafo con «1) … 2) … 3) …» se pinta como pasos numerados; si no, devuelve `null`. */
function pasosDe(parrafo: string): string[] | null {
  if (!/^1\)\s/.test(parrafo)) return null;
  const pasos = parrafo
    .split(/\s(?=\d\)\s)/)
    .map((x) => x.replace(/^\d\)\s*/, "").trim())
    .filter(Boolean);
  return pasos.length >= 2 ? pasos : null;
}

export function PaginaTutorial({ slug }: { slug: string }) {
  const { idioma: i } = usePreferencias();
  const { sesion } = useSesion();
  const autenticado = sesion.estado === "autenticado";
  const pos = TUTORIALES.findIndex((x) => x.id === slug);
  const a = TUTORIALES[pos];
  if (!a)
    return (
      <Marco>
        <p>{S.noEncontrada[i]}</p>
        <p>
          <Link href="/aprender">{S.volverAprender[i]}</Link>
        </p>
      </Marco>
    );
  // «Sigue aprendiendo»: los dos siguientes (dando la vuelta al final), para que siempre haya adónde ir.
  const siguientes = [1, 2]
    .map((n) => TUTORIALES[(pos + n) % TUTORIALES.length])
    .filter((x): x is NonNullable<typeof x> => !!x && x.id !== a.id);
  return (
    <Marco>
      <p className="small">
        <Link href="/aprender">{S.volverAprender[i]}</Link>
      </p>
      <h1>{a.titulo[i]}</h1>
      <p className="muted sitio-resumen">{a.resumen[i]}</p>
      {a.cuerpo[i].map((p) => {
        const pasos = pasosDe(p);
        return pasos ? (
          <section key={p} aria-label={S.pasoAPaso[i]} className="sitio-tuto-pasos">
            <h2>{S.pasoAPaso[i]}</h2>
            <ol>
              {pasos.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </section>
        ) : (
          <p key={p}>{p}</p>
        );
      })}
      {a.enlace && (
        <aside className="sitio-tuto-ir">
          <Link
            className="btn primary lg"
            href={enlaceAlPanel(a.enlace.ruta, autenticado)}
            data-testid="tuto-ir-panel"
          >
            {a.enlace.texto[i]}
          </Link>
          {!autenticado && <p className="small muted">{S.irAlPanelNota[i]}</p>}
        </aside>
      )}
      <p className="small muted">{S.requiereCuenta[i]}</p>
      {siguientes.length > 0 && (
        <section className="sitio-tuto-mas" aria-labelledby="sigue-titulo">
          <h2 id="sigue-titulo">{S.sigueAprendiendo[i]}</h2>
          <ul className="sitio-lista-paginas">
            {siguientes.map((x) => (
              <li key={x.id}>
                <h3>
                  <Link href={`/aprender/${x.id}`}>{x.titulo[i]}</Link>
                </h3>
                <p>{x.resumen[i]}</p>
              </li>
            ))}
          </ul>
          <p className="small">
            <Link href="/aprender">{S.verTodos[i]}</Link>
          </p>
        </section>
      )}
    </Marco>
  );
}
