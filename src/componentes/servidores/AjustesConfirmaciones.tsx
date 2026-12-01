"use client";

/**
 * Preferencias de «segunda confirmación»: la persona elige antes de qué acciones la app le pide
 * confirmar (revocar un token, revocar una invitación, enviar a la papelera). Aquí se reactivan las
 * que desactivó con «No volver a mostrar esta ventana». Se guarda al marcar. Las acciones que no se
 * pueden deshacer no aparecen: siempre piden confirmación.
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

/** Texto de cada opción (el orden es el de la pantalla). */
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
  // null = todavía cargando (las casillas quedan desactivadas hasta saber lo guardado).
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
