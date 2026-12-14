"use client";

/**
 * Aviso de «no se ha podido cargar esta pantalla», con botón para reintentar. Si el fallo es de los
 * generales (sin conexión, sesión caducada, servidor caído…) se dice la causa; si no, el mensaje propio
 * de la pantalla.
 */
import { usePreferencias } from "@/i18n/proveedor";
import { ErrorFuente } from "@/datos/errores";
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
  // Una pantalla ENTERA que responde «no existe» es una sección que aún no está construida: se dice
  // «en desarrollo», no «ya no existe» (que suena a definitivo). Los elementos sueltos no pasan por aquí.
  if (error instanceof ErrorFuente && error.codigo === "no_existe") {
    return (
      <Alerta tipo="info" data-testid="en-desarrollo">
        <strong>{t("enDesarrolloTitulo")}</strong> {t("enDesarrolloTexto")}
      </Alerta>
    );
  }
  const accesoCaducado = error instanceof ErrorFuente && error.codigo === "acceso_caducado";
  return (
    <Alerta tipo="err">
      {t(claveDeError(error, mensaje))}{" "}
      {accesoCaducado && (
        // Abre una página de administración: Access pide el acceso de nuevo y deja la cookie; luego «Reintentar».
        <a href="/admin/users" target="_blank" rel="noopener noreferrer">
          {t("renewAccess")}
        </a>
      )}{" "}
      <Boton pequeno onClick={onReintentar}>
        {t("retry")}
      </Boton>
    </Alerta>
  );
}
