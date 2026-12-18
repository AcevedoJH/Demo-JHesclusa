/** Public channel for third-party reports (DSA art. 16). It does not require signing in. */
import type { Metadata } from "next";
import { PaginaDenuncias } from "@/componentes/estructura/PaginaDenuncias";

// Own title and description (before they inherited the MCP panel's). Both languages, because the language is chosen in the browser.
export const metadata: Metadata = {
  title: "Notificar contenido ilícito · Report illegal content · JHesclusa",
  description:
    "Formulario público para notificar contenido que creas ilícito en JHesclusa, sin necesidad de cuenta. Public form to report content you believe is illegal on JHesclusa, no account needed.",
};

export default function Pagina() {
  return <PaginaDenuncias />;
}
