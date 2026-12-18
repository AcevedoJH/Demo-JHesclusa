"use client";

/**
 * Window to REVIEW a moderation case. The moderator sees the case
 * (account, category, rule, warnings, minimal excerpt and the user's statement) and decides:
 *   - false positive → reactivates the account WITHOUT a warning (and the rule is corrected),
 *   - real breach → reactivates WITH a warning (n of 3),
 *   - block the account (always available; mandatory at the third warning).
 * The reasoning is mandatory: it is communicated to the affected person (DSA art. 17).
 */
import { claveDeError } from "@/i18n/errores";
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { CasoModeracion, DecisionCaso } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { CLAVE_CATEGORIA } from "./categoriasCaso";

const MAX_MOTIVO = 500;

interface Props {
  /** Case being reviewed; null = window closed. */
  caso: CasoModeracion | null;
  onCerrar: () => void;
  /** Called when the server has already saved the decision. */
  onResuelto: (caso: CasoModeracion) => void;
}

function Formulario({
  caso,
  onCerrar,
  onResuelto,
}: Omit<Props, "caso"> & { caso: CasoModeracion }) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // With 2 warnings, the next would be the third: it must be a block.
  const tercerAviso = caso.avisos >= 2;

  async function decidir(decision: DecisionCaso) {
    if (enviando) return;
    if (!motivo.trim()) return setError("modNeedReason");
    setError(null);
    setEnviando(true);
    try {
      const resuelto = await datos.moderacion.resolver(caso.id, decision, motivo);
      onResuelto(resuelto);
      avisar(
        decision === "block"
          ? t("modToastBlock")
          : decision === "reactivate_clear"
            ? t("modToastClear")
            : t("modToastWarn", { n: caso.avisos + 1 }),
      );
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "estado") setError("errState");
      else if (err instanceof ErrorFuente && err.codigo === "validacion")
        setError(
          tercerAviso && decision === "reactivate_warn" ? "modThirdBlock" : "errNoReasonMax",
        );
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <p className="small">
        <b>{caso.usuario}</b> · {t(CLAVE_CATEGORIA[caso.categoria])} · {t("modWarnings")}:{" "}
        {caso.avisos}/3
      </p>
      <p className="small muted">
        {t("modRule")}: <span className="mono">{caso.regla}</span>
      </p>
      <p className="small">
        <b>{t("modExcerpt")}</b>
      </p>
      <pre className="code">{caso.extracto ?? "—"}</pre>
      <p className="small">
        <b>{t("modStatementLbl")}</b>
      </p>
      <p className="small">
        {caso.declaracion ?? <span className="muted">{t("modNoStatement")}</span>}
      </p>

      <div style={{ marginTop: 10 }}>
        <AreaTexto
          etiqueta={t("modReason")}
          maxLength={MAX_MOTIVO}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          style={{ minHeight: 70 }}
        />
      </div>
      {tercerAviso && (
        <Alerta tipo="warn" style={{ marginTop: 10 }}>
          {t("modThirdBlock")}
        </Alerta>
      )}
      {error && (
        <Alerta tipo="err" style={{ marginTop: 10 }}>
          {t(error)}
        </Alerta>
      )}

      <div className="actions" style={{ border: 0, marginTop: 12, flexWrap: "wrap" }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton alFinal disabled={enviando} onClick={() => decidir("reactivate_clear")}>
          {t("modFalsePos")}
        </Boton>
        <Boton
          variante="primary"
          disabled={enviando || tercerAviso}
          onClick={() => decidir("reactivate_warn")}
        >
          {t("modReactivate")}
        </Boton>
        <Boton variante="danger" disabled={enviando} onClick={() => decidir("block")}>
          {t("modBlock")}
        </Boton>
      </div>
    </>
  );
}

export function ModalRevisarCaso({ caso, ...resto }: Props) {
  const t = useTexto();
  return (
    <Modal abierto={caso !== null} titulo={t("modReview")} onCerrar={resto.onCerrar}>
      {/* The "key" resets the form when reviewing another case. */}
      {caso && <Formulario key={caso.id} caso={caso} {...resto} />}
    </Modal>
  );
}
