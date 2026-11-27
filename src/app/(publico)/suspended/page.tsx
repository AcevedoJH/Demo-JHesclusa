/** Cuenta suspendida temporalmente. useSearchParams exige un «Suspense» alrededor. */
import { Suspense } from "react";
import { CuentaSuspendida } from "@/componentes/pantallas/CuentaSuspendida";

export default function PaginaSuspendida() {
  return (
    <Suspense>
      <CuentaSuspendida />
    </Suspense>
  );
}
