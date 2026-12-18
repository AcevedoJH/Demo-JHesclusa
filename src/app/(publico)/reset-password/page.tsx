/** Choose the new password from the email link. useSearchParams requires a "Suspense" around it (Next.js rule). */
import { Suspense } from "react";
import { RestablecerClave } from "@/componentes/pantallas/RestablecerClave";

export default function PaginaRestablecerClave() {
  return (
    <Suspense>
      <RestablecerClave />
    </Suspense>
  );
}
