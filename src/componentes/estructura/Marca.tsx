/** Logotipo de la aplicación: el símbolo (archivo en /public) y el nombre. */
import Image from "next/image";

export function Marca() {
  return (
    <div className="brand">
      {/* alt vacío: es decorativo, el nombre ya está escrito al lado */}
      <Image className="brand-mark" src="/favicon.svg" alt="" width={30} height={30} unoptimized />
      <span>JAHesclusa</span>
    </div>
  );
}
