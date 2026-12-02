/**
 * Validación de la URL de un servidor MCP externo (BE-6 paso 6.1).
 * Solo https, sin credenciales, sin IP literales, sin nombres internos.
 */
import { lookup } from "node:dns/promises";
import { esDireccionPublica, pareceIp } from "./direccionesIp";

export type CodigoDestino =
  | "url_invalida"
  | "esquema_no_permitido"
  | "credenciales_en_url"
  | "ip_literal"
  | "host_interno"
  | "puerto_no_permitido"
  | "url_demasiado_larga"
  | "dns_no_resuelve"
  | "direccion_no_publica"
  | "host_bloqueado"
  | "redireccion_no_permitida"
  | "respuesta_demasiado_grande"
  | "tiempo_agotado";

export class ErrorDestino extends Error {
  constructor(
    public readonly code: CodigoDestino,
    mensaje?: string,
  ) {
    super(mensaje ?? code);
    this.name = "ErrorDestino";
  }
}

export const PUERTOS_PERMITIDOS = [443, 8443] as const;
export const MAX_LONGITUD_URL = 2048;
const SUFIJOS_INTERNOS = [
  ".local",
  ".localhost",
  ".internal",
  ".lan",
  ".home",
  ".corp",
  ".intranet",
  ".arpa",
];

export interface UrlExterna {
  url: URL;
  host: string;
  puerto: number;
  /** Forma canónica estable (sin fragmento, host en minúsculas). */
  canonica: string;
}

export function validarUrlExterna(
  texto: string,
  opciones: { puertosPermitidos?: readonly number[] } = {},
): UrlExterna {
  const puertos = opciones.puertosPermitidos ?? PUERTOS_PERMITIDOS;
  if (typeof texto !== "string" || texto.length === 0) throw new ErrorDestino("url_invalida");
  if (texto.length > MAX_LONGITUD_URL) throw new ErrorDestino("url_demasiado_larga");
  if (/[\u0000- \u007f]/.test(texto.trim()) || /\\/.test(texto))
    throw new ErrorDestino("url_invalida");
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    throw new ErrorDestino("url_invalida");
  }
  if (url.protocol !== "https:") throw new ErrorDestino("esquema_no_permitido");
  if (url.username !== "" || url.password !== "") throw new ErrorDestino("credenciales_en_url");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "") throw new ErrorDestino("url_invalida");
  if (pareceIp(host)) throw new ErrorDestino("ip_literal");
  if (
    !host.includes(".") ||
    host === "localhost" ||
    SUFIJOS_INTERNOS.some((s) => host.endsWith(s))
  ) {
    throw new ErrorDestino("host_interno");
  }
  const puerto = url.port === "" ? 443 : Number(url.port);
  if (!puertos.includes(puerto)) throw new ErrorDestino("puerto_no_permitido");
  url.hash = "";
  url.hostname = host;
  return { url, host, puerto, canonica: url.toString() };
}

export type Resolutor = (host: string) => Promise<Array<{ address: string; family: number }>>;

export const resolutorDns: Resolutor = (host) => lookup(host, { all: true, verbatim: true });

/** Resuelve el host y exige que TODAS las direcciones sean públicas. */
export async function resolverDestino(
  host: string,
  resolutor: Resolutor = resolutorDns,
  esPublica: (ip: string) => boolean = esDireccionPublica,
): Promise<Array<{ address: string; family: number }>> {
  let dirs: Array<{ address: string; family: number }>;
  try {
    dirs = await resolutor(host);
  } catch {
    throw new ErrorDestino("dns_no_resuelve");
  }
  if (dirs.length === 0) throw new ErrorDestino("dns_no_resuelve");
  if (!dirs.every((d) => esPublica(d.address))) throw new ErrorDestino("direccion_no_publica");
  return dirs;
}
