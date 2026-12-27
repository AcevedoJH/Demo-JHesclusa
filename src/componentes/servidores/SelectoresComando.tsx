"use client";

/**
 * The two choices of the command (operating system and command type) for Claude Code and Codex. They live in the
 * left column of "Connect your agent", right below the agent: you choose everything on one side and the command appears on the other.
 * The choice is saved in this browser (`useConfigComando`) and read by the steps on the right.
 */
import { SelectorLista } from "@/componentes/ui/SelectorLista";
import { useTexto } from "@/i18n/proveedor";
import { esModo, esSistema } from "@/lib/comandoClaudeCode";
import { useConfigComando } from "./useConfigComando";

export function SelectoresComando({ agente }: { agente: "claude-code" | "codex" }) {
  const t = useTexto();
  const { sistema, modo, setSistema, setModo } = useConfigComando();
  return (
    <div data-testid="selectores-comando">
      <div className="field ca-campo">
        <label htmlFor="ca-sistema">{t("ccOsLabel")}</label>
        <SelectorLista
          id="ca-sistema"
          valor={sistema}
          onChange={(v) => esSistema(v) && setSistema(v)}
          opciones={[
            { valor: "linux", texto: t("ccOsLinux") },
            { valor: "macos", texto: t("ccOsMac") },
            { valor: "windows-powershell", texto: t("ccOsWinPs") },
            { valor: "windows-bash", texto: t("ccOsWinBash") },
          ]}
        />
      </div>
      <div className="field ca-campo">
        <label htmlFor="ca-modo">{t("ccModeLabel")}</label>
        <SelectorLista
          id="ca-modo"
          valor={modo}
          onChange={(v) => esModo(v) && setModo(v)}
          opciones={[
            { valor: "simple", texto: t("ccModeSimple") },
            { valor: "oculto", texto: t("ccModeHidden") },
          ]}
        />
      </div>
      <p className="muted small cc-ayuda-modo">
        {t(
          modo === "oculto"
            ? "ccModeHintHidden"
            : agente === "codex"
              ? "cxModeHintSimple"
              : "ccModeHintSimple",
        )}
      </p>
      {modo === "simple" && agente === "claude-code" && (
        <p className="muted small cc-ayuda-modo" data-testid="cc-ayuda-so">
          {t("ccOsHintSimple")}
        </p>
      )}
    </div>
  );
}
