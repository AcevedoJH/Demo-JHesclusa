/** Página de un servidor MCP (resumen y herramientas). */
import { Suspense } from "react";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";

/** El id llega como promesa: se espera dentro de un `Suspense` (la página no se puede prerrenderizar con datos de la petición). */
async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaginaServidor id={id} />;
}

export default function PaginaDeUnServidor({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}
