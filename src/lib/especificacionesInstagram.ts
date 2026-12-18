/**
 * Instagram publishing specifications and JHesclusa's policy.
 *
 * JHesclusa sends publications to Instagram AT THEIR TIME: if Instagram rejects them, they are not published. That is why
 * the panel does not let anything be approved that Instagram would not accept. Here only what can be seen without
 * downloading the file can be checked (media type and address); the panel does NOT download media. The real file
 * (a genuine JPEG, weight, dimensions, duration, codecs) is inspected by the MCP server when proposing.
 *
 * The numbers come from Meta's official documentation (API v27.0). The URL rules
 * marked "own" are stricter than Meta's (which does not document protocol, redirects or domains).
 */
import type { TipoMedio } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";

/** Text limits [Meta]. */
export const MAX_MENCIONES = 20;

/** File limits [Meta]; the MCP uses them when inspecting and the legal information. */
export const LIMITES_MEDIO = {
  foto: { pesoMaxMB: 8, aspectoMin: 0.8, aspectoMax: 1.91, anchoMin: 320, anchoMax: 1440 },
  reel: { pesoMaxMB: 300, duracionMinS: 3, duracionMaxS: 15 * 60, fpsMin: 23, fpsMax: 60 },
  story: { pesoMaxFotoMB: 8, pesoMaxVideoMB: 100, duracionMinS: 3, duracionMaxS: 60 },
  carrusel: { maxElementos: 20 },
  cuotaPublicaciones24h: 50,
} as const;

/** Accepted direct extensions (own: the address must be the file's, not a page's). */
const EXT_FOTO = [".jpg", ".jpeg"];
const EXT_VIDEO = [".mp4", ".mov"];

/** "Share" services that return a page and not the file (Instagram does not download them). */
const HOSTS_COMPARTIR = [
  "drive.google.com",
  "docs.google.com",
  "dropbox.com",
  "onedrive.live.com",
  "1drv.ms",
  "sharepoint.com",
  "wetransfer.com",
  "we.tl",
  "mega.nz",
  "mega.io",
  "icloud.com",
  "box.com",
  "mediafire.com",
];

/** Name endings that are not public internet (checked like ".local", etc.). */
const SUFIJOS_INTERNOS = ["local", "localhost", "internal", "lan", "home", "corp", "intranet"];

/** A media problem: the text key and its variables. */
export interface ProblemaMedio {
  clave: ClaveTexto;
  variables?: Record<string, string>;
}

/** Counts the mentions (@user) of a text. */
export function contarMenciones(texto: string): number {
  return (texto.match(/(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/gu) ?? []).length;
}

const esIp = (h: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":");

/** Is the host name or one of its parents in the list? */
const dentroDe = (host: string, lista: string[]) =>
  lista.some((d) => host === d || host.endsWith(`.${d}`));

/**
 * Checks whether the media (type and address) meets what Instagram will accept. Returns the list of
 * problems (empty if all is correct). It is not a total guarantee: the real file is reviewed by the MCP.
 */
export function validarMedio(medio: { tipo: TipoMedio | string; url: string }): ProblemaMedio[] {
  const problemas: ProblemaMedio[] = [];
  const tipo = medio.tipo;
  if (tipo !== "IMAGE" && tipo !== "REELS" && tipo !== "STORIES") {
    problemas.push({ clave: "mediaErrType", variables: { tipo: String(tipo) } });
  }

  const cruda = medio.url;
  if (!/^[\x21-\x7E]+$/.test(cruda)) problemas.push({ clave: "mediaErrAscii" });
  let url: URL;
  try {
    url = new URL(cruda);
  } catch {
    problemas.push({ clave: "mediaErrUrl" });
    return problemas;
  }
  if (url.protocol !== "https:") problemas.push({ clave: "mediaErrHttps" });
  if (url.username !== "" || url.password !== "") problemas.push({ clave: "mediaErrCreds" });
  if (url.port !== "" && url.port !== "443") problemas.push({ clave: "mediaErrPort" });

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const esPublico =
    host.includes(".") && !esIp(host) && host !== "localhost" && !dentroDe(host, SUFIJOS_INTERNOS);
  if (!esPublico) problemas.push({ clave: "mediaErrPublic" });
  else if (dentroDe(host, HOSTS_COMPARTIR))
    problemas.push({ clave: "mediaErrShare", variables: { host } });

  // Direct file with the extension matching the type.
  const ruta = url.pathname.toLowerCase();
  const termina = (exts: string[]) => exts.some((e) => ruta.endsWith(e));
  if (tipo === "IMAGE" && !termina(EXT_FOTO)) problemas.push({ clave: "mediaErrExtImage" });
  else if (tipo === "REELS" && !termina(EXT_VIDEO)) problemas.push({ clave: "mediaErrExtVideo" });
  else if (tipo === "STORIES" && !termina([...EXT_FOTO, ...EXT_VIDEO]))
    problemas.push({ clave: "mediaErrExtStory" });
  return problemas;
}
