"use client";

/**
 * Second-confirmation window ("Are you sure you want to…?") with the "Do not show
 * this window again" checkbox. On confirming, `noVolver` is delivered (true if the checkbox was ticked) so
 * whoever uses it stores the preference. Actions that CANNOT be undone must not offer the
 * checkbox (`conCasilla={false}`): they always ask for confirmation.
 * The content lives inside the Modal: on closing, the checkbox is unticked again.
 */
import { useState, type ReactNode } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { useTexto } from "@/i18n/proveedor";

interface Props {
  abierto: boolean;
  titulo: string;
  /** Text of the button that confirms (e.g. "Revoke"). */
  textoAccion: string;
  onCerrar: () => void;
  onConfirmar: (noVolver: boolean) => void;
  /** Disables the buttons while the action is performed. */
  ocupado?: boolean;
  /** Offers the "Do not show this window again" checkbox (by default, yes). */
  conCasilla?: boolean;
  children: ReactNode;
}

function Contenido({
  textoAccion,
  onCerrar,
  onConfirmar,
  ocupado = false,
  conCasilla = true,
  children,
}: Omit<Props, "abierto" | "titulo">) {
  const t = useTexto();
  const [noVolver, setNoVolver] = useState(false);
  return (
    <>
      {children}
      {conCasilla && (
        <Casilla checked={noVolver} onChange={(e) => setNoVolver(e.target.checked)}>
          {t("confDontShow")}
        </Casilla>
      )}
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton variante="danger" alFinal onClick={() => onConfirmar(noVolver)} disabled={ocupado}>
          {textoAccion}
        </Boton>
      </div>
    </>
  );
}

export function ModalConfirmar({ abierto, titulo, onCerrar, ...resto }: Props) {
  return (
    <Modal abierto={abierto} titulo={titulo} onCerrar={onCerrar}>
      <Contenido onCerrar={onCerrar} {...resto} />
    </Modal>
  );
}
