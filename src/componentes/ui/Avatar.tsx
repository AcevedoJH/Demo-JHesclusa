/**
 * Avatar de una persona: el dibujo prediseñado que eligió o, si no eligió ninguno (o el id ya no existe), un círculo
 * con sus iniciales. Decorativo: el nombre siempre va escrito al lado, por eso `aria-hidden`.
 */
import { svgAvatar, urlAvatar } from "@/lib/avatares";
import { iniciales } from "@/lib/iniciales";

export function Avatar({
  nombre,
  avatar,
  grande = false,
  ...resto
}: {
  nombre: string;
  avatar?: string | null;
  grande?: boolean;
  "data-testid"?: string;
}) {
  const dibujo = svgAvatar(avatar);
  const imagen = urlAvatar(avatar);
  const clases = `avatar${grande ? " avatar-grande" : ""}`;
  if (imagen !== null)
    return (
      <div className={`${clases} avatar-dibujo`} aria-hidden="true" {...resto}>
        {/* Imagen propia de marca (public/avatares): no hace falta el optimizador de Next. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imagen} alt="" width="100%" height="100%" />
      </div>
    );
  if (dibujo === null)
    return (
      <div className={clases} aria-hidden="true" {...resto}>
        {iniciales(nombre)}
      </div>
    );
  return (
    <div
      className={`${clases} avatar-dibujo`}
      aria-hidden="true"
      {...resto}
      // Contenido propio de una lista cerrada (ver `svgAvatar`): nunca viene de la persona.
      dangerouslySetInnerHTML={{ __html: dibujo }}
    />
  );
}
