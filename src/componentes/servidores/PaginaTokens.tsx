"use client";

/** Settings → Tokens and connection: gateway tokens and how to connect Claude Code. */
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
