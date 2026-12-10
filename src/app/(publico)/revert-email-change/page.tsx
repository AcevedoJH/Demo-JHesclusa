/** Enlace del correo para revert el cambio de correo. useSearchParams exige un «Suspense» alrededor (norma de Next.js). */
import { Suspense } from "react";
import { EnlaceCambioCorreo } from "@/componentes/pantallas/EnlaceCambioCorreo";

export default function Pagina() {
  return (
    <Suspense>
      <EnlaceCambioCorreo modo="revertir" />
    </Suspense>
  );
}
