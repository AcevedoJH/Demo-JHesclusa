"use client";

/**
 * Ajuste «Idioma de las notificaciones»: en qué idioma recibe la persona los correos del panel. Sin elegir, los
 * correos que pide desde la pantalla salen en el idioma que ve en ese momento y los avisos del sistema, en
 * castellano. Se guarda al elegir.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { claveDeError } from "@/i18n/errores";
import { useDatos } from "@/datos/fuente";
import { useTexto } from "@/i18n/proveedor";

type Valor = "" | "es" | "en";

export function AjustesIdiomaNotificaciones() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = todavía cargando (el selector queda desactivado hasta saber el valor guardado).
  const [valor, setValor] = useState<Valor | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setValor(a.idiomaNotificaciones ?? ""))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function cambiar(nuevo: Valor) {
    const anterior = valor;
    setValor(nuevo);
    try {
      const g = await datos.ajustes.guardar({ idiomaNotificaciones: nuevo === "" ? null : nuevo });
      setValor(g.idiomaNotificaciones ?? "");
      avisar(t("notifLangSaved"));
    } catch (err) {
      setValor(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Tarjeta relleno>
      <h2>{t("notifLangTitle")}</h2>
      <p className="muted small">{t("notifLangDesc")}</p>
      <div className="field field-corto">
        <label htmlFor="idioma-notificaciones">{t("notifLangLbl")}</label>
        <select
          id="idioma-notificaciones"
          value={valor ?? ""}
          disabled={valor === null}
          onChange={(e) => void cambiar(e.target.value as Valor)}
        >
          <option value="">{t("notifLangAuto")}</option>
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
      </div>
    </Tarjeta>
  );
}
