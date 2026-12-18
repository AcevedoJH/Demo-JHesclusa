/**
 * Order of the inbox list. Pure functions (they receive "now" and the data), easy to test.
 *
 * "auto" puts the most urgent on top: in "Pending" and "Queued", the publication whose time comes first
 * (those already past their time, earlier still); in the other tabs, the most recent. The person can
 * set another order by publication date or arrival date. It is not sorted by name: that adds nothing.
 */
import type { ClaveTexto } from "@/i18n/es";
import { ORDENES_BANDEJA, type OrdenBandeja, type Publicacion } from "@/datos/tipos";

export const ORDENES = ORDENES_BANDEJA;
export type { OrdenBandeja };

/** Text of each order (used by the inbox list and Preferences → Inbox). */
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

/** Order really applied: the chosen one or, in "auto", the one that suits the tab. */
export function ordenEfectivo(orden: OrdenBandeja, filtro: string): OrdenConcreto {
  if (orden !== "auto") return orden;
  return filtro === "pending_approval" || filtro === "pending" ? "publish_asc" : "publish_desc";
}

/** Sorted copy. Ties are broken by arrival date and by id so the order is stable. */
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

/** Urgency notice of a publication not yet published: its time has passed or less than 24 h remain. */
export function urgencia(p: Publicacion, ahora: number): "vencida" | "pronto" | null {
  if (p.enPapelera || (p.estado !== "pending_approval" && p.estado !== "pending")) return null;
  const falta = Date.parse(p.publicarEn) - ahora;
  if (Number.isNaN(falta)) return null;
  return falta < 0 ? "vencida" : falta < DIA ? "pronto" : null;
}

/** Order remembered in this browser (default "auto"). It tolerates storage failing. */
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
    /* no storage: the order holds only for this visit */
  }
}
