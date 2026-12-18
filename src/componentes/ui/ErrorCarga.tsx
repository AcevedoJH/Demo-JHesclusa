"use client";

/**
 * "This screen could not be loaded" notice, with a retry button. If the failure is one of the
 * general ones (no connection, expired session, server down…) the cause is stated; otherwise, the screen's own
 * message.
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
  /** The screen's message when the failure has no known general cause. */
  mensaje: ClaveTexto;
  error?: unknown;
  onReintentar: () => void;
}) {
  const { t } = usePreferencias();
  // An ENTIRE screen answering "does not exist" is a section not built yet: it says
  // "in development", not "no longer exists" (which sounds final). Loose elements do not go through here.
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
        // Opens an administration page: Access asks for access again and leaves the cookie; then "Retry".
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
