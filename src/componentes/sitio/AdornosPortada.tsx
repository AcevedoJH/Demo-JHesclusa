"use client";

/**
 * Visual decorations of the home page: they give the dark background some life without touching the content.
 * Everything is decorative (aria-hidden), except the services orbit, which has its accessible name. They are made with own SVG and
 * CSS, without libraries or external resources. If the person or the system asks for less motion
 * (`prefers-reduced-motion` or the "Reduce animations" setting), the CSS leaves everything still (see `app.css`,
 * "Live home page" block).
 *
 * Pieces:
 *  - `FondoVivo`        (P1) three light spots moving very slowly and a dot grid, fixed behind.
 *  - `OndaLuz`          (P3) separator between sections: two thin curves with a flash running along them.
 *  - `OrbitaServicios`  (P4) JHesclusa (the robot avatar) in the centre and the services in orbit.
 *  - `useRevelar`       (P5) cards appear gently on entering the screen.
 *  - `ProgresoHoja`     (P6) the roadmap's line fills with light as you scroll down.
 */
import { useEffect, useId, useRef, type RefObject } from "react";
import { moverDestelloSvg } from "@/componentes/sitio/linterna";

/** P1 · Fixed layer behind the whole home page. */
export function FondoVivo() {
  return (
    <div className="portada-fondo" aria-hidden="true">
      <span className="aurora a1" />
      <span className="aurora a2" />
      <span className="aurora a3" />
      <span className="rejilla" />
    </div>
  );
}

/** P3 · Light wave between sections. Each wave carries its own gradient (unique id with `useId`). */
export function OndaLuz() {
  const id = `onda-${useId().replace(/:/g, "")}`;
  const d1 = "M0 30 C 120 5, 240 55, 360 30 S 600 5, 720 30 S 960 55, 1080 30";
  const d2 = "M0 34 C 140 55, 260 10, 400 34 S 640 55, 760 30 S 980 10, 1080 36";
  return (
    <svg
      className="portada-onda"
      viewBox="0 0 1080 60"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop offset="0" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset=".25" stopColor="#3b82f6" />
          <stop offset=".75" stopColor="#9b6bff" />
          <stop offset="1" stopColor="#9b6bff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="base" d={d1} stroke={`url(#${id})`} />
      <path className="base" d={d2} stroke={`url(#${id})`} />
      <path className="pulso" d={d1} stroke={`url(#${id})`} />
      <path className="pulso b" d={d2} stroke={`url(#${id})`} />
    </svg>
  );
}

interface ServicioOrbita {
  nombre: string;
  /** Second line (e.g. "Telegram" or "Coming soon"); empty if none. */
  detalle: string;
  /** `true` if it does not exist yet: dashed border and no animated flow. */
  pronto: boolean;
}

/**
 * P4 · Services orbit. The boxes are placed on an ellipse (fixed angles, in degrees: 270 = top).
 * Particles travel the orbits with `animateMotion` (SVG); the "rays" towards the centre are drawn
 * dashed and the CSS makes them flow. The centre is JHesclusa's robot avatar (`/avatares/jh2.webp`).
 */
export function OrbitaServicios(p: {
  etiqueta: string;
  servicios: ServicioOrbita[];
  nombreCentro: string;
}) {
  const cx = 280;
  const cy = 180;
  const rx = 210;
  const ry = 128;
  const angulos = [270, 205, 335, 145, 35];
  const uid = useId().replace(/:/g, "");
  const recorte = `recorte-${uid}`;
  // Flashlight: a gradient that follows the mouse; each card and the central circle carry on top a
  // `.destello` with that fill, visible only with `:hover` (like the hero's diagram).
  const luz = `luz-${uid}`;
  const elipse = `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
  const interior = `M${cx - 130} ${cy} a130 78 0 1 1 260 0 a130 78 0 1 1 -260 0`;
  const sitio = (i: number) => {
    const r = ((angulos[i] ?? 0) * Math.PI) / 180;
    return { x: cx + rx * Math.cos(r), y: cy + ry * Math.sin(r) };
  };
  const servicios = p.servicios.slice(0, angulos.length);
  return (
    <svg
      className="portada-orbita"
      viewBox="0 0 560 360"
      role="img"
      aria-label={p.etiqueta}
      onPointerMove={(e) => moverDestelloSvg(e, luz)}
    >
      <defs>
        <radialGradient id={luz} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="110">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.6" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <clipPath id={recorte}>
          <circle cx={cx} cy={cy} r="52" />
        </clipPath>
      </defs>
      <g aria-hidden="true">
        <path className="anillo" d={elipse} />
        <path className="anillo b" d={interior} />
        {servicios.map((s, i) => {
          const { x, y } = sitio(i);
          return (
            <line
              key={`rayo-${s.nombre}`}
              className={`rayo${s.pronto ? " pronto" : ""}`}
              x1={x}
              y1={y}
              x2={cx}
              y2={cy}
            />
          );
        })}
        <circle className="particula" r="4">
          <animateMotion dur="14s" repeatCount="indefinite" path={elipse} />
        </circle>
        <circle className="particula v" r="3.5">
          <animateMotion dur="14s" begin="-7s" repeatCount="indefinite" path={elipse} />
        </circle>
        <circle className="particula" r="3">
          <animateMotion
            dur="9s"
            repeatCount="indefinite"
            path={interior}
            keyPoints="1;0"
            keyTimes="0;1"
            calcMode="linear"
          />
        </circle>
        <g className="nucleo">
          <circle className="centro" cx={cx} cy={cy} r="56" />
          <image
            href="/avatares/jh2.webp"
            x={cx - 52}
            y={cy - 52}
            width="104"
            height="104"
            clipPath={`url(#${recorte})`}
          />
          <circle
            className="destello"
            cx={cx}
            cy={cy}
            r="56"
            fill={`url(#${luz})`}
            pointerEvents="none"
          />
        </g>
        {/* Outline in the background colour (CSS, `text.nombre`): the inner orbit passes behind the name without cutting it. */}
        <text className="nombre" x={cx} y={cy + 76}>
          {p.nombreCentro}
        </text>
        {servicios.map((s, i) => {
          const { x, y } = sitio(i);
          return (
            <g key={s.nombre} className={`servicio ${s.pronto ? "pronto" : "activo"}`}>
              <rect x={x - 72} y={y - 21} width="144" height="42" rx="10" />
              <rect
                className="destello"
                x={x - 72}
                y={y - 21}
                width="144"
                height="42"
                rx="10"
                fill={`url(#${luz})`}
                pointerEvents="none"
              />
              <text x={x} y={y + (s.detalle ? -2 : 5)}>
                {s.nombre}
              </text>
              {s.detalle && (
                <text className="sub" x={x} y={y + 13}>
                  {s.detalle}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/**
 * P5 · Appearing on scroll. It marks with `revelar` only the cards still OUTSIDE the screen (what is already
 * seen does not flicker) and removes the mark on entering. Without `IntersectionObserver` (old browsers, tests) it
 * does nothing: everything is seen from the start. With "less motion" neither: the CSS shows them without a transition.
 */
export function useRevelar(raiz: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const tarjetas = el.querySelectorAll<HTMLElement>(
      ".sitio-pasos > li, .sitio-rejilla > li, .sitio-linea > .fase, .sitio-principios",
    );
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("visible");
          observador.unobserve(e.target);
        }
      },
      { threshold: 0.15 },
    );
    tarjetas.forEach((t, i) => {
      if (t.getBoundingClientRect().top < window.innerHeight) return; // already visible: no effect
      t.classList.add("revelar");
      t.style.transitionDelay = `${(i % 3) * 90}ms`;
      observador.observe(t);
    });
    return () => observador.disconnect();
  }, [raiz]);
}

/**
 * P6 · Light bar over the roadmap's line: its height is how much of the line you have travelled (up to
 * 60 % of the window). It is a sibling of the list (not inside `<ol>`, which only admits `<li>`).
 */
export function ProgresoHoja({ linea }: { linea: RefObject<HTMLOListElement | null> }) {
  const barra = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const actualizar = () => {
      const l = linea.current;
      const b = barra.current;
      if (!l || !b) return;
      const r = l.getBoundingClientRect();
      const visto = Math.min(Math.max(window.innerHeight * 0.6 - r.top, 0), r.height);
      b.style.height = `${visto}px`;
    };
    actualizar();
    window.addEventListener("scroll", actualizar, { passive: true });
    window.addEventListener("resize", actualizar);
    return () => {
      window.removeEventListener("scroll", actualizar);
      window.removeEventListener("resize", actualizar);
    };
  }, [linea]);
  return <span ref={barra} className="portada-progreso" aria-hidden="true" />;
}
