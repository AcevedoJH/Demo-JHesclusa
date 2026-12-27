/**
 * The "Connect Claude Code" command (the "Tokens and connection" screen and the server page).
 *
 * It is generated according to TWO choices of the person:
 *  - Operating system → decides the terminal: bash/zsh (Linux, macOS, Git Bash, WSL) or PowerShell (Windows).
 *  - Command type:
 *      · "simple": a single line with placeholders (`<TOKEN>`) that the person replaces by hand. It is the shortest and
 *        easiest to understand, but the token ends up written: it is visible when pasted and may stay in the history.
 *      · "hidden": before launching `claude mcp add` the terminal ASKS for the secrets with hidden input; what is
 *        pasted is not shown on screen and only the variable name (`$JH_TOKEN`) stays in the history, never the
 *        value. Everything goes inside a subshell `( … )` (or a `& { … }` block in PowerShell): the variables only
 *        exist in there, so they disappear at the end and ALSO if cancelled with Ctrl+C midway; no
 *        secret is left loose in the terminal session.
 *
 * It goes in the "user" scope (`--scope user`): credentials are stored in the person's private Claude Code
 * configuration and NOT in a project file (`.mcp.json`), which could end up in a repository. The two
 * Cloudflare Access headers are only added for the owner and while the gateway is behind Access.
 */
import { GATEWAY_DETRAS_DE_ACCESS, URL_PUBLICA } from "@/configuracion/sitio";

export const SISTEMAS = ["linux", "macos", "windows-powershell", "windows-bash"] as const;
export type SistemaOperativo = (typeof SISTEMAS)[number];

export const MODOS = ["simple", "oculto"] as const;
export type ModoComando = (typeof MODOS)[number];

export interface OpcionesComando {
  sistema: SistemaOperativo;
  modo: ModoComando;
  /** Is it the owner? Only they need the Cloudflare Access headers. */
  titular: boolean;
  /** Is the gateway behind Access? By default, whatever `GATEWAY_DETRAS_DE_ACCESS` says (tests force it). */
  conAccess?: boolean;
}

export const OPCIONES_POR_DEFECTO: OpcionesComando = {
  sistema: "linux",
  modo: "simple",
  titular: false,
};

export const esSistema = (v: unknown): v is SistemaOperativo => SISTEMAS.includes(v as never);
export const esModo = (v: unknown): v is ModoComando => MODOS.includes(v as never);

/** Terminal name for the command box's label. */
export const terminalDe = (sistema: SistemaOperativo): string =>
  sistema === "windows-powershell"
    ? "PowerShell"
    : sistema === "macos"
      ? "zsh / bash"
      : "bash / zsh";

/** Most likely system according to the browser (it is only the initial option: the person can change it). */
export function sistemaDetectado(agente: string): SistemaOperativo {
  if (/windows/i.test(agente)) return "windows-powershell";
  if (/macintosh|mac os/i.test(agente)) return "macos";
  return "linux";
}

/** A secret that the hidden command asks for in the terminal. */
interface Secreto {
  variable: string;
  etiqueta: string;
}

/** Placeholders of the simple command and secrets of the hidden one, in the order they are asked for. */
function datos(
  titular: boolean,
  conAccess: boolean,
): {
  secretos: Secreto[];
  cabeceras: { nombre: string; variable: string; marcador: string }[];
} {
  const acceso = titular && conAccess;
  const cabeceras = acceso
    ? [
        { nombre: "CF-Access-Client-Id", variable: "JH_CF_ID", marcador: "<CF_CLIENT_ID>" },
        {
          nombre: "CF-Access-Client-Secret",
          variable: "JH_CF_SECRETO",
          marcador: "<CF_CLIENT_SECRET>",
        },
      ]
    : [];
  const secretos: Secreto[] = [
    ...(acceso
      ? [
          { variable: "JH_CF_ID", etiqueta: "ID de cliente Cloudflare" },
          { variable: "JH_CF_SECRETO", etiqueta: "Secreto de cliente Cloudflare" },
        ]
      : []),
    { variable: "JH_TOKEN", etiqueta: "Token de gateway" },
  ];
  return { secretos, cabeceras };
}

export function comandoConectar(slug: string, opciones: Partial<OpcionesComando> = {}): string {
  const { sistema, modo, titular, conAccess } = { ...OPCIONES_POR_DEFECTO, ...opciones };
  const { secretos, cabeceras } = datos(titular, conAccess ?? GATEWAY_DETRAS_DE_ACCESS);
  const base = `claude mcp add --scope user --transport http jhesclusa-${slug} ${URL_PUBLICA}/mcp/${slug}`;
  const oculto = modo === "oculto";
  const ps = sistema === "windows-powershell";
  // Value of each header: the placeholder (simple) or the variable the terminal filled in (hidden).
  const valor = (marcador: string, variable: string) => (oculto ? `$${variable}` : marcador);
  const cabecera = (nombre: string, v: string) => ` --header "${nombre}: ${v}"`;
  const llamada =
    base +
    cabeceras.map((c) => cabecera(c.nombre, valor(c.marcador, c.variable))).join("") +
    cabecera("Authorization", `Bearer ${valor("<TOKEN>", "JH_TOKEN")}`);

  if (!oculto) return llamada;

  const variables = secretos.map((s) => s.variable);
  if (ps) {
    // Read-Host -AsSecureString does not show what is typed (at most asterisks); it is converted to text only
    // to pass it to `claude`, and the variables are deleted at the end.
    const pedir = (s: Secreto) =>
      `$${s.variable} = [System.Net.NetworkCredential]::new("", (Read-Host "${s.etiqueta} (oculto)" -AsSecureString)).Password; `;
    return `& { ${secretos.map(pedir).join("")}${llamada}; Remove-Variable ${variables.join(", ")} }`;
  }
  // bash and zsh: `read -rs` does not show what is typed (and restores the terminal if cancelled with Ctrl+C).
  const pedir = (s: Secreto) => `printf "${s.etiqueta} (oculto): "; read -rs ${s.variable}; echo; `;
  // The `trap` restores input echo and exits if cancelled with Ctrl+C: without it, zsh (macOS's terminal) could leave
  // the terminal not showing what is typed.
  return `( trap 'stty echo; exit 130' INT; ${secretos.map(pedir).join("")}${llamada}; unset ${variables.join(" ")} )`;
}

/**
 * Puts the real token where the command has the `<TOKEN>` marker (only the "simple" command has it). Used in the
 * connection session, where the newly created token is shown ONCE. `split/join` and not `replace`: a token must not
 * be interpreted as a pattern.
 */
export const conToken = (texto: string, token?: string): string =>
  token ? texto.split("<TOKEN>").join(token) : texto;
