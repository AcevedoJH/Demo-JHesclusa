/**
 * Diseño raíz: el «marco» que envuelve todas las páginas.
 * Aquí se cargan los estilos globales, el script de arranque (tema sin parpadeo)
 * y los proveedores de idioma, tema y avisos.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { SCRIPT_ARRANQUE } from "@/lib/preferencias";
// Orden importante: primero los valores de diseño, luego los componentes y por último la estructura.
import "@/estilos/tokens.css";
import "@/estilos/componentes.css";
import "@/estilos/app.css";

export const metadata: Metadata = {
  title: "JAHesclusa",
  description: "Panel de control de servidores MCP con aprobación humana",
  icons: { icon: "/favicon.svg" },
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
        <Proveedores>{children}</Proveedores>
      </body>
    </html>
  );
}
