"use client";

/**
 * Preferences → General pause ("holiday mode"): a switch that stops EVERYTHING leaving the account.
 * While active nothing new is approved (the publication stays pending) and multipurpose servers are
 * paused in the MCP (nothing is deleted). An end date can be set ("until…", inclusive) and then it ends by itself.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Interruptor } from "@/componentes/ui/Interruptor";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import type { PreferenciasPausa } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";
import { fijarPausaGeneral, pausaGeneralActual, suscribirPausaGeneral } from "@/lib/pausaGeneral";
import { zonaActual } from "@/lib/zonaHoraria";

/** Today (YYYY-MM-DD) in the person's zone: the end date cannot be earlier. */
const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: zonaActual() });

export function AjustesPausa() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // The truth lives in `lib/pausaGeneral` (shared by the notice banner): so the banner's "Resume" also turns this off.
  const compartida = useSyncExternalStore(
    suscribirPausaGeneral,
    pausaGeneralActual,
    pausaGeneralActual,
  );
  const [cargada, setCargada] = useState(false);
  const pausa: PreferenciasPausa | null = cargada ? compartida : null;

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => {
        if (!activo) return;
        fijarPausaGeneral(a.pausa);
        setCargada(true);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function guardar(cambios: Partial<PreferenciasPausa>) {
    const anterior = pausaGeneralActual();
    fijarPausaGeneral({ ...anterior, ...cambios });
    try {
      const g = await datos.ajustes.guardar({ pausa: cambios });
      fijarPausaGeneral(g.pausa);
      avisar(t("avSetSaved"));
    } catch (err) {
      fijarPausaGeneral(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <h2>{t("pgTitle")}</h2>
      <p className="muted small">{t("pgDesc")}</p>
      <div className="cuenta-fila" style={{ margin: "10px 0" }}>
        <Interruptor
          activado={pausa?.activa ?? false}
          aria-label={t("pgSwitch")}
          disabled={pausa === null}
          onCambio={() => void guardar({ activa: !pausa?.activa })}
        />
        <Etiqueta estado={pausa?.activa ? "pending" : "online"}>
          {t(pausa?.activa ? "pgOn" : "pgOff")}
        </Etiqueta>
      </div>
      {pausa?.activa && (
        <div className="field field-corto">
          <label htmlFor="pausa-hasta">{t("pgUntilLbl")}</label>
          <input
            id="pausa-hasta"
            type="date"
            min={hoy()}
            value={pausa.hasta ?? ""}
            onChange={(e) => void guardar({ hasta: e.target.value === "" ? null : e.target.value })}
          />
          <p className="muted small">{t("pgUntilHint")}</p>
        </div>
      )}
      <p className="muted small">{t("pgScope")}</p>
    </Tarjeta>
  );
}
