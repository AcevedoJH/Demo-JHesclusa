"use client";

/**
 * Página legal (aviso, privacidad, cookies o términos). Muestra el contenido de
 * contenido/legal.ts en el idioma elegido y convierte cada norma citada en un enlace
 * directo al texto oficial (regla del titular; doc 10 §15).
 */
import Link from "next/link";
import { Alerta } from "@/componentes/ui/Alerta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { NORMAS } from "@/contenido/normas";
import { contenidoLegal, type ClaveLegal } from "@/contenido/legal";
import { usePreferencias } from "@/i18n/proveedor";

/**
 * Convierte el texto de una sección en párrafos y listas. Formato (solo texto, nunca HTML):
 * los párrafos se separan con una línea en blanco y las líneas que empiezan por «• » forman una lista.
 */
/** Convierte `[texto](/ruta)` en enlaces internos dentro de un párrafo o elemento de lista. */
function Enlazado({ texto }: { texto: string }) {
  const partes = texto.split(/(\[[^\]]+\]\(\/[^)\s]*\))/g);
  return (
    <>
      {partes.map((parte, i) => {
        const m = /^\[([^\]]+)\]\((\/[^)\s]*)\)$/.exec(parte);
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

function TextoLegal({ texto }: { texto: string }) {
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
        return (
          <p key={i}>
            <Enlazado texto={bloque} />
          </p>
        );
      })}
    </>
  );
}

export function PaginaLegal({ clave }: { clave: ClaveLegal }) {
  const { idioma, t } = usePreferencias();
  const pagina = contenidoLegal(idioma)[clave];
  /** Las páginas largas llevan índice al principio (las cortas no lo necesitan). */
  const conIndice = pagina.secciones.length > 4;

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login legal">
        <Marca />
        <Alerta tipo="warn">{t("lgDraft")}</Alerta>
        <h1>{pagina.titulo}</h1>
        <p className="muted small">{t("lgUpdated")}</p>
        {conIndice && (
          <nav className="legal-indice" aria-labelledby="legal-indice-titulo">
            <h2 id="legal-indice-titulo">{t("lgIndex")}</h2>
            <ol>
              {pagina.secciones.map((seccion, i) => (
                <li key={seccion.titulo}>
                  <a href={`#seccion-${i + 1}`}>{seccion.titulo}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {pagina.secciones.map((seccion, i) => (
          <section
            key={seccion.titulo}
            id={`seccion-${i + 1}`}
            aria-labelledby={`seccion-${i + 1}-titulo`}
          >
            <h2 id={`seccion-${i + 1}-titulo`}>{seccion.titulo}</h2>
            <TextoLegal texto={seccion.texto} />
            {seccion.normas.length > 0 && (
              <p className="small muted normas">
                {t("lgLaws")}{" "}
                {seccion.normas.map((n, i) => (
                  <span key={n}>
                    {i > 0 && " · "}
                    <a href={NORMAS[n].url} target="_blank" rel="noopener noreferrer">
                      {NORMAS[n].nombre}
                    </a>
                  </span>
                ))}
              </p>
            )}
            {conIndice && (
              <p className="small legal-subir">
                <a href="#legal-indice-titulo">{t("lgToIndex")}</a>
              </p>
            )}
          </section>
        ))}
        <p style={{ marginTop: 18 }}>
          <BotonVolver />
        </p>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
