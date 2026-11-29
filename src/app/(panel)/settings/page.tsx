/** «Ajustes» es un grupo del menú, no una pantalla: lleva a la primera página («Mi cuenta»). */
import { redirect } from "next/navigation";

export default function PaginaAjustes() {
  redirect("/settings/account");
}
