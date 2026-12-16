/** Un tutorial público (doc 35). El tema llega como promesa. */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaginaTutorial } from "@/componentes/sitio/PaginaDocs";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { TUTORIALES_PUBLICOS } from "@/contenido/sitio";

// Solo existen los tutoriales públicos de la lista: cualquier otra dirección da nuestra página 404.
const idsTutoriales = () =>
  TUTORIALES_PUBLICOS.filter((id) => ARTICULOS_AYUDA.some((a) => a.id === id && !a.requiere));
export function generateStaticParams() {
  return idsTutoriales().map((id) => ({ tema: id }));
}

/**
 * La dirección se comprueba ANTES del Suspense: así una dirección que no existe responde con un 404 de verdad (y
 * muestra nuestra página 404), no con un 200 y un mensaje suelto.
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
