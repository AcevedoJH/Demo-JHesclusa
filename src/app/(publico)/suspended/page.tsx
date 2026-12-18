/** Temporarily suspended account. useSearchParams requires a "Suspense" around it. */
import { Suspense } from "react";
import { CuentaSuspendida } from "@/componentes/pantallas/CuentaSuspendida";

export default function PaginaSuspendida() {
  return (
    <Suspense>
      <CuentaSuspendida />
    </Suspense>
  );
}
