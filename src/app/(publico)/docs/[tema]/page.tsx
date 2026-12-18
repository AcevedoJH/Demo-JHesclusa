/** A page of the public documentation. The topic arrives as a promise. */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaginaDocumentacion } from "@/componentes/sitio/PaginaDocs";
import { DOCUMENTACION } from "@/contenido/sitio";

// Only the pages on the list exist: any other address gives our 404 page (with links to the main
// areas), not a loose message.
export function generateStaticParams() {
  return DOCUMENTACION.map((d) => ({ tema: d.slug }));
}

/**
 * The address is checked BEFORE the Suspense: so an address that does not exist answers with a real 404 (and
 * shows our 404 page), not a 200 and a loose message.
 */
export default async function Pagina({ params }: { params: Promise<{ tema: string }> }) {
  const { tema } = await params;
  if (!DOCUMENTACION.some((d) => d.slug === tema)) notFound();
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <PaginaDocumentacion slug={tema} />
    </Suspense>
  );
}
