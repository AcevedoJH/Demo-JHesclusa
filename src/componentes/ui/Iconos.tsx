/**
 * Iconos SVG propios (sin librería externa). Todos usan «currentColor»: toman el color
 * del texto que los rodea. Son decorativos (aria-hidden): el botón que los contiene
 * lleva su propia etiqueta para los lectores de pantalla.
 */
import type { SVGProps } from "react";

/** Propiedades comunes de todos los iconos. */
const base: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export const IconoSol = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const IconoLuna = () => (
  <svg {...base}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);

export const IconoSistema = () => (
  <svg {...base}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </svg>
);

export const IconoMenu = () => (
  <svg {...base}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

export const IconoAviso = () => (
  <svg {...base}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);

/** Campana del buzón de avisos (BE-9). */
export const IconoCampana = () => (
  <svg {...base}>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

/* ---- Iconos del menú lateral (se ven solos cuando el menú está colapsado) ---- */

export const IconoBandeja = () => (
  <svg {...base}>
    <path d="M22 12h-6l-2 3h-4l-2-3H2" />
    <path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z" />
  </svg>
);

export const IconoHistorial = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconoServidor = () => (
  <svg {...base}>
    <rect x="3" y="4" width="18" height="6" rx="1.5" />
    <rect x="3" y="14" width="18" height="6" rx="1.5" />
    <path d="M7 7h.01M7 17h.01" />
  </svg>
);

export const IconoCatalogo = () => (
  <svg {...base}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

export const IconoAjustes = () => (
  <svg {...base}>
    <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="8" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  </svg>
);

export const IconoCuenta = () => (
  <svg {...base}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

export const IconoAyuda = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
  </svg>
);

export const IconoUsuarios = () => (
  <svg {...base}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
  </svg>
);

export const IconoInvitar = () => (
  <svg {...base}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);

export const IconoModeracion = () => (
  <svg {...base}>
    <path d="M12 3 4 6v6c0 4.4 3.2 7.6 8 9 4.8-1.4 8-4.6 8-9V6z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

/** Doble flecha para colapsar o abrir el menú: apunta a la izquierda y se gira con CSS cuando está colapsado. */
export const IconoFlecha = () => (
  <svg {...base}>
    <path d="m12 6-6 6 6 6M19 6l-6 6 6 6" />
  </svg>
);

/** Aspa para cerrar (sustituye al símbolo ✕). */
export const IconoCerrar = () => (
  <svg {...base}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

/** Punta de flecha hacia abajo («v»): indica que algo se despliega; se gira al abrirse (ver .help-chevron). */
export const IconoDesplegar = () => (
  <svg {...base} className="help-chevron">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Flecha hacia la izquierda para volver (sustituye al símbolo ←). */
export const IconoVolver = () => (
  <svg {...base}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);

/** Llave (tokens y conexión). */
export const IconoLlave = () => (
  <svg {...base}>
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 9-9M16 7l3 3M14 9l2 2" />
  </svg>
);

/** Escudo (privacidad y datos). */
export const IconoEscudo = () => (
  <svg {...base}>
    <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" />
  </svg>
);

/** Punta de flecha sencilla (grupos plegables del menú); se gira al abrir con CSS. */
export const IconoChevron = () => (
  <svg {...base}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Como IconoChevron, para los desplegables y el selector de publicaciones; se gira al abrirse (ver .pk-chev). */
export const IconoChevronSelector = () => (
  <svg {...base} className="pk-chev">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Lápiz: marca lo que se puede editar. */
export const IconoLapiz = () => (
  <svg {...base} className="icono-lapiz">
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </svg>
);

/** Flechas hacia las esquinas: ampliar a pantalla completa. */
export const IconoAmpliar = () => (
  <svg {...base}>
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </svg>
);

/** Flechas hacia el centro: volver al tamaño normal. */
export const IconoReducir = () => (
  <svg {...base}>
    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
  </svg>
);

/** Ojo abierto: «mostrar la contraseña». */
export const IconoOjo = () => (
  <svg {...base}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/** Ojo tachado: «ocultar la contraseña». */
export const IconoOjoTachado = () => (
  <svg {...base}>
    <path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4.4-1" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </svg>
);
