/** Layout of the panel screens: they all share the frame with a sidebar and require a session. */
import { Suspense, type ReactNode } from "react";
import { PanelLayout } from "@/componentes/estructura/PanelLayout";

/**
 * The frame reads the current route (`usePathname`). On screens with a parameter in the address
 * (`/servers/<id>`) that route is only known when the request arrives, so Next requires a `Suspense` above:
 * while it arrives, a simple "loading" is shown. The other screens are prerendered as always.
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
