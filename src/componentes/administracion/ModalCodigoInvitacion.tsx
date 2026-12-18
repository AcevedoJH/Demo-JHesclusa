"use client";

/**
 * Shows an invitation's CODE, only ONCE (on creating or regenerating). The code is not in
 * the email: whoever invites hands it over through another channel (message, call, in person).
 * The server only stores its fingerprint, so if it is lost it must be regenerated.
 */
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Modal } from "@/componentes/ui/Modal";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";

interface Props {
  /** What to show; null = window closed. `codigo` is null on resending (only a link exists). */
  contenido: { codigo: string | null; enlace: string | null } | null;
  /** Success notice at the top (created, code regenerated or link resent). */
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
      {/* Without a connected email service the server cannot send the link: it is given to the owner, once. */}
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
