"use client";

/** Settings → Tokens and connection: gateway tokens and how to connect your agent (Claude Code, ChatGPT…). */
import { ConectarAgente } from "./ConectarAgente";
import { ConexionesOauth } from "./ConexionesOauth";
import { TokensGateway } from "./TokensGateway";

export function PaginaTokens() {
  return (
    <section>
      <TokensGateway />
      <ConexionesOauth />
      <ConectarAgente />
    </section>
  );
}
