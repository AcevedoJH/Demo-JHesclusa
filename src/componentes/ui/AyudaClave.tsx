"use client";

/**
 * Password help: the text "At least 12 characters." plus a "?" that UNFOLDS the conditions right below.
 * With something typed, each condition is marked at once: "✓" if met, "–" if missing. It goes as the `ayuda` of a `Campo`.
 *
 * REQUIRED (the server repeats it): 12 to 128 characters, one uppercase, one lowercase,
 * one number and one symbol. The list shows only the conditions that can be met while typing: the 128 maximum
 * and "both match" do NOT go here (they would clutter the list); if they fail, a notice appears on submit.
 */
import { useId, useState } from "react";
import { useTexto } from "@/i18n/proveedor";
import { evaluarClave } from "@/lib/validaciones";

interface Props {
  clave: string;
}

function Fila({ cumple, texto, escrito }: { cumple: boolean; texto: string; escrito: boolean }) {
  const t = useTexto();
  return (
    <span role="listitem" className={`clave-regla${cumple && escrito ? " cumple" : ""}`}>
      <span aria-hidden="true" className="clave-marca">
        {cumple && escrito ? "✓" : "–"}
      </span>
      {texto}
      <span className="sin-ver">
        {escrito ? ` (${t(cumple ? "pwRuleOk" : "pwRuleMissing")})` : ""}
      </span>
    </span>
  );
}

export function AyudaClave({ clave }: Props) {
  const t = useTexto();
  const id = useId();
  const [abierta, setAbierta] = useState(false);
  const ev = evaluarClave(clave);
  const escrito = clave.length > 0;
  return (
    <>
      {t("regPwHint")}
      <button
        type="button"
        className="clave-ayuda-boton"
        aria-expanded={abierta}
        aria-controls={id}
        aria-label={t("pwHelpButton")}
        title={t("pwHelpButton")}
        onClick={() => setAbierta((a) => !a)}
      >
        ?
      </button>
      {abierta && (
        <span id={id} className="clave-reglas">
          <b>{t("pwRulesRequired")}</b>
          <span role="list" className="clave-lista">
            <Fila cumple={ev.largo} escrito={escrito} texto={t("pwRuleLength")} />
            <Fila cumple={ev.mayuscula} escrito={escrito} texto={t("pwRuleUpper")} />
            <Fila cumple={ev.minuscula} escrito={escrito} texto={t("pwRuleLower")} />
            <Fila cumple={ev.numero} escrito={escrito} texto={t("pwRuleDigit")} />
            <Fila cumple={ev.simbolo} escrito={escrito} texto={t("pwRuleSymbol")} />
          </span>
        </span>
      )}
    </>
  );
}
