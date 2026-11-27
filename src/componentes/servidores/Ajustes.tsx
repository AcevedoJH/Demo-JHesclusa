"use client";

/** Pantalla «Ajustes y tokens»: tokens de gateway, conexión de Claude Code y seguridad de la cuenta. */
import { ConectarClaudeCode } from "./ConectarClaudeCode";
import { SeguridadCuenta } from "./SeguridadCuenta";
import { TokensGateway } from "./TokensGateway";

export function Ajustes() {
  return (
    <section>
      <TokensGateway />
      <ConectarClaudeCode />
      <SeguridadCuenta />
    </section>
  );
}
