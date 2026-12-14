/**
 * El comando de «Conectar Claude Code» (pantalla «Tokens y conexión» y ficha del servidor).
 *
 * Se genera según DOS elecciones de la persona:
 *  - Sistema operativo → decide la terminal: bash/zsh (Linux, macOS, Git Bash, WSL) o PowerShell (Windows).
 *  - Tipo de comando:
 *      · «simple»: una sola línea con marcadores (`<TOKEN>`) que la persona sustituye a mano. Es el más corto y el
 *        más fácil de entender, pero el token queda escrito: se ve al pegarlo y puede quedar en el historial.
 *      · «oculto»: antes de lanzar `claude mcp add` la terminal PIDE los secretos con la escritura oculta; lo que
 *        se pega no se ve en pantalla y en el historial solo queda el nombre de la variable (`$JH_TOKEN`), nunca el
 *        valor. Todo va dentro de un subshell `( … )` (o de un bloque `& { … }` en PowerShell): las variables solo
 *        existen ahí dentro, así que desaparecen al terminar y TAMBIÉN si se cancela con Ctrl+C a mitad; no queda
 *        ningún secreto suelto en la sesión de la terminal.
 *
 * Va en el ámbito «user» (`--scope user`): las credenciales se guardan en la configuración privada de Claude Code
 * de la persona y NO en un fichero del proyecto (`.mcp.json`), que podría acabar en un repositorio. Las dos
 * cabeceras de Cloudflare Access solo se añaden para el titular y mientras el gateway esté detrás de Access.
 */
import { GATEWAY_DETRAS_DE_ACCESS, URL_PUBLICA } from "@/configuracion/sitio";

export const SISTEMAS = ["linux", "macos", "windows-powershell", "windows-bash"] as const;
export type SistemaOperativo = (typeof SISTEMAS)[number];

export const MODOS = ["simple", "oculto"] as const;
export type ModoComando = (typeof MODOS)[number];

export interface OpcionesComando {
  sistema: SistemaOperativo;
  modo: ModoComando;
  /** ¿Es el titular? Solo él necesita las cabeceras de Cloudflare Access. */
  titular: boolean;
  /** ¿El gateway está detrás de Access? Por defecto, lo que diga `GATEWAY_DETRAS_DE_ACCESS` (las pruebas lo fuerzan). */
  conAccess?: boolean;
}

export const OPCIONES_POR_DEFECTO: OpcionesComando = {
  sistema: "linux",
  modo: "simple",
  titular: false,
};

export const esSistema = (v: unknown): v is SistemaOperativo => SISTEMAS.includes(v as never);
export const esModo = (v: unknown): v is ModoComando => MODOS.includes(v as never);

/** Nombre de la terminal para la etiqueta de la caja del comando. */
export const terminalDe = (sistema: SistemaOperativo): string =>
  sistema === "windows-powershell"
    ? "PowerShell"
    : sistema === "macos"
      ? "zsh / bash"
      : "bash / zsh";

/** Sistema más probable según el navegador (solo es la opción inicial: la persona puede cambiarla). */
export function sistemaDetectado(agente: string): SistemaOperativo {
  if (/windows/i.test(agente)) return "windows-powershell";
  if (/macintosh|mac os/i.test(agente)) return "macos";
  return "linux";
}

/** Un secreto que el comando oculto pide en la terminal. */
interface Secreto {
  variable: string;
  etiqueta: string;
}

/** Marcadores del comando simple y secretos del oculto, en el orden en que se piden. */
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
  // Valor de cada cabecera: el marcador (simple) o la variable que rellenó la terminal (oculto).
  const valor = (marcador: string, variable: string) => (oculto ? `$${variable}` : marcador);
  const cabecera = (nombre: string, v: string) => ` --header "${nombre}: ${v}"`;
  const llamada =
    base +
    cabeceras.map((c) => cabecera(c.nombre, valor(c.marcador, c.variable))).join("") +
    cabecera("Authorization", `Bearer ${valor("<TOKEN>", "JH_TOKEN")}`);

  if (!oculto) return llamada;

  const variables = secretos.map((s) => s.variable);
  if (ps) {
    // Read-Host -AsSecureString no muestra lo que se escribe (como mucho asteriscos); se convierte a texto solo
    // para pasarlo a `claude`, y las variables se borran al terminar.
    const pedir = (s: Secreto) =>
      `$${s.variable} = [System.Net.NetworkCredential]::new("", (Read-Host "${s.etiqueta} (oculto)" -AsSecureString)).Password; `;
    return `& { ${secretos.map(pedir).join("")}${llamada}; Remove-Variable ${variables.join(", ")} }`;
  }
  // bash y zsh: `read -rs` no muestra lo que se escribe (y restaura la terminal si se cancela con Ctrl+C).
  const pedir = (s: Secreto) => `printf "${s.etiqueta} (oculto): "; read -rs ${s.variable}; echo; `;
  // El `trap` restaura la escritura y sale si se cancela con Ctrl+C: sin él, zsh (la terminal de macOS) podía dejar
  // la terminal sin mostrar lo que se escribe.
  return `( trap 'stty echo; exit 130' INT; ${secretos.map(pedir).join("")}${llamada}; unset ${variables.join(" ")} )`;
}
