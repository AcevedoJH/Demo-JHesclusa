/**
 * Diseño raíz: el «marco» que envuelve todas las páginas.
 * Aquí se cargan los estilos globales, el script de arranque (tema sin parpadeo)
 * y los proveedores de idioma, tema y avisos.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BannerDemo } from "@/componentes/estructura/BannerDemo";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { URL_PUBLICA } from "@/configuracion/sitio";
import { SCRIPT_ARRANQUE } from "@/lib/preferencias";
// Orden importante: primero los valores de diseño, luego los componentes y por último la estructura.
import "@/estilos/tokens.css";
import "@/estilos/componentes.css";
import "@/estilos/app.css";

const TITULO = "JHesclusa · Tu agente propone. Tú decides.";
const DESCRIPCION =
  "Un panel para conectar a tu agente de IA con tus herramientas mediante servidores MCP, con aprobación humana antes de que se publique o se envíe nada.";

export const metadata: Metadata = {
  // Con `metadataBase` las rutas relativas de abajo se convierten en direcciones completas (las vistas previas
  // de WhatsApp, Telegram, Facebook, LinkedIn… exigen la dirección absoluta de la imagen).
  metadataBase: new URL(URL_PUBLICA),
  title: "JHesclusa",
  description: "Panel de control de servidores MCP con aprobación humana",
  icons: { icon: "/favicon.svg" },
  // Vista previa al compartir el enlace (Open Graph): imagen 1200×630 (`public/og/portada.jpg`), sin texto que
  // caduque (nada de «beta» ni fechas) para que valga siempre.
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: el script de arranque cambia lang y data-theme antes de que
    // React cargue; es intencionado y evita un aviso falso.
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_ARRANQUE }} />
        {/* Sin JavaScript no habría forma de mostrar la página: se deja visible. */}
        <noscript>
          <style>{"html:not([data-listo]) body { visibility: visible !important; }"}</style>
        </noscript>
      </head>
      <body>
        <BannerDemo />
        <Proveedores>{children}</Proveedores>
      </body>
    </html>
  );
}
