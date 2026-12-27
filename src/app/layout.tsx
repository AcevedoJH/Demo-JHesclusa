/**
 * Root layout: the "frame" wrapping all pages.
 * Here the global styles, the startup script (theme without flicker)
 * and the language, theme and notice providers are loaded.
 */
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BannerDemo } from "@/componentes/estructura/BannerDemo";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { URL_PUBLICA } from "@/configuracion/sitio";
import { SCRIPT_ARRANQUE } from "@/lib/preferencias";
import { COLOR_MARCA } from "./manifest";
// Order matters: first the design values, then the components and finally the structure.
import "@/estilos/tokens.css";
import "@/estilos/componentes.css";
import "@/estilos/app.css";

const TITULO = "JHesclusa · Tu agente propone. Tú decides.";
const DESCRIPCION =
  "Un panel para conectar a tu agente de IA con tus herramientas mediante servidores MCP, con aprobación humana antes de que se publique o se envíe nada.";

export const metadata: Metadata = {
  // With `metadataBase` the relative paths below become full addresses (previews
  // in WhatsApp, Telegram, Facebook, LinkedIn… require the image's absolute address).
  metadataBase: new URL(URL_PUBLICA),
  title: "JHesclusa",
  description: "Panel de control de servidores MCP con aprobación humana",
  // Tab icon and, for iPhone/iPad ("Add to Home Screen"), the app's own icon and app mode.
  icons: { icon: "/favicon.svg", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "JHesclusa", statusBarStyle: "default" },
  // Preview when sharing the link (Open Graph): 1200×630 image (`public/og/portada.jpg`), with no text that
  // expires (nothing like "beta" or dates) so it is always valid.
  openGraph: {
    type: "website",
    siteName: "JHesclusa",
    url: "/",
    title: TITULO,
    description: DESCRIPCION,
    locale: "es_ES",
    images: [
      {
        url: "/og/portada.jpg",
        width: 1200,
        height: 630,
        alt: "Logotipo de JHesclusa: un robot sonriente con una tarjeta de publicación aprobada y el lema «Tu agente propone. Tú decides.»",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITULO,
    description: DESCRIPCION,
    images: ["/og/portada.jpg"],
  },
};

/** Colour of the browser / system bar on mobile (the brand blue). */
export const viewport: Viewport = { themeColor: COLOR_MARCA };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the startup script changes lang and data-theme before
    // React loads; this is intended and avoids a false warning.
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_ARRANQUE }} />
        {/* Without JavaScript there would be no way to show the page: it is left visible. */}
        <noscript>
          <style>{"html:not([data-listo]) body { visibility: visible !important; }"}</style>
        </noscript>
      </head>
      <body>
        <Proveedores>
          {children}
          <BannerDemo />
        </Proveedores>
      </body>
    </html>
  );
}
