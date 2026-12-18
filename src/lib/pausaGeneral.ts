/**
 * General pause ("holiday mode"): module state with subscription, like `inactividad.ts`. `PanelLayout` loads it on
 * entering and the Preferences card and the top notice change it; this way all find out without going through a context.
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
