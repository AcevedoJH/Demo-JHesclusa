/** Old address ("My account and privacy"): it now lives in Settings → My account. */
import { redirect } from "next/navigation";

export default function PaginaCuentaAntigua() {
  redirect("/settings/account");
}
