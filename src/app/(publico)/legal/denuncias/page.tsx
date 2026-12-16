/** Canal público de denuncias de terceros (DSA art. 16; doc 11 §8). No exige iniciar sesión. */
import type { Metadata } from "next";
import { PaginaDenuncias } from "@/componentes/estructura/PaginaDenuncias";

// Título y descripción propios (antes heredaban los del panel MCP). Las dos lenguas, porque la lengua se elige en el navegador.
export const metadata: Metadata = {
  title: "Notificar contenido ilícito · Report illegal content · JHesclusa",
  description:
    "Formulario público para notificar contenido que creas ilícito en JHesclusa, sin necesidad de cuenta. Public form to report content you believe is illegal on JHesclusa, no account needed.",
};

export default function Pagina() {
  return <PaginaDenuncias />;
}
