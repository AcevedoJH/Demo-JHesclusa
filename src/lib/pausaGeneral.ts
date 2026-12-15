/**
 * Pausa general («modo vacaciones»): estado de módulo con suscripción, como `inactividad.ts`. `PanelLayout` lo carga al
 * entrar y la tarjeta de Preferencias y el aviso superior lo cambian; así todos se enteran sin pasar por un contexto.
 */
import type { PreferenciasPausa } from "@/datos/tipos";

let actual: PreferenciasPausa = { activa: false, hasta: null };
const oyentes = new Set<() => void>();

export function fijarPausaGeneral(nueva: PreferenciasPausa): void {
  if (nueva.activa === actual.activa && nueva.hasta === actual.hasta) return;
  actual = { ...nueva };
  oyentes.forEach((f) => f());
}
export const pausaGeneralActual = (): PreferenciasPausa => actual;
export function suscribirPausaGeneral(f: () => void): () => void {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
