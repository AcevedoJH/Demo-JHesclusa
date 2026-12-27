/** OAuth consent screen: the person decides whether an application (ChatGPT…) may connect to their server. */
import type { Metadata } from "next";
import { Consentimiento } from "@/componentes/pantallas/Consentimiento";

// A procedural screen: it makes no sense for a search engine to index it.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PaginaConsentimiento() {
  return <Consentimiento />;
}
