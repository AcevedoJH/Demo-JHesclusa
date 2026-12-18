"use client";

/**
 * Trash setting: how many days a publication is kept in it before being deleted for
 * good (7, 14, 30, 60 or 90; default 30; no "never", GDPR art. 5.1.e). It is stored on choosing.
 * The automatic deletion is run by the server; here only the period is chosen.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { claveDeError } from "@/i18n/errores";
import { useDatos } from "@/datos/fuente";
import { DIAS_PAPELERA, type DiasPapelera } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";

export function AjustesPapelera() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = still loading (the selector stays disabled until the stored value is known).
  const [dias, setDias] = useState<DiasPapelera | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setDias(a.diasPapelera))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function cambiar(valor: string) {
    const nuevo = Number(valor) as DiasPapelera;
    const anterior = dias;
    setDias(nuevo);
    try {
      const guardado = await datos.ajustes.guardar({ diasPapelera: nuevo });
      setDias(guardado.diasPapelera);
      avisar(t("trashSetSaved"));
    } catch (err) {
      setDias(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Tarjeta relleno>
      <h2>{t("trashSetTitle")}</h2>
      <p className="muted small">{t("trashSetDesc")}</p>
      <div className="field field-corto">
        <label htmlFor="dias-papelera">{t("trashSetLbl")}</label>
        <select
          id="dias-papelera"
          value={dias ?? ""}
          disabled={dias === null}
          onChange={(e) => void cambiar(e.target.value)}
        >
          {DIAS_PAPELERA.map((n) => (
            <option key={n} value={n}>
              {t("trashDays", { n })}
            </option>
          ))}
        </select>
      </div>
    </Tarjeta>
  );
}
