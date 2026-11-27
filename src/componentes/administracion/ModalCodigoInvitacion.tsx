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
  /** Código a mostrar; null = ventana cerrada. */
  codigo: string | null;
  /** Aviso de éxito de arriba (creada o código regenerado). */
  mensaje: ClaveTexto;
  onCerrar: () => void;
}

export function ModalCodigoInvitacion({ codigo, mensaje, onCerrar }: Props) {
  const { t } = usePreferencias();
  const avisar = useAviso();

  async function copiar() {
    if (codigo === null) return;
    avisar(t((await copiarAlPortapapeles(codigo)) ? "invCopied" : "errGeneric"));
  }

  return (
    <Modal abierto={codigo !== null} titulo={t("invTitle")} onCerrar={onCerrar}>
      <Alerta tipo="ok">{t(mensaje)}</Alerta>
      <p className="small">{t("invCodeIntro")}</p>
      <p className="mono" style={{ fontSize: "1.4em", textAlign: "center", margin: "8px 0" }}>
        <b data-testid="codigo-invitacion">{codigo}</b>
      </p>
      <Alerta tipo="warn">{t("invCodeWarn")}</Alerta>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={copiar}>{t("invCopy")}</Boton>
        <Boton variante="primary" alFinal onClick={onCerrar}>
          {t("invClose")}
        </Boton>
      </div>
    </Modal>
  );
}
