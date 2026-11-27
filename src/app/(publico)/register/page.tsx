/** Registro por invitación. useSearchParams exige un «Suspense» alrededor (norma de Next.js). */
import { Suspense } from "react";
import { Registro } from "@/componentes/pantallas/Registro";

export default function PaginaRegistro() {
  return (
    <Suspense>
      <Registro />
    </Suspense>
  );
}
