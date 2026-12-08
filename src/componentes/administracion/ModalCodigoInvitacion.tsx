"use client";

/**
 * Muestra el CÓDIGO de una invitación, UNA sola vez (al crearla o regenerarla). El código no va en
 * el correo: la persona que invita se lo entrega por otro canal (mensaje, llamada, en persona).
 * El servidor solo guarda su huella, así que si se pierde hay que regenerarlo.
 */
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Modal } from "@/componentes/ui/Modal";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";

interface Props {
  /** Qué mostrar; null = ventana cerrada. `codigo` es null al reenviar (solo hay enlace). */
  contenido: { codigo: string | null; enlace: string | null } | null;
  /** Aviso de éxito de arriba (creada, código regenerado o enlace reenviado). */
  mensaje: ClaveTexto;
  onCerrar: () => void;
}

export function ModalCodigoInvitacion({ contenido, mensaje, onCerrar }: Props) {
  const { t } = usePreferencias();
  const avisar = useAviso();

  const codigo = contenido?.codigo ?? null;
  const enlace = contenido?.enlace ?? null;

  async function copiar(texto: string, ok: "invCopied" | "invLinkCopied") {
    avisar(t((await copiarAlPortapapeles(texto)) ? ok : "errGeneric"));
  }

  return (
    <Modal abierto={contenido !== null} titulo={t("invTitle")} onCerrar={onCerrar}>
      <Alerta tipo="ok">{t(mensaje)}</Alerta>
      {codigo !== null && (
        <>
          <p className="small">{t("invCodeIntro")}</p>
          <p className="mono" style={{ fontSize: "1.4em", textAlign: "center", margin: "8px 0" }}>
            <b data-testid="codigo-invitacion">{codigo}</b>
          </p>
          <Alerta tipo="warn">{t("invCodeWarn")}</Alerta>
        </>
      )}
      {/* Sin servicio de correo conectado el servidor no puede enviar el enlace: se le da al titular, una vez. */}
      {enlace !== null && (
        <>
          <p className="small">{t("invLinkIntro")}</p>
          <p className="mono small" style={{ wordBreak: "break-all" }}>
            <span data-testid="enlace-invitacion">{enlace}</span>
          </p>
        </>
      )}
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        {codigo !== null && (
          <Boton onClick={() => copiar(codigo, "invCopied")}>{t("invCopy")}</Boton>
        )}
        {enlace !== null && (
          <Boton onClick={() => copiar(enlace, "invLinkCopied")}>{t("invCopyLink")}</Boton>
        )}
        <Boton variante="primary" alFinal onClick={onCerrar}>
          {t("invClose")}
        </Boton>
      </div>
    </Modal>
  );
}
