"use client";

/**
 * Botón amarillo «¿Qué hacer?» de un servidor que no responde (ajuste de UX 2026-12-16).
 * Sustituye a la franja amarilla con mucho texto: aquí solo hay un botón pequeño y, al pulsarlo, se abre el
 * buzón de avisos de la campana, donde está explicado todo (tranquilidad si vuelve antes de 1 hora, cuándo
 * llega el correo y qué revisar). La campana escucha el evento `ABRIR_AVISOS` (con el id del servidor) y pone ese aviso el primero.
 */
import { usePreferencias } from "@/i18n/proveedor";

/** Evento que abre el buzón de avisos (lo escucha `CampanaAvisos`). */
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
      // Se indica de qué servidor es, para que su aviso salga el primero del buzón.
      onClick={() =>
        window.dispatchEvent(new CustomEvent(ABRIR_AVISOS, { detail: { servidorId: id } }))
      }
    >
      {t("srvAlertBtn")}
    </button>
  );
}
