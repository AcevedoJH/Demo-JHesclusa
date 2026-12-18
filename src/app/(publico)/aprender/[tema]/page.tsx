/** A public tutorial. The topic arrives as a promise. */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaginaTutorial } from "@/componentes/sitio/PaginaDocs";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { TUTORIALES_PUBLICOS } from "@/contenido/sitio";

// Only the public tutorials on the list exist: any other address gives our 404 page.
const idsTutoriales = () =>
  TUTORIALES_PUBLICOS.filter((id) => ARTICULOS_AYUDA.some((a) => a.id === id && !a.requiere));
export function generateStaticParams() {
  return idsTutoriales().map((id) => ({ tema: id }));
}

/**
 * The address is checked BEFORE the Suspense: so an address that does not exist answers with a real 404 (and
 * shows our 404 page), not a 200 and a loose message.
 */
export default async function Pagina({ params }: { params: Promise<{ tema: string }> }) {
  const { tema } = await params;
  if (!idsTutoriales().includes(tema)) notFound();
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <PaginaTutorial slug={tema} />
    </Suspense>
  );
}
