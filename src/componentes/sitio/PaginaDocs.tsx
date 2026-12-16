"use client";

/**
 * Documentación pública (`/docs`) y tutoriales (`/aprender`), doc 35. Los tutoriales reutilizan los artículos
 * de la Ayuda que no son de administración (una sola copia del texto).
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { Desplegables } from "@/componentes/sitio/Desplegables";
import { CuerpoGuia } from "@/componentes/ui/CuerpoGuia";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { EsquemaProteccion } from "@/componentes/sitio/EsquemaProteccion";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import {
  DOCUMENTACION,
  ETIQUETAS_SECCIONES as S,
  SECCIONES_DOCS,
  TUTORIALES_PUBLICOS,
  type PaginaDocumentacion,
} from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";
import { normalizar } from "@/lib/ayuda";
import { enlaceAlPanel } from "@/lib/volver";

const TUTORIALES = TUTORIALES_PUBLICOS.map((id) => ARTICULOS_AYUDA.find((a) => a.id === id)).filter(
  (a): a is NonNullable<typeof a> => !!a && !a.requiere,
);

/**
 * Marco de todas las páginas de documentación y tutoriales: el contenido va dentro de UNA tarjeta casi opaca (igual que
 * «Sobre nosotros» y las páginas legales), porque el fondo con destellos no deja leer un párrafo que caiga encima.
 */
function Marco({ children, ancho = false }: { children: ReactNode; ancho?: boolean }) {
  return (
    <MarcoPublico ancho={ancho}>
      <Tarjeta relleno className="legal sitio-lectura">
        {children}
      </Tarjeta>
    </MarcoPublico>
  );
}

/** Las páginas, en el orden de las secciones (para el menú lateral y «Anterior / Siguiente»). */
const ORDENADAS: readonly PaginaDocumentacion[] = SECCIONES_DOCS.flatMap((sec) =>
  DOCUMENTACION.filter((d) => d.seccion === sec.id),
);

/** Texto plano de una página (título, resumen y secciones) para buscar, sin tildes ni mayúsculas. */
function textoDe(d: PaginaDocumentacion, i: "es" | "en"): string {
  return normalizar(
    [d.titulo[i], d.resumen[i], ...d.secciones.flatMap((x) => [x.titulo[i], x.texto[i]])].join(" "),
  );
}

export function IndiceDocs() {
  const { idioma: i } = usePreferencias();
  const [consulta, setConsulta] = useState("");
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  const visibles = ORDENADAS.filter((d) => {
    const texto = textoDe(d, i);
    return palabras.every((p) => texto.includes(p));
  });
  return (
    <Marco>
      <h1>{S.docsTitulo[i]}</h1>
      <p className="muted">{S.docsIntro[i]}</p>
      <p className="small">
        {S.quienDetras[i]} <Link href="/about">{S.sobreNosotros[i]}</Link>
      </p>
      <input
        type="search"
        className="sitio-docs-buscar"
        aria-label={S.buscarDocs[i]}
        placeholder={S.buscarDocs[i]}
        value={consulta}
        onChange={(e) => setConsulta(e.target.value)}
      />
      {visibles.length === 0 && <p className="muted">{S.sinResultadosDocs[i]}</p>}
      {SECCIONES_DOCS.map((sec) => {
        const paginas = visibles.filter((d) => d.seccion === sec.id);
        if (paginas.length === 0) return null;
        return (
          <section key={sec.id} aria-labelledby={`docs-sec-${sec.id}`}>
            <h2 id={`docs-sec-${sec.id}`} className="sitio-docs-seccion">
              {sec.titulo[i]}
            </h2>
            <ul className="sitio-lista-paginas">
              {paginas.map((d) => (
                <li key={d.slug}>
                  <h3>
                    <Link href={`/docs/${d.slug}`}>{d.titulo[i]}</Link>
                  </h3>
                  <p>{d.resumen[i]}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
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
  const pos = ORDENADAS.findIndex((d) => d.slug === slug);
  const anterior = ORDENADAS[pos - 1];
  const siguiente = ORDENADAS[pos + 1];
  const recetas = (pagina.recetas ?? [])
    .map((id) => TUTORIALES.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t);
  return (
    <Marco ancho>
      <p className="small">
        <Link href="/docs">{S.volverDocs[i]}</Link>
      </p>
      <div className="sitio-docs-disposicion">
        <article className="sitio-docs-contenido">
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
          {recetas.length > 0 && (
            <aside className="sitio-docs-recetas" aria-label={S.pasoAPasoDocs[i]}>
              <h2>{S.pasoAPasoDocs[i]}</h2>
              <ul>
                {recetas.map((t) => (
                  <li key={t.id}>
                    <Link href={`/aprender/${t.id}`}>{t.titulo[i]}</Link>
                  </li>
                ))}
              </ul>
            </aside>
          )}
          <nav className="sitio-docs-pasos" aria-label={`${S.anterior[i]} / ${S.siguiente[i]}`}>
            {anterior ? (
              <Link href={`/docs/${anterior.slug}`} rel="prev">
                ← {S.anterior[i]}: {anterior.titulo[i]}
              </Link>
            ) : (
              <span />
            )}
            {siguiente && (
              <Link href={`/docs/${siguiente.slug}`} rel="next">
                {S.siguiente[i]}: {siguiente.titulo[i]} →
              </Link>
            )}
          </nav>
        </article>
        <nav className="sitio-docs-lateral" aria-label={S.seccionesDocs[i]}>
          <h2 className="sitio-docs-lateral-cabecera">{S.masDocs[i]}</h2>
          {SECCIONES_DOCS.map((sec) => {
            const paginas = ORDENADAS.filter((d) => d.seccion === sec.id);
            return (
              <div key={sec.id}>
                <p className="sitio-docs-lateral-titulo">{sec.titulo[i]}</p>
                <ul>
                  {paginas.map((d) => (
                    <li key={d.slug}>
                      <Link
                        href={`/docs/${d.slug}`}
                        aria-current={d.slug === slug ? "page" : undefined}
                      >
                        {d.titulo[i]}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>
      </div>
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
  const docsRelacionadas = DOCUMENTACION.filter((d) => d.recetas?.includes(a.id));
  return (
    <Marco>
      <p className="small">
        <Link href="/aprender">{S.volverAprender[i]}</Link>
      </p>
      <h1>{a.titulo[i]}</h1>
      <p className="muted sitio-resumen">{a.resumen[i]}</p>
      <CuerpoGuia
        parrafos={a.cuerpo[i]}
        etiquetaPasos={S.pasoAPaso[i]}
        etiquetaAbrir={i === "es" ? "Abrir todas las partes" : "Open all parts"}
        etiquetaCerrar={i === "es" ? "Cerrar todas las partes" : "Close all parts"}
      />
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
      {docsRelacionadas.length > 0 && (
        <aside className="sitio-docs-recetas" aria-label={S.porQueAsi[i]}>
          <h2>{S.porQueAsi[i]}</h2>
          <ul>
            {docsRelacionadas.map((d) => (
              <li key={d.slug}>
                <Link href={`/docs/${d.slug}`}>{d.titulo[i]}</Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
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
