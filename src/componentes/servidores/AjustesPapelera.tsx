"use client";

/**
 * Ajuste de la papelera: cuántos días se conserva una publicación en ella antes de eliminarse para
 * siempre (7, 14, 30, 60 o 90; por defecto 30; sin «nunca», RGPD art. 5.1.e). Se guarda al elegir.
 * El borrado automático lo ejecuta el servidor (doc 26, MCP-07); aquí solo se elige el plazo.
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
  // null = todavía cargando (el selector queda desactivado hasta saber el valor guardado).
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
