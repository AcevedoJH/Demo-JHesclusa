import path from "node:path";
// Configuración de Next.js. Es un archivo .mjs (y no .ts) a propósito: así `next start` en producción
// no necesita TypeScript instalado (la imagen de Docker solo lleva las dependencias de producción).

const produccion = process.env.NODE_ENV === "production";

/**
 * Política de seguridad de contenido (CSP). Qué permite y por qué:
 *  - `script-src 'self' 'unsafe-inline'`: Next inyecta scripts en línea para arrancar y hidratar, y el layout lleva un
 *    pequeño script de tema/idioma. (Quitar `unsafe-inline` exigiría nonces por petición, incompatibles con las
 *    páginas en caché de `cacheComponents`.) En desarrollo también `unsafe-eval` (recarga en caliente).
 *  - reCAPTCHA (formularios de contacto y denuncias): scripts y marcos de google.com/recaptcha y gstatic.com/recaptcha.
 *  - `img-src https:` y `media-src https:`: las publicaciones apuntan a imágenes y vídeos públicos de cualquier https.
 *  - Todo lo demás, solo de nosotros: `connect-src 'self'` (la API y los avisos en vivo son del mismo origen; más el Worker
 *    de formularios si `NEXT_PUBLIC_FORMS_URL` está puesta),
 *    `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` y `frame-ancestors 'none'` (nadie puede incrustar el
 *    panel en un marco: anti-«clickjacking»).
 */
// El Worker de formularios (doc 43) es otro origen: el navegador le envía contacto y denuncias y le pide la clave de sitio.
const origenFormularios = (() => {
  try {
    return process.env.NEXT_PUBLIC_FORMS_URL
      ? new URL(process.env.NEXT_PUBLIC_FORMS_URL).origin
      : "";
  } catch {
    return "";
  }
})();
const RECAPTCHA_SCRIPT = "https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/";
export const politicaCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${produccion ? "" : " 'unsafe-eval'"} ${RECAPTCHA_SCRIPT}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://www.google.com/recaptcha/${origenFormularios ? ` ${origenFormularios}` : ""}`,
  "frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** Cabeceras de seguridad de TODAS las respuestas (el túnel de Cloudflare añade las suyas, estas no estorban). */
export const cabecerasSeguridad = [
  { key: "Content-Security-Policy", value: politicaCsp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  // HSTS solo en producción (en local, sobre http, no tiene sentido y puede molestar).
  ...(produccion
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

// Public demo (see `src/configuracion/demo.ts`): the administration screens are replaced AT BUILD TIME, so their code is
// not part of what is published. The files stay in the repository; a normal build uses them as always.
const demoPublica = process.env.NEXT_PUBLIC_DEMO_PUBLICA === "1";
const sustituciones = Object.fromEntries(
  ["Denuncias", "Invitaciones", "Moderacion", "Usuarios"].map((nombre) => [
    `@/componentes/administracion/${nombre}`,
    "./src/componentes/demo/SoloAdministradores.tsx",
  ]),
);

// Static export of the public demo (`npm run build:estatica`): it is built from a temporary folder inside the project,
// so Turbopack is told that the root (where `node_modules` is) is the folder above.
const estatica = process.env.NEXT_PUBLIC_DEMO_ESTATICA === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(demoPublica
    ? {
        turbopack: {
          resolveAlias: sustituciones,
          ...(estatica ? { root: path.join(import.meta.dirname, "..") } : {}),
        },
      }
    : {}),
  // A static export has no server: it admits neither partial prerendering nor headers (they go in `_headers`).
  ...(estatica ? { output: "export" } : { cacheComponents: true, partialPrefetching: true }),
  // El servidor no presume de tecnología (menos información para quien busca versiones vulnerables).
  poweredByHeader: false,
  // PGlite (the demo database) carries WebAssembly files: it must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  ...(estatica
    ? {}
    : {
        async headers() {
          return [{ source: "/:path*", headers: cabecerasSeguridad }];
        },
      }),
};

export default nextConfig;
