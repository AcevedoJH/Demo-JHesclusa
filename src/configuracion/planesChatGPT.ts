/**
 * What we know about ChatGPT plans for connecting an MCP server (ChatGPT assistant).
 * The steps are THE SAME on every plan; the only difference is whether the plan allows it. Hence a single note,
 * not a plan selector. The data lives here (not in the screen texts) to fix it in one line when
 * OpenAI changes its plans. HONESTY RULE: only what is documented or tested is stated.
 */
export const PLANES_CHATGPT = {
  /** Confirmed NOT to allow connecting MCP servers. */
  sinMcp: ["Free", "Go"],
  /** From here on they do (not yet tested by us with ChatGPT). */
  conMcp: ["Plus", "Pro", "Business", "Enterprise", "Edu"],
  /** Date (YYYY-MM-DD) this information was last checked. */
  comprobado: "2026-12-21",
} as const;
