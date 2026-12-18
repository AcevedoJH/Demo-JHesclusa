/** Sign-up by invitation. useSearchParams requires a "Suspense" around it (Next.js rule). */
import { Suspense } from "react";
import { Registro } from "@/componentes/pantallas/Registro";

export default function PaginaRegistro() {
  return (
    <Suspense>
      <Registro />
    </Suspense>
  );
}
