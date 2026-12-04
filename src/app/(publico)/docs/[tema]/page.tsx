/** Una página de la documentación pública (doc 35). El tema llega como promesa. */
import { Suspense } from "react";
import { PaginaDocumentacion } from "@/componentes/sitio/PaginaDocs";

async function Contenido({ params }: { params: Promise<{ tema: string }> }) {
  const { tema } = await params;
  return <PaginaDocumentacion slug={tema} />;
}

export default function Pagina({ params }: { params: Promise<{ tema: string }> }) {
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}
