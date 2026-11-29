"use client";

/** Ajustes → Tokens y conexión: tokens de gateway y cómo conectar Claude Code. */
import { ConectarClaudeCode } from "./ConectarClaudeCode";
import { TokensGateway } from "./TokensGateway";

export function PaginaTokens() {
  return (
    <section>
      <TokensGateway />
      <ConectarClaudeCode />
    </section>
  );
}
