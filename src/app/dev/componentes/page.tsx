/**
 * Galería de componentes: página SOLO de desarrollo para ver todos los componentes
 * y compararlos con la maqueta (maqueta/componentes.html). En producción no existe (404).
 */
import { notFound } from "next/navigation";
import { Galeria } from "./Galeria";

export default function PaginaGaleria() {
  // «production» es el modo de la aplicación ya publicada: ahí esta página no debe verse.
  if (process.env.NODE_ENV === "production") notFound();
  return <Galeria />;
}
