/** Usuarios: solo el titular (la ruta la protege el marco del panel; el servidor real, en cada petición). */
import { Usuarios } from "@/componentes/administracion/Usuarios";

export default function PaginaUsuarios() {
  return <Usuarios />;
}
