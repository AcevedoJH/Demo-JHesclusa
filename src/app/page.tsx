/** La raíz («/») lleva al acceso. Cuando exista la sesión, irá a la bandeja si ya hay una abierta. */
import { redirect } from "next/navigation";

export default function Inicio() {
  redirect("/login");
}
