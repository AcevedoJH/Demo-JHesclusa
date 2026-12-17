"use client";

/**
 * Adornos visuales de la portada (doc 35, 2026-12-17): le dan algo de vida al fondo oscuro sin tocar el contenido.
 * Todo es decorativo (aria-hidden), salvo la órbita de servicios, que tiene su nombre accesible. Se hace con SVG y
 * CSS propios, sin bibliotecas ni recursos externos. Si la persona o el sistema piden menos movimiento
 * (`prefers-reduced-motion` o el ajuste «Reducir animaciones»), el CSS lo deja todo quieto (ver `app.css`,
 * bloque «Portada viva»).
 *
 * Piezas:
 *  - `FondoVivo`        (P1) tres manchas de luz que se mueven muy despacio y una rejilla de puntos, fijas detrás.
 *  - `OndaLuz`          (P3) separador entre secciones: dos curvas finas con un destello que las recorre.
 *  - `OrbitaServicios`  (P4) JHesclusa (el avatar robot) en el centro y los servicios en órbita.
 *  - `useRevelar`       (P5) las tarjetas aparecen suavemente al entrar en pantalla.
 *  - `ProgresoHoja`     (P6) la línea de la hoja de ruta se rellena de luz según bajas.
 */
import { useEffect, useId, useRef, type RefObject } from "react";
import { moverDestelloSvg } from "@/componentes/sitio/linterna";

/** P1 · Capa fija detrás de toda la portada. */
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

/** P3 · Onda de luz entre secciones. Cada onda lleva su propio degradado (id único con `useId`). */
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
  /** Segunda línea (p. ej. «Telegram» o «Próximamente»); vacía si no hay. */
  detalle: string;
  /** `true` si aún no existe: borde discontinuo y sin flujo animado. */
  pronto: boolean;
}

/**
 * P4 · Órbita de servicios. Las cajas se colocan sobre una elipse (ángulos fijos, en grados: 270 = arriba).
 * Las partículas recorren las órbitas con `animateMotion` (SVG); los «rayos» hacia el centro se dibujan
 * discontinuos y el CSS los hace fluir. El centro es el avatar robot de JHesclusa (`/avatares/jh2.webp`).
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
  // Linterna (17/12): un degradado que sigue al ratón; cada tarjeta y el círculo central llevan encima un
  // `.destello` con ese relleno, visible solo con `:hover` (igual que el esquema del héroe).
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
        {/* Contorno del color del fondo (CSS, `text.nombre`): la órbita interior pasa por detrás del nombre sin cortarlo. */}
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
 * P5 · Aparición al bajar. Marca con `revelar` solo las tarjetas que aún están FUERA de la pantalla (lo que ya se
 * ve no parpadea) y les quita la marca al entrar. Sin `IntersectionObserver` (navegadores viejos, pruebas) no
 * hace nada: todo se ve desde el principio. Con «menos movimiento» tampoco: el CSS las muestra sin transición.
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
      if (t.getBoundingClientRect().top < window.innerHeight) return; // ya visible: sin efecto
      t.classList.add("revelar");
      t.style.transitionDelay = `${(i % 3) * 90}ms`;
      observador.observe(t);
    });
    return () => observador.disconnect();
  }, [raiz]);
}

/**
 * P6 · Barra de luz sobre la línea de la hoja de ruta: su altura es lo que llevas recorrido de la línea (hasta
 * el 60 % de la ventana). Va como hermana de la lista (no dentro de `<ol>`, que solo admite `<li>`).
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
