/** Moderación: el titular y los administradores con el permiso de moderar (lo comprueba el marco del panel y, en cada petición, el servidor). */
import { Moderacion } from "@/componentes/administracion/Moderacion";

export default function PaginaModeracion() {
  return <Moderacion />;
}
