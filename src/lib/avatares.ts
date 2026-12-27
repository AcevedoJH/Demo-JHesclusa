/**
 * Predesigned avatars. No photos are uploaded: each person chooses one from this closed list
 * (or keeps their initials). Only the id is stored (`user.avatar`), never an image or a gender datum:
 * the "feminine / masculine / mixed" groups are just drawing styles so everyone finds one to their liking.
 *
 * They are simple vector drawings (head, hair and shoulders) generated right here, without files: so they work the same in
 * the panel, in tests and in the mockup. To replace them with more elaborate ones it is enough to substitute `svgAvatar`
 * (same ids). The id list is also used by the server to validate what is saved.
 */

/**
 * Groups of the choice grid (by background tone, not by "type of person"): drawings with warm, cool or
 * soft backgrounds, and the avatars with JHesclusa's brand image (the robot). None of this is a datum about the person.
 */
export type GrupoAvatar = "calido" | "frio" | "suave" | "jh";

interface Ficha {
  id: string;
  grupo: Exclude<GrupoAvatar, "jh">;
  /** Background, skin, hair and clothes (hexadecimal colours). */
  fondo: string;
  piel: string;
  pelo: string;
  ropa: string;
  /** Hairstyle: long, short, curly, bun, chin-length bob or bald. */
  peinado: "largo" | "corto" | "rizado" | "mono" | "bob" | "calvo";
  barba?: boolean;
  gafas?: boolean;
}

const FICHAS: Ficha[] = [
  {
    id: "p01",
    grupo: "calido",
    fondo: "#fde2e4",
    piel: "#f5cfa8",
    pelo: "#5a3825",
    ropa: "#c9708a",
    peinado: "largo",
  },
  {
    id: "p02",
    grupo: "calido",
    fondo: "#fff1c9",
    piel: "#8d5a3b",
    pelo: "#14110f",
    ropa: "#d98c2b",
    peinado: "rizado",
  },
  {
    id: "p03",
    grupo: "calido",
    fondo: "#fce8d4",
    piel: "#f5d6bd",
    pelo: "#a8a8a8",
    ropa: "#b86a3a",
    peinado: "calvo",
    barba: true,
  },
  {
    id: "p04",
    grupo: "calido",
    fondo: "#fde0f0",
    piel: "#f7dcc4",
    pelo: "#d96ba0",
    ropa: "#8a4fb0",
    peinado: "rizado",
  },
  {
    id: "p05",
    grupo: "calido",
    fondo: "#ffe3d1",
    piel: "#e0a97c",
    pelo: "#6b3a1d",
    ropa: "#c4572f",
    peinado: "largo",
    gafas: true,
  },
  {
    id: "p06",
    grupo: "frio",
    fondo: "#dfe7fd",
    piel: "#f3d3b5",
    pelo: "#c2573a",
    ropa: "#5b6fb5",
    peinado: "bob",
    gafas: true,
  },
  {
    id: "p07",
    grupo: "frio",
    fondo: "#dbeafe",
    piel: "#f1c9a0",
    pelo: "#3a2a1d",
    ropa: "#3f6fb0",
    peinado: "corto",
  },
  {
    id: "p08",
    grupo: "frio",
    fondo: "#e5e0f7",
    piel: "#b9825b",
    pelo: "#1b1512",
    ropa: "#7a5bb0",
    peinado: "corto",
    barba: true,
  },
  {
    id: "p09",
    grupo: "frio",
    fondo: "#d9f2e3",
    piel: "#7a4d33",
    pelo: "#0f0d0c",
    ropa: "#2f8f5b",
    peinado: "rizado",
    gafas: true,
  },
  {
    id: "p10",
    grupo: "frio",
    fondo: "#d8f0f2",
    piel: "#9a6a47",
    pelo: "#3b2a8c",
    ropa: "#0e8a9a",
    peinado: "corto",
    gafas: true,
  },
  {
    id: "p11",
    grupo: "frio",
    fondo: "#d5ecfa",
    piel: "#fbd9c3",
    pelo: "#e7c15a",
    ropa: "#2f7fb5",
    peinado: "bob",
  },
  {
    id: "p12",
    grupo: "suave",
    fondo: "#e2ece9",
    piel: "#c68e63",
    pelo: "#1f1a17",
    ropa: "#4f8a8b",
    peinado: "mono",
  },
  {
    id: "p13",
    grupo: "suave",
    fondo: "#e8e8ef",
    piel: "#e8b98f",
    pelo: "#2b2b3a",
    ropa: "#6b7280",
    peinado: "bob",
  },
  {
    id: "p14",
    grupo: "suave",
    fondo: "#e9f5d3",
    piel: "#6d4530",
    pelo: "#1a1a1a",
    ropa: "#6a9a2a",
    peinado: "mono",
  },
  {
    id: "p15",
    grupo: "suave",
    fondo: "#eae6df",
    piel: "#f2cdb0",
    pelo: "#2d2d2d",
    ropa: "#7d6b57",
    peinado: "corto",
    barba: true,
  },
  {
    id: "p16",
    grupo: "suave",
    fondo: "#e3e9ef",
    piel: "#a8714a",
    pelo: "#3d2a1a",
    ropa: "#3a5a78",
    peinado: "mono",
  },
];

/**
 * Avatars with the brand image (the JHesclusa mascot); the files are in `public/avatares/`.
 * jh1–jh3: the first three; jh4–jh17: the mascot "family", each with its own colour and gesture.
 * Square 192 px images that the CSS crops into a circle.
 */
const IMAGENES = Array.from({ length: 17 }, (_, i) => `jh${i + 1}`);

export const AVATARES: { id: string; grupo: GrupoAvatar }[] = [
  ...FICHAS.map((f) => ({ id: f.id, grupo: f.grupo as GrupoAvatar })),
  ...IMAGENES.map((id) => ({ id, grupo: "jh" as GrupoAvatar })),
];
/** Valid ids (the server also uses them to validate). */
export const IDS_AVATAR: readonly string[] = AVATARES.map((a) => a.id);
export const esAvatarValido = (id: unknown): id is string =>
  typeof id === "string" && IDS_AVATAR.includes(id);

/** Address of a brand avatar's image, or `null` if it is a drawing (or does not exist). */
export function urlAvatar(id: string | null | undefined): string | null {
  return id && IMAGENES.includes(id) ? `/avatares/${id}.webp` : null;
}

/** Hair that goes BEHIND the head (long, bob, bun and curls). */
function peloDetras(f: Ficha): string {
  switch (f.peinado) {
    case "largo":
      return `<path d="M17 30c0-12 7-19 15-19s15 7 15 19v22H17z" fill="${f.pelo}"/>`;
    case "bob":
      return `<path d="M18 28c0-11 6-17 14-17s14 6 14 17v13H18z" fill="${f.pelo}"/>`;
    case "mono":
      return `<circle cx="32" cy="9" r="6" fill="${f.pelo}"/>`;
    case "rizado":
      return `<g fill="${f.pelo}"><circle cx="20" cy="22" r="7"/><circle cx="44" cy="22" r="7"/><circle cx="26" cy="14" r="8"/><circle cx="38" cy="14" r="8"/><circle cx="32" cy="12" r="8"/></g>`;
    default:
      return "";
  }
}

/** Hair that goes ABOVE the forehead (fringe or hair cap). */
function peloDelante(f: Ficha): string {
  if (f.peinado === "calvo") return "";
  return `<path d="M20 26c0-9 5-14 12-14s12 5 12 14c-4-4-8-5-12-5s-8 1-12 5z" fill="${f.pelo}"/>`;
}

/**
 * Returns the SVG drawing (as text) of avatar `id`, or `null` if it does not exist or is an image (`urlAvatar`). It is own content from a
 * closed list: it never includes anything coming from the person, so it is safe to paint as HTML.
 */
export function svgAvatar(id: string | null | undefined): string | null {
  const f = FICHAS.find((x) => x.id === id);
  if (!f) return null;
  const barba = f.barba
    ? `<path d="M23 34c0 9 4 14 9 14s9-5 9-14c-3 4-6 5-9 5s-6-1-9-5z" fill="${f.pelo}"/>`
    : "";
  const gafas = f.gafas
    ? `<g fill="none" stroke="#222" stroke-width="1.6"><circle cx="27" cy="31" r="4"/><circle cx="37" cy="31" r="4"/><path d="M31 31h2"/></g>`
    : "";
  const ojos = f.gafas
    ? ""
    : `<circle cx="27.5" cy="31" r="1.6" fill="#222"/><circle cx="36.5" cy="31" r="1.6" fill="#222"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%" focusable="false">` +
    `<rect width="64" height="64" fill="${f.fondo}"/>` +
    peloDetras(f) +
    `<path d="M10 64c0-12 9-19 22-19s22 7 22 19z" fill="${f.ropa}"/>` +
    `<rect x="28" y="40" width="8" height="8" rx="3" fill="${f.piel}"/>` +
    `<ellipse cx="32" cy="31" rx="12" ry="13.5" fill="${f.piel}"/>` +
    barba +
    peloDelante(f) +
    ojos +
    gafas +
    `<path d="M28 38.5c2.5 2 5.5 2 8 0" fill="none" stroke="#7a2e2e" stroke-width="1.6" stroke-linecap="round"/>` +
    `</svg>`
  );
}
