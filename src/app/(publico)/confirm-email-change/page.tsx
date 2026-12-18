/** Link from the email to confirm the email change. useSearchParams requires a "Suspense" around it (Next.js rule). */
import { Suspense } from "react";
import { EnlaceCambioCorreo } from "@/componentes/pantallas/EnlaceCambioCorreo";

export default function Pagina() {
  return (
    <Suspense>
      <EnlaceCambioCorreo modo="confirmar" />
    </Suspense>
  );
}
