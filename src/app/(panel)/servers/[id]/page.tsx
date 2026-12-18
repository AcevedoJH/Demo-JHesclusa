/** Page of an MCP server (summary and tools). */
import { Suspense } from "react";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";

/** The id arrives as a promise: it is awaited inside a `Suspense` (the page cannot be prerendered with request data). */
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
