"use client";

/**
 * Reason for rejecting a publication: a dropdown with common reasons (to avoid typing the same again and
 * again when rejecting several in a row) and, always available below, a box to write in.
 *
 * Rules: no reason is chosen by default; to reject you must
 * choose a reason OR write in the box (one of the two is enough). If you choose a reason you can also
 * expand it by writing. "Other reason" does not count on its own: it requires writing it (otherwise the agent would know nothing).
 * ONE single text travels to the server (max. 500): the chosen reason, followed by the comment if any.
 */
import { useState } from "react";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { SelectorLista } from "@/componentes/ui/SelectorLista";
import { usePreferencias } from "@/i18n/proveedor";
import { MAX_MOTIVO } from "@/lib/reglasPublicacion";

/** Predefined reasons (translated text keys). `other` always goes last. */
export const MOTIVOS_RECHAZO = [
  "quality",
  "offBrand",
  "mismatch",
  "caption",
  "hashtags",
  "format",
  "timing",
  "duplicate",
  "sensitive",
  "other",
] as const;
export type ClaveMotivo = (typeof MOTIVOS_RECHAZO)[number];

export function useMotivoRechazo() {
  const { t } = usePreferencias();
  const [clave, setClave] = useState<ClaveMotivo | "">("");
  const [nota, setNota] = useState("");
  const etiqueta = clave ? t(`rjR_${clave}`) : "";
  const detalle = nota.trim();
  /** The text that is sent, or `""` if a reason is still missing (neither chosen nor written, or "other" without text). */
  const motivo = (() => {
    if (clave && clave !== "other")
      return (detalle ? `${etiqueta}: ${detalle}` : etiqueta).slice(0, MAX_MOTIVO);
    return detalle.slice(0, MAX_MOTIVO);
  })();
  return {
    clave,
    setClave,
    nota,
    setNota,
    motivo,
    etiqueta,
    reiniciar: () => (setClave(""), setNota("")),
  };
}

type Estado = ReturnType<typeof useMotivoRechazo>;

export function MotivoRechazo({ estado }: { estado: Estado }) {
  const { t } = usePreferencias();
  const { clave, setClave, nota, setNota, etiqueta } = estado;
  const opciones = MOTIVOS_RECHAZO.map((k) => ({ valor: k, texto: t(`rjR_${k}`) }));
  // The comment cannot take it past 500 characters together with the chosen reason.
  const tope = Math.max(0, MAX_MOTIVO - (clave && clave !== "other" ? etiqueta.length + 2 : 0));
  return (
    <>
      <div className="field">
        <label htmlFor="rj-motivo">{t("rjWhy")}</label>
        <SelectorLista
          id="rj-motivo"
          valor={clave}
          onChange={(v) => setClave(v as ClaveMotivo)}
          marcador={t("rjWhyPick")}
          opciones={opciones}
        />
      </div>
      <AreaTexto
        etiqueta={t("rjLabel")}
        ayuda={t("rjHint")}
        maxLength={tope}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        style={{ minHeight: 90 }}
      />
    </>
  );
}
