/** Demo (provisional): public, asking for no data. */
import type { Metadata } from "next";
import { PaginaDemo } from "@/componentes/estructura/PaginaDemo";

export const metadata: Metadata = {
  title: "Demo en desarrollo · Demo in development · JHesclusa",
  description:
    "La demo de JHesclusa está en desarrollo y estará disponible próximamente. The JHesclusa demo is in development and will be available soon.",
};

export default function Pagina() {
  return <PaginaDemo />;
}
