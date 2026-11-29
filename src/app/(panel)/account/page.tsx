/** Dirección antigua («Mi cuenta y privacidad»): ahora vive en Ajustes → Mi cuenta. */
import { redirect } from "next/navigation";

export default function PaginaCuentaAntigua() {
  redirect("/settings/account");
}
