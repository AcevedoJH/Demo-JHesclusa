"use client";

/**
 * Aviso de «no se ha podido cargar esta pantalla», con botón para reintentar. Si el fallo es de los
 * generales (sin conexión, sesión caducada, servidor caído…) se dice la causa; si no, el mensaje propio
 * de la pantalla.
 */
import { usePreferencias } from "@/i18n/proveedor";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { Alerta } from "./Alerta";
import { Boton } from "./Boton";

export function ErrorCarga({
  mensaje,
  error,
  onReintentar,
}: {
  /** Mensaje de la pantalla cuando el fallo no tiene una causa general conocida. */
  mensaje: ClaveTexto;
  error?: unknown;
  onReintentar: () => void;
}) {
  const { t } = usePreferencias();
  return (
    <Alerta tipo="err">
      {t(claveDeError(error, mensaje))}{" "}
      <Boton pequeno onClick={onReintentar}>
        {t("retry")}
      </Boton>
    </Alerta>
  );
}
