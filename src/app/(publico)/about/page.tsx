/** About us: public (with or without a session). */
import type { Metadata } from "next";
import { PaginaSobreNosotros } from "@/componentes/estructura/PaginaSobreNosotros";

export const metadata: Metadata = {
  title: "Sobre nosotros · About · JHesclusa",
  description:
    "Quién hay detrás de JHesclusa, por qué existe y qué pretende. Who is behind JHesclusa, why it exists and what it aims to be.",
};

export default function Pagina() {
  return <PaginaSobreNosotros />;
}
