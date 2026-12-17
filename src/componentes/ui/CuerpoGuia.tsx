"use client";

/**
 * Pinta el cuerpo de una guía (ver `lib/guias.ts` para el formato): subtítulos, pasos numerados en tarjetas,
 * cajas de «Qué necesitas», notas de consejo y de cuidado, negritas y enlaces. Solo texto: nunca se interpreta HTML.
 * Lo usan la Ayuda de la aplicación y los tutoriales públicos (`/aprender`).
 */
import Link from "next/link";
import { Fragment, useState } from "react";
import { bloquesDe, esParte, trozosDe, type BloqueGuia, type TipoNota } from "@/lib/guias";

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

type Tit = "h2" | "h3";

function Bloque({
  b,
  conTitulo,
  etiquetaPasos,
  Titulo,
}: {
  b: BloqueGuia;
  conTitulo: boolean;
  etiquetaPasos: string;
  Titulo: Tit;
}) {
  if (b.tipo === "titulo")
    return (
      <Titulo className="guia-titulo">
        <Inline texto={b.texto} />
      </Titulo>
    );
  if (b.tipo === "pasos")
    return (
      <section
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
  if (b.tipo === "nota")
    return (
      // `role="note"` y no <aside>: una guía puede tener varias notas y cada <aside> sería una zona de la página
      // («complementary») sin nombre propio, repetida (axe `landmark-unique`). Una nota no es una zona: es una nota.
      <div role="note" className={`guia-nota guia-nota-${b.nota}`}>
        <span className="guia-nota-icono" aria-hidden="true">
          {ICONO[b.nota]}
        </span>
        <p>
          <b>{b.etiqueta}: </b>
          <Inline texto={b.texto} />
        </p>
      </div>
    );
  return (
    <p>
      <Inline texto={b.texto} />
    </p>
  );
}

type Trozo =
  | { tipo: "suelto"; b: BloqueGuia; conTitulo: boolean }
  | { tipo: "parte"; titulo: string; cuerpo: BloqueGuia[] };

/** Agrupa: cada «Parte N · …» / «Opción A · …» recoge los bloques que le siguen hasta el próximo subtítulo. */
function trozosDeGuia(bloques: BloqueGuia[]): Trozo[] {
  const res: Trozo[] = [];
  let i = 0;
  while (i < bloques.length) {
    const b = bloques[i] as BloqueGuia;
    if (b.tipo === "titulo" && esParte(b.texto)) {
      const cuerpo: BloqueGuia[] = [];
      i++;
      while (i < bloques.length && (bloques[i] as BloqueGuia).tipo !== "titulo") {
        cuerpo.push(bloques[i] as BloqueGuia);
        i++;
      }
      res.push({ tipo: "parte", titulo: b.texto, cuerpo });
      continue;
    }
    res.push({ tipo: "suelto", b, conTitulo: bloques[i - 1]?.tipo === "titulo" });
    i++;
  }
  return res;
}

export function CuerpoGuia({
  parrafos,
  etiquetaPasos,
  nivel = 2,
  etiquetaAbrir = "Abrir todas",
  etiquetaCerrar = "Cerrar todas",
}: {
  parrafos: readonly string[];
  /** Título de la lista de pasos cuando no la antecede un subtítulo propio (p. ej. «Paso a paso»). */
  etiquetaPasos: string;
  /** Nivel de los subtítulos: 2 en la página de un tutorial; 3 dentro de una tarjeta de la Ayuda (que ya lleva su h2). */
  nivel?: 2 | 3;
  etiquetaAbrir?: string;
  etiquetaCerrar?: string;
}) {
  const trozos = trozosDeGuia(bloquesDe(parrafos));
  const [abiertas, setAbiertas] = useState<number[]>([]);
  const Titulo: Tit = nivel === 2 ? "h2" : "h3";
  const nPartes = trozos.filter((t) => t.tipo === "parte").length;
  return (
    <>
      {nPartes >= 2 && (
        <p className="guia-partes-acciones">
          <button
            type="button"
            className="btn small"
            onClick={() => setAbiertas(trozos.flatMap((t, k) => (t.tipo === "parte" ? [k] : [])))}
          >
            {etiquetaAbrir}
          </button>
          <button type="button" className="btn small" onClick={() => setAbiertas([])}>
            {etiquetaCerrar}
          </button>
        </p>
      )}
      {trozos.map((t, k) =>
        t.tipo === "suelto" ? (
          <Bloque
            key={k}
            b={t.b}
            conTitulo={t.conTitulo}
            etiquetaPasos={etiquetaPasos}
            Titulo={Titulo}
          />
        ) : (
          <details
            key={k}
            className="guia-parte"
            open={abiertas.includes(k)}
            onToggle={(e) => {
              const abierta = e.currentTarget.open;
              setAbiertas((a) =>
                a.includes(k) === abierta ? a : abierta ? [...a, k] : a.filter((x) => x !== k),
              );
            }}
          >
            <summary>
              <Titulo className="guia-titulo">
                <Inline texto={t.titulo} />
              </Titulo>
            </summary>
            <div className="guia-parte-cuerpo">
              {t.cuerpo.map((b, j) => (
                <Bloque key={j} b={b} conTitulo etiquetaPasos={etiquetaPasos} Titulo={Titulo} />
              ))}
            </div>
          </details>
        ),
      )}
    </>
  );
}
