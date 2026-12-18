"use client";

/**
 * Home page (`/`): the first thing any visitor sees. Header, hero, how it works,
 * what it includes, principles and closing. All the text comes from `contenido/sitio.ts` (ES/EN).
 */
import Link from "next/link";
import { useRef } from "react";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import {
  FondoVivo,
  OndaLuz,
  OrbitaServicios,
  ProgresoHoja,
  useRevelar,
} from "@/componentes/sitio/AdornosPortada";
import { BotonAccesibilidad } from "@/componentes/sitio/BotonAccesibilidad";
import { CabeceraSitio } from "@/componentes/sitio/CabeceraSitio";
import { DiagramaFlujo } from "@/componentes/sitio/DiagramaFlujo";
import {
  useHojaFijada,
  usePilaTarjetas,
  useRecordarPosicion,
} from "@/componentes/sitio/EfectosScroll";
import { ESQUEMA_PROTECCION, ETIQUETAS_PORTADA as P } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";
import { seguirLinterna } from "@/componentes/sitio/linterna";

/** Small link inside a card to its tutorial (the whole card is NOT clickable). */
function MasInfo({ slug }: { slug: string }) {
  const { idioma: i } = usePreferencias();
  return (
    <p className="sitio-mas">
      <Link href={`/aprender/${slug}`}>{i === "es" ? "Más información" : "More information"}</Link>
    </p>
  );
}

export function Portada() {
  const { idioma: i } = usePreferencias();
  const { sesion } = useSesion();
  const autenticado = sesion.estado === "autenticado";
  const es = i === "es";
  // Home-page decorations: cards appearing on scroll and light bar on the roadmap.
  const principal = useRef<HTMLElement>(null);
  const lineaHoja = useRef<HTMLOListElement>(null);
  useRevelar(principal);
  // Scroll effects on mobile only: "What it includes" as a stack of cards and "Roadmap" with the section pinned.
  const seccionPila = useRef<HTMLElement>(null);
  const seccionHoja = useRef<HTMLElement>(null);
  usePilaTarjetas(seccionPila, i);
  useHojaFijada(seccionHoja, i);
  useRecordarPosicion();
  return (
    <div className="sitio portada" onPointerMove={seguirLinterna}>
      <FondoVivo />
      <CabeceraSitio />
      <main id="contenido" tabIndex={-1} ref={principal}>
        <section className="sitio-heroe" aria-labelledby="heroe-titulo">
          <p className="sitio-etiqueta">{P.estado[i]}</p>
          <h1 id="heroe-titulo">{P.titulo[i]}</h1>
          <p className="sitio-lead">{P.subtitulo[i]}</p>
          <div className="sitio-acciones">
            <Link href={autenticado ? "/inbox" : "/login"} className="btn primary lg">
              {autenticado
                ? i === "es"
                  ? "Ir al panel"
                  : "Go to the panel"
                : i === "es"
                  ? "Iniciar sesión"
                  : "Sign in"}
            </Link>
            <Link href="/#como-funciona" className="btn lg">
              {P.pasosTitulo[i]}
            </Link>
          </div>
          <DiagramaFlujo
            titulo={i === "es" ? "Flujo de una acción" : "Flow of an action"}
            descripcion={
              i === "es"
                ? "Tu agente de IA usa un servidor MCP, que propone la acción a JHesclusa. Tú la revisas, la editas, la programas y la apruebas. Solo entonces el servidor MCP la envía al servicio de destino: hoy Instagram; correo electrónico y más servicios, próximamente."
                : "Your AI agent uses an MCP server, which proposes the action to JHesclusa. You review, edit, schedule and approve it. Only then does the MCP server send it to the target service: today Instagram; email and more services, coming soon."
            }
            agente={i === "es" ? "Tu agente de IA" : "Your AI agent"}
            servidor={i === "es" ? "Servidor MCP" : "MCP server"}
            panel="JHesclusa"
            panelDetalle={
              i === "es"
                ? "Revisas, editas, programas y apruebas"
                : "Review, edit, schedule, approve"
            }
            propone={i === "es" ? "propone" : "proposes"}
            aprobado={i === "es" ? "aprobado" : "approved"}
            servicios={P.servicios.map((x) => ({
              nombre: x.nombre[i],
              pronto: x.pronto ? (i === "es" ? "Próximamente" : "Coming soon") : "",
              detalle: "detalle" in x ? x.detalle[i] : "",
            }))}
            pie={
              i === "es"
                ? "Sin tu aprobación, no sale nada"
                : "Without your approval, nothing goes out"
            }
            aprobadoPorTi={es ? "✓ aprobado por ti" : "✓ approved by you"}
          />
          {/* Link to the protection diagram (concepts only), right below the flow diagram. */}
          <p className="sitio-esquema-enlace">
            <Link href="/docs/seguridad-y-privacidad" className="faq-mas">
              {ESQUEMA_PROTECCION.enlace[i]} →
            </Link>
          </p>
        </section>

        <section
          id="como-funciona"
          className="sitio-seccion portada-img-esclusa"
          aria-labelledby="pasos-titulo"
        >
          <h2 id="pasos-titulo">{P.pasosTitulo[i]}</h2>
          <ol className="sitio-pasos">
            {P.pasos.map((p) => (
              <li key={p.titulo.es}>
                <h3>{p.titulo[i]}</h3>
                <p>{p.texto[i]}</p>
                <MasInfo slug={p.tutorial} />
              </li>
            ))}
          </ol>
        </section>

        <OndaLuz />
        <section className="sitio-seccion" aria-labelledby="servicios-titulo">
          <h2 id="servicios-titulo">{P.serviciosTitulo[i]}</h2>
          <p>{P.serviciosTexto[i]}</p>
          <OrbitaServicios
            etiqueta={
              es
                ? "JHesclusa en el centro, conectado a tus servidores MCP, Instagram y los avisos al móvil; correo y más servicios, próximamente."
                : "JHesclusa at the centre, connected to your MCP servers, Instagram and phone notices; email and more services coming soon."
            }
            nombreCentro="JHesclusa"
            servicios={[
              {
                nombre: es ? "Tus servidores MCP" : "Your MCP servers",
                detalle: "",
                pronto: false,
              },
              { nombre: "Instagram", detalle: "", pronto: false },
              {
                nombre: es ? "Avisos al móvil" : "Phone notices",
                detalle: "Telegram / ntfy",
                pronto: false,
              },
              {
                nombre: es ? "Correo electrónico" : "Email",
                detalle: es ? "Próximamente" : "Coming soon",
                pronto: true,
              },
              {
                nombre: es ? "Más servicios" : "More services",
                detalle: es ? "Próximamente" : "Coming soon",
                pronto: true,
              },
            ]}
          />
        </section>

        {/*
         *           "What it includes". On mobile the cards form a stack (usePilaTarjetas): the section is pinned and the light wave
         *           enters with it into the "scene" to stay in view. On desktop `pila-pista` and `pila-escena` do nothing
         *           (display: contents) and the result is the usual one: wave, title and grid.
         */}
        <section
          className="sitio-seccion sitio-pila"
          aria-labelledby="funciones-titulo"
          ref={seccionPila}
        >
          <div className="pila-pista">
            <div className="pila-escena">
              <OndaLuz />
              <h2 id="funciones-titulo">{P.funcionesTitulo[i]}</h2>
              <ul className="sitio-rejilla">
                {P.funciones.map((f) => (
                  <li key={f.titulo.es}>
                    <h3>{f.titulo[i]}</h3>
                    <p>{f.texto[i]}</p>
                    <MasInfo slug={f.tutorial} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <OndaLuz />
        <section
          id="hoja-de-ruta"
          className="sitio-seccion"
          aria-labelledby="hoja-titulo"
          ref={seccionHoja}
        >
          {/*
           *             On mobile the section is pinned and scrolling advances the cards (useHojaFijada); `hoja-pista` and `hoja-escena`
           *             do nothing on desktop (display: contents). The final note stays OUTSIDE the track.
           */}
          <div className="hoja-pista">
            <div className="hoja-escena">
              <h2 id="hoja-titulo">{P.hojaTitulo[i]}</h2>
              <p>{P.hojaIntro[i]}</p>
              {/*
               *                 Zigzag timeline: a "backbone" with a node per phase and the cards alternating
               *                 left/right. What is done is lit; what is in preparation, half; what is future, off.
               */}
              <div className="sitio-linea-marco">
                <ProgresoHoja linea={lineaHoja} />
                <span className="hoja-soga" aria-hidden="true" />
                <ol className="sitio-linea" ref={lineaHoja}>
                  {P.hoja.map((c) => (
                    <li key={c.id} className={`fase ${c.estado}`}>
                      <span className="nodo" aria-hidden="true" />
                      <article className="sitio-hoja-col">
                        <p className="sitio-hoja-estado">{P.hojaEstados[c.estado][i]}</p>
                        <h3>{c.titulo[i]}</h3>
                        <ul>
                          {c.items.map((it) => (
                            <li key={it.es}>{it[i]}</li>
                          ))}
                        </ul>
                      </article>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
          <p className="muted small">{P.hojaNota[i]}</p>
        </section>

        {/* No wave before "Principles": the shield already acts as a transition. */}
        <section className="sitio-seccion portada-img-escudo" aria-labelledby="confianza-titulo">
          <h2 id="confianza-titulo">{P.confianzaTitulo[i]}</h2>
          <ul className="sitio-principios">
            {P.confianza.map((c) => (
              <li key={c.es}>{c[i]}</li>
            ))}
          </ul>
          <p>
            <Link href="/docs/seguridad-y-privacidad">
              {i === "es"
                ? "Seguridad y privacidad, con detalle"
                : "Security and privacy, in detail"}
            </Link>
          </p>
        </section>

        <section className="sitio-seccion" aria-labelledby="sobre-titulo">
          <h2 id="sobre-titulo">{i === "es" ? "Quién está detrás" : "Who is behind it"}</h2>
          <p>
            {i === "es"
              ? "JHesclusa es un proyecto personal, gratuito y sin ánimo de lucro."
              : "JHesclusa is a personal, free, non-profit project."}{" "}
            <Link href="/about">{i === "es" ? "Sobre nosotros" : "About"}</Link>
          </p>
        </section>

        <OndaLuz />
        <section className="sitio-seccion sitio-fin portada-final" aria-labelledby="fin-titulo">
          <h2 id="fin-titulo">{P.finTitulo[i]}</h2>
          <p>{P.finTexto[i]}</p>
          <div className="sitio-acciones">
            <Link href={autenticado ? "/inbox" : "/login"} className="btn primary lg">
              {autenticado
                ? i === "es"
                  ? "Ir al panel"
                  : "Go to the panel"
                : i === "es"
                  ? "Iniciar sesión"
                  : "Sign in"}
            </Link>
            <Link href="/docs" className="btn lg">
              {i === "es" ? "Documentación" : "Documentation"}
            </Link>
          </div>
        </section>
      </main>
      <PieLegal />
      {/* Accessibility by hand (size, contrast, animations), also without a session. */}
      <BotonAccesibilidad />
    </div>
  );
}
