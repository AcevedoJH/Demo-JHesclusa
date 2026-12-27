/**
 * AI agents that can be connected to a JHesclusa server ("Connect your agent" screen).
 * `construido: false` = no steps of its own yet: appears disabled with "Coming soon".
 * `requiereOauth`: enabled only when the OAuth server is active (off by default).
 * To add an agent: one line here (+ its name in the language files if needed) and its steps component.
 */
export type IdAgente =
  "claude-code" | "chatgpt" | "claude-ai" | "codex" | "gemini-cli" | "antigravity";

export interface Agente {
  id: IdAgente;
  /** Trade name (proper noun: not translated). */
  nombre: string;
  construido: boolean;
  requiereOauth?: boolean;
}

export const AGENTES: readonly Agente[] = [
  { id: "claude-code", nombre: "Claude Code", construido: true },
  { id: "chatgpt", nombre: "ChatGPT", construido: true, requiereOauth: true },
  { id: "codex", nombre: "Codex (OpenAI)", construido: true },
  { id: "claude-ai", nombre: "Claude.ai / Claude Desktop", construido: false },
  { id: "gemini-cli", nombre: "Gemini CLI", construido: false },
  { id: "antigravity", nombre: "Antigravity (Google)", construido: false },
];
