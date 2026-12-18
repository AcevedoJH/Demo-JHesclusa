/**
 * A person's avatar: the predesigned drawing they chose or, if they chose none (or the id no longer exists), a circle
 * with their initials. Decorative: the name is always written beside it, hence `aria-hidden`.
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
        {/* The brand's own image (public/avatares): the Next optimiser is not needed. */}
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
      // Content from a closed list (see `svgAvatar`): it never comes from the person.
      dangerouslySetInnerHTML={{ __html: dibujo }}
    />
  );
}
