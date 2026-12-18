"use client";

/**
 * Yellow "What to do?" button of a server that does not respond.
 * It replaces the yellow banner with lots of text: here there is just a small button and, on pressing it, the bell's
 * notice inbox opens, where everything is explained (reassurance if it returns within 1 hour, when the email
 * arrives and what to check). The bell listens to the `ABRIR_AVISOS` event (with the server's id) and puts that notice first.
 */
import { usePreferencias } from "@/i18n/proveedor";

/** Event that opens the notice inbox (listened to by `CampanaAvisos`). */
export const ABRIR_AVISOS = "jah:abrir-avisos";

export function estaCaido(s: { estado: "online" | "offline"; conectado?: boolean }): boolean {
  return s.estado === "offline" && s.conectado !== false;
}

export function AlertaServidorCaido({ id, nombre }: { id: string; nombre: string }) {
  const { t } = usePreferencias();
  return (
    <button
      type="button"
      className="pill pending_approval boton-alerta"
      data-testid="alerta-servidor-caido"
      title={t("srvAlertTip", { nombre })}
      // It says which server it is, so its notice comes first in the inbox.
      onClick={() =>
        window.dispatchEvent(new CustomEvent(ABRIR_AVISOS, { detail: { servidorId: id } }))
      }
    >
      {t("srvAlertBtn")}
    </button>
  );
}
