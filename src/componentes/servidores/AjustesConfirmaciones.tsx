"use client";

/**
 * "Second confirmation" preferences: the person chooses before which actions the app asks
 * for confirmation (revoking a token, revoking an invitation, sending to the trash). Here the ones they
 * disabled with "Do not show this window again" are re-enabled. It is stored on ticking. Actions that cannot
 * be undone do not appear: they always ask for confirmation.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { CLAVES_CONFIRMACION, type ClaveConfirmacion, type Confirmaciones } from "@/datos/tipos";

/** Text of each option (the order is the screen's). */
const OPCIONES: Record<ClaveConfirmacion, ClaveTexto> = {
  revocarToken: "confOptToken",
  revocarInvitacion: "confOptInvitation",
  enviarAPapelera: "confOptTrash",
  desconectarServidor: "confOptDisconnect",
};

export function AjustesConfirmaciones() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = still loading (the checkboxes stay disabled until what is stored is known).
  const [conf, setConf] = useState<Confirmaciones | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setConf(a.confirmaciones))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function cambiar(clave: ClaveConfirmacion, pedir: boolean) {
    const anterior = conf;
    setConf((c) => (c ? { ...c, [clave]: pedir } : c));
    try {
      const guardado = await datos.ajustes.guardar({ confirmaciones: { [clave]: pedir } });
      setConf(guardado.confirmaciones);
      avisar(t("confSaved"));
    } catch (err) {
      setConf(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Tarjeta relleno>
      <h2>{t("confSetTitle")}</h2>
      <p className="muted small">{t("confSetDesc")}</p>
      <div className="form">
        {CLAVES_CONFIRMACION.map((clave) => (
          <Casilla
            key={clave}
            checked={conf?.[clave] ?? true}
            disabled={conf === null}
            onChange={(e) => void cambiar(clave, e.target.checked)}
          >
            {t(OPCIONES[clave])}
          </Casilla>
        ))}
      </div>
    </Tarjeta>
  );
}
