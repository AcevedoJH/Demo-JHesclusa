/**
 * Sección de una categoría de servidor (BE-8, ADR-029/030): `/section/correo`, `/section/calendario`…
 * («Redes sociales» tiene su propia pantalla, la bandeja, en `/inbox`.)
 */
import { Suspense } from "react";
import { PaginaSeccion } from "@/componentes/servidores/PaginaSeccion";

/** La categoría llega como promesa: se espera dentro de un `Suspense`, igual que en `/servers/<id>`. */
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
