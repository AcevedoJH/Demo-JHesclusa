"use client";

/**
 * Ventana de segunda confirmación («¿Seguro que quieres…?») con la casilla «No volver a mostrar
 * esta ventana». Al confirmar se entrega `noVolver` (true si la casilla estaba marcada) para que
 * quien la usa guarde la preferencia. Las acciones que NO se pueden deshacer no deben ofrecer la
 * casilla (`conCasilla={false}`): siempre piden confirmación.
 * El contenido vive dentro del Modal: al cerrarse, la casilla vuelve a estar sin marcar.
 */
import { useState, type ReactNode } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { useTexto } from "@/i18n/proveedor";

interface Props {
  abierto: boolean;
  titulo: string;
  /** Texto del botón que confirma (p. ej. «Revocar»). */
  textoAccion: string;
  onCerrar: () => void;
  onConfirmar: (noVolver: boolean) => void;
  /** Deshabilita los botones mientras se hace la acción. */
  ocupado?: boolean;
  /** Ofrece la casilla «No volver a mostrar esta ventana» (por defecto, sí). */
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
