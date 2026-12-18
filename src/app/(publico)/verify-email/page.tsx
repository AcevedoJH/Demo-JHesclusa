/** Email confirmation from the link. useSearchParams requires a "Suspense" around it (Next.js rule). */
import { Suspense } from "react";
import { VerificarCorreo } from "@/componentes/pantallas/VerificarCorreo";

export default function PaginaVerificarCorreo() {
  return (
    <Suspense>
      <VerificarCorreo />
    </Suspense>
  );
}
