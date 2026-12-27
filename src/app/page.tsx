/** The root ("/") is the public home page. The real sign-in is at "/login". */
import { redirect } from "next/navigation";
import { Portada } from "@/componentes/sitio/Portada";
import { DEMO_PUBLICA } from "@/configuracion/demo";

export default function Inicio() {
  // Public demo: the visitor comes from the real site and wants to try the panel, not to read the home page again.
  if (DEMO_PUBLICA) redirect("/login");
  return <Portada />;
}
