/** Confirmación del correo desde el enlace. useSearchParams exige un «Suspense» alrededor (norma de Next.js). */
import { Suspense } from "react";
import { VerificarCorreo } from "@/componentes/pantallas/VerificarCorreo";

export default function PaginaVerificarCorreo() {
  return (
    <Suspense>
      <VerificarCorreo />
    </Suspense>
  );
}
