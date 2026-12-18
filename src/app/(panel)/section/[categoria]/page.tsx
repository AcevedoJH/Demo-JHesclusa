/**
 * Section of a server category: `/section/correo`, `/section/calendario`…
 * ("Social networks" has its own screen, the inbox, at `/inbox`.)
 */
import { Suspense } from "react";
import { PaginaSeccion } from "@/componentes/servidores/PaginaSeccion";

/** The category arrives as a promise: it is awaited inside a `Suspense`, as in `/servers/<id>`. */
async function Contenido({ params }: { params: Promise<{ categoria: string }> }) {
  const { categoria } = await params;
  return <PaginaSeccion categoria={categoria} />;
}

export default function PaginaDeUnaSeccion({ params }: { params: Promise<{ categoria: string }> }) {
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}
