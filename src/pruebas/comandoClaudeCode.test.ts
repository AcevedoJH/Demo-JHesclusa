import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  comandoConectar,
  MODOS,
  SISTEMAS,
  sistemaDetectado,
  terminalDe,
} from "@/lib/comandoClaudeCode";
import { URL_PUBLICA } from "@/configuracion/sitio";

const SECRETO_ID = "CFID-abc123";
const SECRETO_CF = "CFSEC-xyz789";
const TOKEN = "TOKEN-qwe456";

describe("comandoConectar con el gateway SIN Access (situación actual)", () => {
  it("ni el titular ve cabeceras de Cloudflare: solo el token de gateway", () => {
    for (const sistema of SISTEMAS) {
      for (const modo of MODOS) {
        const c = comandoConectar("instagram", { sistema, modo, titular: true });
        expect(c).not.toContain("CF-Access");
        expect(c).toContain('--header "Authorization: Bearer ');
      }
    }
  });
});

describe("comandoConectar: todas las combinaciones de sistema y tipo", () => {
  for (const sistema of SISTEMAS) {
    for (const titular of [false, true]) {
      it(`${sistema} · ${titular ? "titular" : "persona normal"}: dirección, ámbito y cabeceras correctas`, () => {
        for (const modo of MODOS) {
          const c = comandoConectar("instagram", { sistema, modo, titular, conAccess: true });
          expect(c).toContain(`${URL_PUBLICA}/mcp/instagram`);
          expect(c).toContain("--scope user --transport http jhesclusa-instagram");
          expect(c).toContain('--header "Authorization: Bearer ');
          // Cloudflare solo para el titular.
          expect(c.includes("CF-Access-Client-Id")).toBe(titular);
          expect(c.includes("CF-Access-Client-Secret")).toBe(titular);
          // Nunca una clave de Anthropic ni un valor real de secreto.
          expect(c).not.toMatch(/ANTHROPIC|sk-ant|jhes_/i);
        }
      });
    }

    it(`${sistema}: el sencillo es UNA línea con marcadores y el oculto no lleva marcadores`, () => {
      const simple = comandoConectar("instagram", {
        sistema,
        modo: "simple",
        titular: true,
        conAccess: true,
      });
      expect(simple).not.toContain("\n");
      expect(simple).toContain("<TOKEN>");
      expect(simple).toContain("<CF_CLIENT_ID>");
      expect(simple).toContain("<CF_CLIENT_SECRET>");
      const oculto = comandoConectar("instagram", {
        sistema,
        modo: "oculto",
        titular: true,
        conAccess: true,
      });
      expect(oculto).not.toContain("\n");
      expect(oculto).not.toMatch(/<TOKEN>|<CF_CLIENT/);
      // El valor de cada secreto solo aparece como variable, nunca escrito.
      expect(oculto).toContain("$JH_TOKEN");
      expect(oculto).toContain("$JH_CF_ID");
      expect(oculto).toContain("$JH_CF_SECRETO");
      // Todo va aislado (subshell / bloque de script) y las variables se borran al terminar.
      expect(oculto).toMatch(/^(\( trap 'stty echo; exit 130' INT; |& \{ )/);
      expect(oculto).toMatch(
        /unset JH_CF_ID JH_CF_SECRETO JH_TOKEN|Remove-Variable JH_CF_ID, JH_CF_SECRETO, JH_TOKEN/,
      );
    });
  }

  it("bash/zsh usan `read -rs`; PowerShell usa Read-Host -AsSecureString", () => {
    for (const sistema of ["linux", "macos", "windows-bash"] as const) {
      const c = comandoConectar("x", { sistema, modo: "oculto" });
      expect(c).toContain("read -rs JH_TOKEN");
      expect(c).not.toContain("Read-Host");
    }
    const ps = comandoConectar("x", { sistema: "windows-powershell", modo: "oculto" });
    expect(ps).toContain("Read-Host");
    expect(ps).toContain("-AsSecureString");
    expect(ps).not.toContain("read -rs");
  });

  it("por defecto: Linux, sencillo, sin Cloudflare", () => {
    const c = comandoConectar("x");
    expect(c).toBe(
      `claude mcp add --scope user --transport http jhesclusa-x ${URL_PUBLICA}/mcp/x --header "Authorization: Bearer <TOKEN>"`,
    );
  });

  it("detecta el sistema por el navegador y nombra la terminal", () => {
    expect(sistemaDetectado("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(
      "windows-powershell",
    );
    expect(sistemaDetectado("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe("macos");
    expect(sistemaDetectado("Mozilla/5.0 (X11; Linux x86_64)")).toBe("linux");
    expect(terminalDe("windows-powershell")).toBe("PowerShell");
  });
});

/**
 * Ejecución REAL en bash con un `claude` falso que anota los argumentos que recibe: comprueba que el comando
 * (sencillo con los marcadores sustituidos, y oculto leyendo los secretos de la entrada) llama a `claude` con
 * exactamente lo esperado. Se omite si no hay bash. (zsh y PowerShell se verifican aparte, en una terminal real:
 * ver doc 25.)
 */
const hayBash = spawnSync("bash", ["-c", "true"]).status === 0;

function ejecutarEnBash(comando: string, entrada: string): string[] {
  const dir = mkdtempSync(join(tmpdir(), "jh-cc-"));
  const salida = join(dir, "args.txt");
  const falso = join(dir, "claude");
  writeFileSync(falso, `#!/bin/sh\nfor a in "$@"; do printf '%s\\n' "$a"; done > "${salida}"\n`);
  chmodSync(falso, 0o755);
  const r = spawnSync("bash", ["-c", comando], {
    input: entrada,
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
    encoding: "utf8",
  });
  expect(r.status).toBe(0);
  return readFileSync(salida, "utf8").trimEnd().split("\n");
}

describe.skipIf(!hayBash)("comandoConectar ejecutado de verdad en bash", () => {
  for (const titular of [false, true]) {
    const quien = titular ? "titular" : "persona normal";
    it(`sencillo (${quien}): con los marcadores sustituidos llama a claude con los valores`, () => {
      const c = comandoConectar("instagram", {
        sistema: "linux",
        modo: "simple",
        titular,
        conAccess: true,
      })
        .replace("<CF_CLIENT_ID>", SECRETO_ID)
        .replace("<CF_CLIENT_SECRET>", SECRETO_CF)
        .replace("<TOKEN>", TOKEN);
      const args = ejecutarEnBash(c, "");
      expect(args).toContain("jhesclusa-instagram");
      expect(args).toContain(`Authorization: Bearer ${TOKEN}`);
      expect(args.includes(`CF-Access-Client-Id: ${SECRETO_ID}`)).toBe(titular);
    });

    it(`oculto (${quien}): lee los secretos de la entrada, los pasa a claude y no deja variables`, () => {
      const c = comandoConectar("instagram", {
        sistema: "linux",
        modo: "oculto",
        titular,
        conAccess: true,
      });
      const entrada = titular ? `${SECRETO_ID}\n${SECRETO_CF}\n${TOKEN}\n` : `${TOKEN}\n`;
      const args = ejecutarEnBash(
        `${c}; echo "tras:[$JH_TOKEN$JH_CF_ID$JH_CF_SECRETO]" >&2`,
        entrada,
      );
      expect(args).toContain("jhesclusa-instagram");
      expect(args).toContain(`Authorization: Bearer ${TOKEN}`);
      if (titular) {
        expect(args).toContain(`CF-Access-Client-Id: ${SECRETO_ID}`);
        expect(args).toContain(`CF-Access-Client-Secret: ${SECRETO_CF}`);
      }
      // Ninguno de los argumentos lleva una variable sin expandir.
      expect(args.join("\n")).not.toContain("$");
    });
  }
});
