/**
 * Pinta el cuerpo de una guía (ver `lib/guias.ts` para el formato): subtítulos, pasos numerados en tarjetas,
 * cajas de «Qué necesitas», notas de consejo y de cuidado, negritas y enlaces. Solo texto: nunca se interpreta HTML.
 * Lo usan la Ayuda de la aplicación y los tutoriales públicos (`/aprender`).
 */
import Link from "next/link";
import { Fragment } from "react";
import { bloquesDe, trozosDe, type TipoNota } from "@/lib/guias";

const ICONO: Record<TipoNota, string> = { necesitas: "✔", consejo: "💡", ojo: "⚠" };

export function Inline({ texto }: { texto: string }) {
  return (
    <>
      {trozosDe(texto).map((t, i) => {
        if (t.tipo === "negrita") return <b key={i}>{t.texto}</b>;
        if (t.tipo === "enlace")
          return t.externo ? (
            <a key={i} href={t.href} target="_blank" rel="noopener noreferrer">
              {t.texto}
              <span className="sin-ver"> (↗)</span>
            </a>
          ) : (
            <Link key={i} href={t.href}>
              {t.texto}
            </Link>
          );
        return <Fragment key={i}>{t.texto}</Fragment>;
      })}
    </>
  );
}

export function CuerpoGuia({
  parrafos,
  etiquetaPasos,
  nivel = 2,
}: {
  parrafos: readonly string[];
  /** Título de la lista de pasos cuando no la antecede un subtítulo propio (p. ej. «Paso a paso»). */
  etiquetaPasos: string;
  /** Nivel de los subtítulos: 2 en la página de un tutorial; 3 dentro de una tarjeta de la Ayuda (que ya lleva su h2). */
  nivel?: 2 | 3;
}) {
  const bloques = bloquesDe(parrafos);
  const Titulo = nivel === 2 ? "h2" : "h3";
  return (
    <>
      {bloques.map((b, i) => {
        if (b.tipo === "titulo")
          return (
            <Titulo key={i} className="guia-titulo">
              <Inline texto={b.texto} />
            </Titulo>
          );
        if (b.tipo === "pasos") {
          const conTitulo = bloques[i - 1]?.tipo === "titulo";
          return (
            <section
              key={i}
              aria-label={conTitulo ? undefined : etiquetaPasos}
              className="sitio-tuto-pasos guia-pasos"
            >
              {!conTitulo && <Titulo>{etiquetaPasos}</Titulo>}
              <ol>
                {b.pasos.map((x, j) => (
                  <li key={j}>
                    <span>
                      <Inline texto={x} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          );
        }
        if (b.tipo === "nota")
          return (
            <aside key={i} className={`guia-nota guia-nota-${b.nota}`}>
              <span className="guia-nota-icono" aria-hidden="true">
                {ICONO[b.nota]}
              </span>
              <p>
                <b>{b.etiqueta}: </b>
                <Inline texto={b.texto} />
              </p>
            </aside>
          );
        return (
          <p key={i}>
            <Inline texto={b.texto} />
          </p>
        );
      })}
    </>
  );
}
