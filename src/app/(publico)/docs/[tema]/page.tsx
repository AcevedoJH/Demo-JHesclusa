/** Una página de la documentación pública (doc 35). El tema llega como promesa. */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaginaDocumentacion } from "@/componentes/sitio/PaginaDocs";
import { DOCUMENTACION } from "@/contenido/sitio";

// Solo existen las páginas de la lista: cualquier otra dirección da nuestra página 404 (con enlaces a las zonas
// principales), no un mensaje suelto.
export function generateStaticParams() {
  return DOCUMENTACION.map((d) => ({ tema: d.slug }));
}

/**
 * La dirección se comprueba ANTES del Suspense: así una dirección que no existe responde con un 404 de verdad (y
 * muestra nuestra página 404), no con un 200 y un mensaje suelto.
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
