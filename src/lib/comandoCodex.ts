/**
 * The commands of "Connect Codex" (OpenAI). Unlike Claude Code, Codex does NOT carry the token inside the command:
 * it is stored in an ENVIRONMENT VARIABLE and the command only says its name (`--bearer-token-env-var`). That way the token
 * is not written in Codex's configuration file nor in `codex mcp add`. There are TWO steps:
 *   1. Define the variable in the terminal (per system; "simple" = the token is typed by hand in the command,
 *      "hidden" = the terminal asks for it without showing it and it stays out of the history).
 *   2. `codex mcp add …` (same on every system), or its equivalent in `~/.codex/config.toml`.
 * Source: official Codex documentation (developers.openai.com/codex/mcp). The variable must
 * exist in the SAME terminal `codex` is launched from (and Codex must be restarted if already open).
 * The extra access-proxy headers (only for the owner) do not fit in
 * `codex mcp add`: the configuration file with `env_http_headers` is used for that.
 */
import { GATEWAY_DETRAS_DE_ACCESS, URL_PUBLICA } from "@/configuracion/sitio";
import type { ModoComando, SistemaOperativo } from "@/lib/comandoClaudeCode";

/** Environment variable that carries the gateway token. */
export const VARIABLE_TOKEN = "JHESCLUSA_TOKEN";

export interface OpcionesCodex {
  sistema: SistemaOperativo;
  modo: ModoComando;
  titular: boolean;
  /** By default, whatever `GATEWAY_DETRAS_DE_ACCESS` says (tests force it). */
  conAccess?: boolean;
}

const nombreDe = (slug: string) => `jhesclusa-${slug}`;
const urlDe = (slug: string) => `${URL_PUBLICA}/mcp/${slug}`;

/** Step 1: define the variable with the token in the terminal that will launch `codex`. */
export function comandoVariable(opciones: Pick<OpcionesCodex, "sistema" | "modo">): string {
  const ps = opciones.sistema === "windows-powershell";
  if (opciones.modo === "simple") {
    return ps ? `$env:${VARIABLE_TOKEN} = "<TOKEN>"` : `export ${VARIABLE_TOKEN}='<TOKEN>'`;
  }
  return ps
    ? // Read-Host -AsSecureString does not show what is typed; it is converted to text only to store it in the variable.
      `$env:${VARIABLE_TOKEN} = [System.Net.NetworkCredential]::new("", (Read-Host "Token de gateway (oculto)" -AsSecureString)).Password`
    : // `read -rs` does not show what is typed (bash and zsh); `export` leaves the variable available to `codex`.
      `printf "Token de gateway (oculto): "; read -rs ${VARIABLE_TOKEN}; echo; export ${VARIABLE_TOKEN}`;
}

/** Step 2: register the server in Codex (carries no secret). */
export function comandoAnadir(slug: string): string {
  return `codex mcp add ${nombreDe(slug)} --url ${urlDe(slug)} --bearer-token-env-var ${VARIABLE_TOKEN}`;
}

/** Alternative to step 2: the block added to `~/.codex/config.toml`. */
export function configToml(
  slug: string,
  opciones: Pick<OpcionesCodex, "titular" | "conAccess">,
): string {
  const acceso = opciones.titular && (opciones.conAccess ?? GATEWAY_DETRAS_DE_ACCESS);
  return [
    `[mcp_servers.${nombreDe(slug)}]`,
    `url = "${urlDe(slug)}"`,
    `bearer_token_env_var = "${VARIABLE_TOKEN}"`,
    ...(acceso
      ? [
          `env_http_headers = { "CF-Access-Client-Id" = "JH_CF_ID", "CF-Access-Client-Secret" = "JH_CF_SECRETO" }`,
        ]
      : []),
  ].join("\n");
}
