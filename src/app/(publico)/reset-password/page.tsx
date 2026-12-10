/** Elegir la contraseña nueva desde el enlace del correo. useSearchParams exige un «Suspense» alrededor (norma de Next.js). */
import { Suspense } from "react";
import { RestablecerClave } from "@/componentes/pantallas/RestablecerClave";

export default function PaginaRestablecerClave() {
  return (
    <Suspense>
      <RestablecerClave />
    </Suspense>
  );
}
