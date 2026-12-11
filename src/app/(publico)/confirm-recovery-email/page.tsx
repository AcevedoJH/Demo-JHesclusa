/** Enlace del correo para confirmar el correo de recuperación. useSearchParams exige un «Suspense» alrededor (norma de Next.js). */
import { Suspense } from "react";
import { EnlaceCambioCorreo } from "@/componentes/pantallas/EnlaceCambioCorreo";

export default function Pagina() {
  return (
    <Suspense>
      <EnlaceCambioCorreo modo="recuperacion" />
    </Suspense>
  );
}
