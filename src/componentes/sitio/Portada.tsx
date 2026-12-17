"use client";

/**
 * Portada (`/`, doc 35): lo primero que ve cualquier visitante. Cabecera, héroe, cómo funciona,
 * qué incluye, principios y cierre. Todo el texto sale de `contenido/sitio.ts` (ES/EN).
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
import { ESQUEMA_PROTECCION, ETIQUETAS_PORTADA as P } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";

/**
 * Destello que sigue al ratón: al mover el puntero sobre una tarjeta, guardamos su posición relativa en las
 * variables CSS `--mx` y `--my`; el CSS (`.sitio-pasos li::after`, etc.) pinta un resplandor en ese punto.
 * Se delega en el contenedor para no poner un manejador en cada tarjeta.
 */
function seguirRaton(e: React.PointerEvent<HTMLElement>) {
  const tarjeta = (e.target as HTMLElement).closest<HTMLElement>(
    ".sitio-pasos li, .sitio-rejilla li, .sitio-hoja-col, .sitio-esquema-enlace a",
  );
  if (!tarjeta) return;
  const r = tarjeta.getBoundingClientRect();
  tarjeta.style.setProperty("--mx", `${e.clientX - r.left}px`);
  tarjeta.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/** Enlace pequeño dentro de una tarjeta hacia su tutorial (la tarjeta entera NO es clicable). */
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
  // Adornos de la portada (2026-12-17): aparición de tarjetas al bajar y barra de luz en la hoja de ruta.
  const principal = useRef<HTMLElement>(null);
  const lineaHoja = useRef<HTMLOListElement>(null);
  useRevelar(principal);
  return (
    <div className="sitio portada" onPointerMove={seguirRaton}>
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
          {/* Enlace al esquema de protección (solo conceptos), justo debajo del esquema del flujo. */}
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

        <OndaLuz />
        <section className="sitio-seccion" aria-labelledby="funciones-titulo">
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
        </section>

        <OndaLuz />
        <section id="hoja-de-ruta" className="sitio-seccion" aria-labelledby="hoja-titulo">
          <h2 id="hoja-titulo">{P.hojaTitulo[i]}</h2>
          <p>{P.hojaIntro[i]}</p>
          {/*
            Línea de tiempo en zigzag: una «columna vertebral» con un nodo por fase y las tarjetas alternando
            izquierda/derecha. Lo hecho está encendido; lo que está en preparación, a medias; lo futuro, apagado.
          */}
          <div className="sitio-linea-marco">
            <ProgresoHoja linea={lineaHoja} />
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
          <p className="muted small">{P.hojaNota[i]}</p>
        </section>

        {/* Sin onda antes de «Principios»: el escudo ya hace de transición (decisión del titular, 17/12). */}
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
      {/* Accesibilidad a mano (tamaño, contraste, animaciones), también sin sesión (2026-12-17). */}
      <BotonAccesibilidad />
    </div>
  );
}
