/**
 * Component gallery: a development-ONLY page to see all the components
 * and compare them with the mockup. It does not exist in production (404).
 */
import { notFound } from "next/navigation";
import { Galeria } from "./Galeria";

export default function PaginaGaleria() {
  // "production" is the mode of the already published application: this page must not be visible there.
  if (process.env.NODE_ENV === "production") notFound();
  return <Galeria />;
}
