/** Diseño de las pantallas del panel: todas comparten el marco con barra lateral y exigen sesión. */
import { Suspense, type ReactNode } from "react";
import { PanelLayout } from "@/componentes/estructura/PanelLayout";

/**
 * El marco lee la ruta actual (`usePathname`). En las pantallas con un parámetro en la dirección
 * (`/servers/<id>`) esa ruta solo se conoce al recibir la petición, así que Next exige un `Suspense` por encima:
 * mientras llega, se ve un «cargando» sencillo. Las demás pantallas se prerrenderizan igual que siempre.
 */
export default function DisenoPanel({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <p className="muted" role="status" style={{ padding: 24 }}>
          …
        </p>
      }
    >
      <PanelLayout>{children}</PanelLayout>
    </Suspense>
  );
}
