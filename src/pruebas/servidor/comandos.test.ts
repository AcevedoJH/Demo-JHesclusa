// @vitest-environment node
// Comandos de administración: crear al titular y registrar servidores MCP (con PGlite y un MCP falso).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { almacenClaveDatosBd } from "@/servidor/bd/almacenClaveDatos";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { crearAuth } from "@/servidor/auth/auth";
import { leerArgumentos } from "@/servidor/cli/argumentos";
import { comandoServidor, comandoTitular, type EntornoCli } from "@/servidor/cli/comandos";
import { Boveda } from "@/servidor/secretos/boveda";
import { generarClave } from "@/servidor/secretos/cifrado";
import { ProveedorSecretosEntorno } from "@/servidor/secretos/proveedorEntorno";
import { CLAVE_PRUEBA, SECRETO_PRUEBA } from "./ayudasAuth";
import { crearBdPrueba } from "./bdPrueba";
import { McpFalso, TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";

let bd: Bd;
let cerrar: () => Promise<void>;
let boveda: Boveda;
let mcp: McpFalso;
let dicho: string[];
let secretos: Record<string, string>;

function entorno(): EntornoCli {
  return {
    bd,
    boveda,
    // En las pruebas «el teclado» es un diccionario por etiqueta.
    secreto: async (etiqueta) => {
      const clave = Object.keys(secretos).find((k) => etiqueta.includes(k));
      if (!clave) throw new Error(`Secreto no previsto: ${etiqueta}`);
      return secretos[clave];
    },
    authConAltas: () =>
      crearAuth({
        bd,
        secreto: SECRETO_PRUEBA,
        urlBase: "http://localhost:3000",
        permitirAltas: true,
      }),
    decir: (l) => dicho.push(l),
  };
}
const orden = (...args: string[]) => leerArgumentos(args);

beforeEach(async () => {
  ({ bd, cerrar } = await crearBdPrueba());
  boveda = new Boveda(
    new ProveedorSecretosEntorno({ ENCRYPTION_KEY: generarClave().toString("base64") }),
    almacenClaveDatosBd(bd),
  );
  await boveda.iniciar();
  mcp = new McpFalso();
  await mcp.iniciar();
  dicho = [];
  secretos = {
    Contraseña: CLAVE_PRUEBA,
    ADMIN_TOKEN: TOKEN_ADMIN_PRUEBA,
    MCP_AUTH_TOKEN: TOKEN_MCP_PRUEBA,
  };
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrar();
});

const titular = () =>
  comandoTitular(
    entorno(),
    orden("titular", "--correo", "titular@ejemplo.com", "--nombre", "Titular"),
  );
const servidor = (...extra: string[]) =>
  comandoServidor(
    entorno(),
    orden(
      "servidor",
      "--nombre",
      "Instagram",
      "--slug",
      "instagram",
      "--url-admin",
      mcp.url,
      ...extra,
    ),
  );

describe("comando titular", () => {
  it("crea al titular y avisa de que active el 2FA; repetirlo no cambia nada", async () => {
    await titular();
    expect(dicho.join("\n")).toMatch(/Titular creado[\s\S]*2FA/);
    const [t] = await bd.select().from(user);
    expect(t).toMatchObject({ email: "titular@ejemplo.com", rol: "owner" });
    dicho = [];
    await titular();
    expect(dicho.join("\n")).toMatch(/Ya existía/);
    expect(await bd.select().from(user)).toHaveLength(1);
  });

  it("la contraseña corta se rechaza y no deja cuenta a medias; faltan datos → error claro", async () => {
    secretos.Contraseña = "corta";
    await expect(titular()).rejects.toThrow();
    expect(await bd.select().from(user)).toHaveLength(0);
    await expect(comandoTitular(entorno(), orden("titular", "--nombre", "X"))).rejects.toThrow(
      "--correo",
    );
  });

  it("la contraseña NO queda en ningún mensaje ni en la auditoría", async () => {
    await titular();
    expect(dicho.join("\n")).not.toContain(CLAVE_PRUEBA);
    expect(JSON.stringify(await bd.select().from(auditoria))).not.toContain(CLAVE_PRUEBA);
  });
});

describe("comando servidor", () => {
  it("sin titular no hace nada y lo explica", async () => {
    await expect(servidor()).rejects.toThrow(/titular/);
  });

  it("comprueba que el MCP responde con ese token y lo registra con el token cifrado", async () => {
    await titular();
    await servidor("--token-emitido", "2026-11-01");
    expect(dicho.join("\n")).toMatch(/El servidor responde: mcp-falso 1\.3\.0/);
    const [fila] = await bd.select().from(servidoresMcp);
    expect(fila).toMatchObject({
      slug: "instagram",
      tipo: "approval-queue",
      origen: "platform",
      tokenExternoEmitidoEn: "2026-11-01",
    });
    expect(fila.tokenAdminCifrado).not.toContain(TOKEN_ADMIN_PRUEBA);
    expect(boveda.descifrar(fila.tokenAdminCifrado, `servidor:${fila.id}:token_admin`)).toBe(
      TOKEN_ADMIN_PRUEBA,
    );
    expect(dicho.join("\n")).not.toContain(TOKEN_ADMIN_PRUEBA);
    expect((await bd.select().from(auditoria)).map((f) => f.accion)).toContain(
      "servidor.registrar",
    );
  });

  it("repetirlo actualiza el servidor (rotar el token) sin crear otro", async () => {
    await titular();
    await servidor();
    const nuevoToken = "n".repeat(40);
    mcp.token = nuevoToken;
    secretos.ADMIN_TOKEN = nuevoToken;
    dicho = [];
    await servidor();
    expect(dicho.join("\n")).toMatch(/actualizado/);
    const filas = await bd.select().from(servidoresMcp);
    expect(filas).toHaveLength(1);
    expect(
      boveda.descifrar(filas[0].tokenAdminCifrado, `servidor:${filas[0].id}:token_admin`),
    ).toBe(nuevoToken);
  });

  it("con un token equivocado NO registra nada (a no ser que se pida --sin-comprobar)", async () => {
    await titular();
    secretos.ADMIN_TOKEN = "x".repeat(40);
    const original = console.error;
    console.error = () => undefined;
    try {
      await expect(servidor()).rejects.toThrow(/No se pudo comprobar/);
      expect(await bd.select().from(servidoresMcp)).toHaveLength(0);
      await servidor("--sin-comprobar");
      expect(await bd.select().from(servidoresMcp)).toHaveLength(1);
    } finally {
      console.error = original;
    }
  });

  it("valida la dirección y el token antes de guardar nada", async () => {
    await titular();
    secretos.ADMIN_TOKEN = "corto";
    await expect(servidor("--sin-comprobar")).rejects.toThrow(/32 caracteres/);
    secretos.ADMIN_TOKEN = TOKEN_ADMIN_PRUEBA;
    await expect(
      comandoServidor(
        entorno(),
        orden(
          "servidor",
          "--nombre",
          "X",
          "--slug",
          "valido",
          "--url-admin",
          "ftp://malo",
          "--sin-comprobar",
        ),
      ),
    ).rejects.toThrow(/http/);
    await expect(
      comandoServidor(
        entorno(),
        orden(
          "servidor",
          "--nombre",
          "X",
          "--slug",
          "X Mal",
          "--url-admin",
          mcp.url,
          "--sin-comprobar",
        ),
      ),
    ).rejects.toThrow(/slug/);
    expect(await bd.select().from(servidoresMcp)).toHaveLength(0);
    const [t] = await bd.select().from(user).where(eq(user.rol, "owner"));
    expect(t).toBeTruthy();
  });

  describe("endpoint MCP para el gateway (--url-mcp)", () => {
    it("lo comprueba (vivo y acepta el token) y guarda la dirección y el token CIFRADO con su propio contexto", async () => {
      await titular();
      await servidor("--url-mcp", mcp.url);
      expect(dicho.join("\n")).toMatch(/endpoint MCP está vivo y acepta el token/);
      const [fila] = await bd.select().from(servidoresMcp);
      expect(fila.urlMcp).toBe(mcp.url);
      expect(fila.tokenMcpCifrado).toBeTruthy();
      expect(fila.tokenMcpCifrado).not.toContain(TOKEN_MCP_PRUEBA);
      expect(boveda.descifrar(fila.tokenMcpCifrado!, `servidor:${fila.id}:token_mcp`)).toBe(
        TOKEN_MCP_PRUEBA,
      );
      // El contexto ata cada valor a su uso: el token del MCP NO se puede leer como si fuera el de administración.
      expect(() =>
        boveda.descifrar(fila.tokenMcpCifrado!, `servidor:${fila.id}:token_admin`),
      ).toThrow();
      expect(dicho.join("\n")).not.toContain(TOKEN_MCP_PRUEBA);
    });

    it("con un MCP_AUTH_TOKEN equivocado no registra nada", async () => {
      await titular();
      secretos.MCP_AUTH_TOKEN = "z".repeat(40);
      await expect(servidor("--url-mcp", mcp.url)).rejects.toThrow(
        /No se pudo comprobar el endpoint MCP \(rechaza el token\)/,
      );
      expect(await bd.select().from(servidoresMcp)).toHaveLength(0);
    });

    it("si el MCP no responde, no registra y lo explica; --sin-comprobar lo permite", async () => {
      await titular();
      const caido = new McpFalso();
      await caido.iniciar();
      const direccionCaida = caido.url;
      await caido.cerrar();
      await expect(
        comandoServidor(
          entorno(),
          orden(
            "servidor",
            "--nombre",
            "I",
            "--slug",
            "instagram",
            "--url-admin",
            mcp.url,
            "--url-mcp",
            direccionCaida,
          ),
        ),
      ).rejects.toThrow(/No se pudo comprobar el endpoint MCP \(no responde\)/);
      expect(await bd.select().from(servidoresMcp)).toHaveLength(0);
      await servidor("--url-mcp", direccionCaida, "--sin-comprobar");
      expect(await bd.select().from(servidoresMcp)).toHaveLength(1);
    });

    it("el token del MCP debe ser largo y distinto del de administración", async () => {
      await titular();
      secretos.MCP_AUTH_TOKEN = "corto";
      await expect(servidor("--url-mcp", mcp.url, "--sin-comprobar")).rejects.toThrow(
        /32 caracteres/,
      );
      secretos.MCP_AUTH_TOKEN = TOKEN_ADMIN_PRUEBA;
      await expect(servidor("--url-mcp", mcp.url, "--sin-comprobar")).rejects.toThrow(/distinto/);
      expect(await bd.select().from(servidoresMcp)).toHaveLength(0);
    });

    it("repetir el alta SIN --url-mcp conserva los datos del MCP ya guardados (rotar solo el ADMIN_TOKEN)", async () => {
      await titular();
      await servidor("--url-mcp", mcp.url);
      const [antes] = await bd.select().from(servidoresMcp);
      await servidor();
      const [despues] = await bd.select().from(servidoresMcp);
      expect(despues.urlMcp).toBe(antes.urlMcp);
      expect(despues.tokenMcpCifrado).toBe(antes.tokenMcpCifrado);
    });
  });
});
