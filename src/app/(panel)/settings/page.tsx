/** "Settings" is a menu group, not a screen: it leads to the first page ("My account"). */
import { redirect } from "next/navigation";

export default function PaginaAjustes() {
  redirect("/settings/account");
}
