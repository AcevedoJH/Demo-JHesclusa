"use client";

/**
 * Preferencias → Pausa general («modo vacaciones», 2026-12-15): un interruptor que detiene TODO lo que sale de la cuenta.
 * Mientras está activa no se aprueba nada nuevo (la publicación se queda pendiente) y los servidores multiuso se
 * pausan en el MCP (nada se borra). Se puede poner una fecha de fin («hasta el…», inclusive) y entonces se acaba sola.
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

/** Hoy (AAAA-MM-DD) en la zona de la persona: la fecha de fin no puede ser anterior. */
const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: zonaActual() });

export function AjustesPausa() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // La verdad vive en `lib/pausaGeneral` (la comparte la franja de aviso): así «Reanudar» de la franja apaga también esto.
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
