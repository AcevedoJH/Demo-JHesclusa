/** Link from the email to confirm the recovery email. useSearchParams requires a "Suspense" around it (Next.js rule). */
import { Suspense } from "react";
import { EnlaceCambioCorreo } from "@/componentes/pantallas/EnlaceCambioCorreo";

export default function Pagina() {
  return (
    <Suspense>
      <EnlaceCambioCorreo modo="recuperacion" />
    </Suspense>
  );
}
