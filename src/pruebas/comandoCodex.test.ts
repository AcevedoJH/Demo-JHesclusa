// "Connect Codex" commands: the token goes in an environment variable, never inside `codex mcp add` or the file.
import { describe, expect, it } from "vitest";
import { comandoAnadir, comandoVariable, configToml, VARIABLE_TOKEN } from "@/lib/comandoCodex";

describe("comandoCodex", () => {
  it("registra el servidor con --url y --bearer-token-env-var, sin ningún secreto", () => {
    const c = comandoAnadir("mi-servidor");
    expect(c).toMatch(
      /^codex mcp add jhesclusa-mi-servidor --url https:\/\/\S+\/mcp\/mi-servidor /,
    );
    expect(c).toContain(`--bearer-token-env-var ${VARIABLE_TOKEN}`);
    expect(c).not.toMatch(/Bearer|jhes_|<TOKEN>/);
  });

  it("variable sencilla: export en bash/zsh y $env: en PowerShell, con el marcador <TOKEN>", () => {
    expect(comandoVariable({ sistema: "linux", modo: "simple" })).toBe(
      `export ${VARIABLE_TOKEN}='<TOKEN>'`,
    );
    expect(comandoVariable({ sistema: "windows-powershell", modo: "simple" })).toBe(
      `$env:${VARIABLE_TOKEN} = "<TOKEN>"`,
    );
  });

  it("variable oculta: la terminal pide el token sin mostrarlo y no hay marcador", () => {
    const sh = comandoVariable({ sistema: "macos", modo: "oculto" });
    expect(sh).toContain(`read -rs ${VARIABLE_TOKEN}`);
    expect(sh).toContain(`export ${VARIABLE_TOKEN}`);
    expect(sh).not.toContain("<TOKEN>");
    const ps = comandoVariable({ sistema: "windows-powershell", modo: "oculto" });
    expect(ps).toContain("-AsSecureString");
    expect(ps).not.toContain("<TOKEN>");
  });

  it("config.toml: tabla del servidor con url y bearer_token_env_var; las cabeceras de Access solo para el titular", () => {
    const normal = configToml("s1", { titular: false, conAccess: true });
    expect(normal).toContain("[mcp_servers.jhesclusa-s1]");
    expect(normal).toContain(`bearer_token_env_var = "${VARIABLE_TOKEN}"`);
    expect(normal).not.toContain("CF-Access");
    expect(configToml("s1", { titular: true, conAccess: true })).toContain("env_http_headers");
    expect(configToml("s1", { titular: true, conAccess: false })).not.toContain("CF-Access");
  });
});
