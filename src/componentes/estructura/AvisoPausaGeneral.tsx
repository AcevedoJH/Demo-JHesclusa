"use client";

/**
 * Fixed banner while the general pause is on: it reminds that nothing is approved or published and lets it be
 * resumed with one click. It updates by itself when the Preferences card (or another tab of the app) changes the pause.
 */
import { useSyncExternalStore } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { useDatos } from "@/datos/fuente";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";
import { fijarPausaGeneral, pausaGeneralActual, suscribirPausaGeneral } from "@/lib/pausaGeneral";

export function AvisoPausaGeneral() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const pausa = useSyncExternalStore(suscribirPausaGeneral, pausaGeneralActual, pausaGeneralActual);
  if (!pausa.activa) return null;

  async function reanudar() {
    try {
      const g = await datos.ajustes.guardar({ pausa: { activa: false } });
      fijarPausaGeneral(g.pausa);
      avisar(t("pgResumed"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Alerta tipo="warn" data-testid="aviso-pausa-general" style={{ marginBottom: 16 }}>
      {pausa.hasta ? t("pgBannerUntil", { fecha: pausa.hasta }) : t("pgBanner")}{" "}
      <Boton pequeno variante="primary" onClick={() => void reanudar()}>
        {t("pgResume")}
      </Boton>
    </Alerta>
  );
}
