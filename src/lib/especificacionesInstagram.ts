/**
 * Especificaciones de publicación de Instagram y política de JHesclusa (doc 34).
 *
 * JHesclusa envía las publicaciones a Instagram A SU HORA: si Instagram las rechaza, no se publican. Por eso
 * el panel no deja aprobar nada que Instagram no aceptaría. Aquí solo se puede comprobar lo que se ve sin
 * descargar el archivo (tipo y dirección del medio); el panel NO descarga medios (doc 02). El archivo real
 * (JPEG de verdad, peso, dimensiones, duración, códecs) lo inspecciona el servidor MCP al proponer (MCP-10).
 *
 * Los números vienen de la documentación oficial de Meta (leída el 2026-12-01, API v27.0). Las reglas de la
 * URL marcadas «propia» son más estrictas que Meta (que no documenta protocolo, redirecciones ni dominios).
 */
import type { TipoMedio } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";

/** Límites de texto [Meta]. */
export const MAX_MENCIONES = 20;

/** Límites de los archivos [Meta]; los usa el MCP al inspeccionar y la información legal. */
export const LIMITES_MEDIO = {
  foto: { pesoMaxMB: 8, aspectoMin: 0.8, aspectoMax: 1.91, anchoMin: 320, anchoMax: 1440 },
  reel: { pesoMaxMB: 300, duracionMinS: 3, duracionMaxS: 15 * 60, fpsMin: 23, fpsMax: 60 },
  story: { pesoMaxFotoMB: 8, pesoMaxVideoMB: 100, duracionMinS: 3, duracionMaxS: 60 },
  carrusel: { maxElementos: 20 },
  cuotaPublicaciones24h: 50,
} as const;

/** Extensiones directas aceptadas (propia: la dirección debe ser del archivo, no de una página). */
const EXT_FOTO = [".jpg", ".jpeg"];
const EXT_VIDEO = [".mp4", ".mov"];

/** Servicios de «compartir» que devuelven una página y no el archivo (Instagram no los descarga). */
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

/** Terminaciones de nombres que no son de internet público (se comprueban como «.local», etc.). */
const SUFIJOS_INTERNOS = ["local", "localhost", "internal", "lan", "home", "corp", "intranet"];

/** Un problema del medio: la clave del texto y sus variables. */
export interface ProblemaMedio {
  clave: ClaveTexto;
  variables?: Record<string, string>;
}

/** Cuenta las menciones (@usuario) de un texto. */
export function contarMenciones(texto: string): number {
  return (texto.match(/(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/gu) ?? []).length;
}

const esIp = (h: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":");

/** ¿El nombre de host o uno de sus padres está en la lista? */
const dentroDe = (host: string, lista: string[]) =>
  lista.some((d) => host === d || host.endsWith(`.${d}`));

/**
 * Comprueba si el medio (tipo y dirección) cumple lo que Instagram aceptará. Devuelve la lista de
 * problemas (vacía si todo es correcto). No es una garantía total: el archivo real lo revisa el MCP.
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

  // Archivo directo con la extensión que corresponde al tipo.
  const ruta = url.pathname.toLowerCase();
  const termina = (exts: string[]) => exts.some((e) => ruta.endsWith(e));
  if (tipo === "IMAGE" && !termina(EXT_FOTO)) problemas.push({ clave: "mediaErrExtImage" });
  else if (tipo === "REELS" && !termina(EXT_VIDEO)) problemas.push({ clave: "mediaErrExtVideo" });
  else if (tipo === "STORIES" && !termina([...EXT_FOTO, ...EXT_VIDEO]))
    problemas.push({ clave: "mediaErrExtStory" });
  return problemas;
}
