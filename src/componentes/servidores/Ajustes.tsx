"use client";

/** Pantalla «Ajustes y tokens»: tokens de gateway, conexión de Claude Code, papelera, confirmaciones y seguridad de la cuenta. */
import { AjustesConfirmaciones } from "./AjustesConfirmaciones";
import { AjustesPapelera } from "./AjustesPapelera";
import { ConectarClaudeCode } from "./ConectarClaudeCode";
import { SeguridadCuenta } from "./SeguridadCuenta";
import { TokensGateway } from "./TokensGateway";

export function Ajustes() {
  return (
    <section>
      <TokensGateway />
      <ConectarClaudeCode />
      <AjustesPapelera />
      <AjustesConfirmaciones />
      <SeguridadCuenta />
    </section>
  );
}
