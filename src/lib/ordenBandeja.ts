/**
 * Orden de la lista de la bandeja. Funciones puras (reciben «ahora» y los datos), fáciles de probar.
 *
 * «auto» pone arriba lo más urgente: en «Pendientes» y «En cola», la publicación cuya hora llega antes
 * (las que ya pasaron de hora, todavía antes); en el resto de pestañas, la más reciente. La persona puede
 * fijar otro orden por fecha de publicación o de entrada. No se ordena por nombre: no aporta nada.
 */
import type { ClaveTexto } from "@/i18n/es";
import { ORDENES_BANDEJA, type OrdenBandeja, type Publicacion } from "@/datos/tipos";

export const ORDENES = ORDENES_BANDEJA;
export type { OrdenBandeja };

/** Texto de cada orden (lo usan la lista de la bandeja y Preferencias → Bandeja). */
export const CLAVE_ORDEN = {
  auto: "sortAuto",
  publish_asc: "sortPubAsc",
  publish_desc: "sortPubDesc",
  created_desc: "sortNewDesc",
  created_asc: "sortNewAsc",
} as const satisfies Record<OrdenBandeja, ClaveTexto>;
export type OrdenConcreto = Exclude<OrdenBandeja, "auto">;

const CLAVE_ALMACEN = "jah-orden-bandeja";
const DIA = 24 * 3_600_000;

/** Orden que se aplica de verdad: el elegido o, en «auto», el que corresponde a la pestaña. */
export function ordenEfectivo(orden: OrdenBandeja, filtro: string): OrdenConcreto {
  if (orden !== "auto") return orden;
  return filtro === "pending_approval" || filtro === "pending" ? "publish_asc" : "publish_desc";
}

/** Copia ordenada. Desempata por fecha de entrada y por id para que el orden sea estable. */
export function ordenar(publicaciones: Publicacion[], orden: OrdenConcreto): Publicacion[] {
  const clave = (p: Publicacion) =>
    Date.parse(orden.startsWith("publish") ? p.publicarEn : p.creadaEn);
  const sentido = orden.endsWith("_asc") ? 1 : -1;
  return [...publicaciones].sort(
    (a, b) =>
      sentido * (clave(a) - clave(b)) ||
      Date.parse(b.creadaEn) - Date.parse(a.creadaEn) ||
      a.id.localeCompare(b.id),
  );
}

/** Aviso de urgencia de una publicación que aún no se ha publicado: ya pasó su hora o falta menos de 24 h. */
export function urgencia(p: Publicacion, ahora: number): "vencida" | "pronto" | null {
  if (p.enPapelera || (p.estado !== "pending_approval" && p.estado !== "pending")) return null;
  const falta = Date.parse(p.publicarEn) - ahora;
  if (Number.isNaN(falta)) return null;
  return falta < 0 ? "vencida" : falta < DIA ? "pronto" : null;
}

/** Orden recordado en este navegador (por defecto, «auto»). Tolera que el almacenamiento falle. */
export function leerOrden(): OrdenBandeja {
  try {
    const v = localStorage.getItem(CLAVE_ALMACEN);
    return (ORDENES as readonly string[]).includes(v ?? "") ? (v as OrdenBandeja) : "auto";
  } catch {
    return "auto";
  }
}

export function guardarOrden(orden: OrdenBandeja): void {
  try {
    localStorage.setItem(CLAVE_ALMACEN, orden);
  } catch {
    /* sin almacenamiento: el orden vale solo para esta visita */
  }
}
