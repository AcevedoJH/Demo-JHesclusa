/** Users: owner only (the route is protected by the panel frame; the real server, on each request). */
import { Usuarios } from "@/componentes/administracion/Usuarios";

export default function PaginaUsuarios() {
  return <Usuarios />;
}
