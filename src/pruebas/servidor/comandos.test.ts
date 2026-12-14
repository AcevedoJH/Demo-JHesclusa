// @vitest-environment node
// Comandos de administración: crear al titular y registrar servidores MCP (con PGlite y un MCP falso).
import { activarDosFactoresDelTitular } from "./ayudasHttp";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { almacenClaveDatosBd } from "@/servidor/bd/almacenClaveDatos";
import { account, auditoria, servidoresMcp, session, twoFactor, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { crearAuth } from "@/servidor/auth/auth";
import { leerArgumentos } from "@/servidor/cli/argumentos";
import {
  comandoRestablecerClave,
  comandoRotarTokenMcp,
  comandoServidor,
  comandoTitular,
  comandoTokenInstagram,
  type EntornoCli,
} from "@/servidor/cli/comandos";
import { Boveda } from "@/servidor/secretos/boveda";
import { generarClave } from "@/servidor/secretos/cifrado";
import { ProveedorSecretosEntorno } from "@/servidor/secretos/proveedorEntorno";
import { CLAVE_PRUEBA, SECRETO_PRUEBA } from "./ayudasAuth";
import { crearBdPrueba } from "./bdPrueba";
import { serviciosMcp } from "@/servidor/bd/esquema";
import { clienteDelServicio, obtenerServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";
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
    expect(boveda.descifrar(fila.tokenAdminCifrado ?? "", `servidor:${fila.id}:token_admin`)).toBe(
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
      boveda.descifrar(filas[0].tokenAdminCifrado ?? "", `servidor:${filas[0].id}:token_admin`),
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

describe("comando restablecer-clave (emergencia del titular)", () => {
  const NUEVA = "Otra-Clave-Segura-2026";
  const restablecer = (...extra: string[]) =>
    comandoRestablecerClave(
      entorno(),
      orden("restablecer-clave", "--correo", "titular@ejemplo.com", ...extra),
    );
  const auth = () => crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: "http://localhost:3000" });
  const entrar = (password: string) =>
    auth().api.signInEmail({ body: { email: "titular@ejemplo.com", password } });

  it("pone la nueva contraseña: la nueva entra y la vieja ya no", async () => {
    await titular();
    secretos.Contraseña = NUEVA;
    await restablecer();
    expect(dicho.join("\n")).toMatch(/Contraseña restablecida/);
    expect((await entrar(NUEVA)).user.email).toBe("titular@ejemplo.com");
    await expect(entrar(CLAVE_PRUEBA)).rejects.toThrow();
  });

  it("cierra TODAS las sesiones abiertas", async () => {
    await titular();
    await entrar(CLAVE_PRUEBA);
    await entrar(CLAVE_PRUEBA);
    expect((await bd.select().from(session)).length).toBeGreaterThan(0);
    secretos.Contraseña = NUEVA;
    await restablecer();
    expect(await bd.select().from(session)).toHaveLength(0);
  });

  it("la guarda como hash argon2id, nunca en claro, y no sale en mensajes ni en la auditoría", async () => {
    await titular();
    secretos.Contraseña = NUEVA;
    await restablecer();
    const [cuenta] = await bd.select().from(account).where(eq(account.providerId, "credential"));
    expect(cuenta.password).toMatch(/^\$argon2id\$/);
    expect(cuenta.password).not.toContain(NUEVA);
    expect(dicho.join("\n")).not.toContain(NUEVA);
    const acciones = await bd.select().from(auditoria);
    expect(acciones.map((f) => f.accion)).toContain("titular.restablecer_clave");
    expect(JSON.stringify(acciones)).not.toContain(NUEVA);
  });

  it("rechaza una contraseña corta sin cambiar nada", async () => {
    await titular();
    secretos.Contraseña = "corta";
    await expect(restablecer()).rejects.toThrow(/al menos 12/);
    expect((await entrar(CLAVE_PRUEBA)).user.email).toBe("titular@ejemplo.com");
  });

  it("por teclado la pide dos veces y, si no coinciden, no cambia nada; con --clave-file no repite", async () => {
    await titular();
    const pedidos: string[] = [];
    const respuestas = [NUEVA, "otra-distinta-123456"];
    const e: EntornoCli = {
      ...entorno(),
      secreto: async (etiqueta, fichero) => {
        pedidos.push(`${etiqueta}|${fichero ?? ""}`);
        return respuestas[pedidos.length - 1] ?? NUEVA;
      },
    };
    await expect(
      comandoRestablecerClave(e, orden("restablecer-clave", "--correo", "titular@ejemplo.com")),
    ).rejects.toThrow(/no coinciden/);
    expect(pedidos).toHaveLength(2);
    expect((await entrar(CLAVE_PRUEBA)).user.email).toBe("titular@ejemplo.com");
    pedidos.length = 0;
    await comandoRestablecerClave(
      e,
      orden("restablecer-clave", "--correo", "titular@ejemplo.com", "--clave-file", "/x/clave"),
    );
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toContain("/x/clave");
  });

  it("solo vale para el titular: un correo desconocido o de otra persona da error y no toca nada", async () => {
    await titular();
    await expect(
      comandoRestablecerClave(
        entorno(),
        orden("restablecer-clave", "--correo", "nadie@ejemplo.com"),
      ),
    ).rejects.toThrow(/titular con ese correo/);
    await bd.update(user).set({ rol: "user" }).where(eq(user.email, "titular@ejemplo.com"));
    secretos.Contraseña = NUEVA;
    await expect(restablecer()).rejects.toThrow(/titular con ese correo/);
    expect((await entrar(CLAVE_PRUEBA)).user.email).toBe("titular@ejemplo.com");
    await expect(comandoRestablecerClave(entorno(), orden("restablecer-clave"))).rejects.toThrow(
      "--correo",
    );
  });

  it("el 2FA se conserva salvo que se pida --quitar-2fa; entonces se desactiva y queda anotado", async () => {
    await titular();
    const [t] = await bd.select().from(user);
    await bd.insert(twoFactor).values({ id: "tf1", secret: "x", backupCodes: "y", userId: t.id });
    await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, t.id));
    await activarDosFactoresDelTitular(bd);
    secretos.Contraseña = NUEVA;

    await restablecer();
    expect(await bd.select().from(twoFactor)).toHaveLength(1);
    expect(dicho.join("\n")).toMatch(/2FA se conserva/);

    dicho = [];
    await restablecer("--quitar-2fa");
    expect(await bd.select().from(twoFactor)).toHaveLength(0);
    const [despues] = await bd.select().from(user);
    expect(despues.twoFactorEnabled).toBe(false);
    expect(dicho.join("\n")).toMatch(/2FA desactivado/);
    expect((await bd.select().from(auditoria)).map((f) => f.accion)).toContain(
      "titular.restablecer_clave_sin_2fa",
    );
  });
});

describe("comando token-instagram (caducidad del token)", () => {
  const token = (...extra: string[]) =>
    comandoTokenInstagram(entorno(), orden("token-instagram", ...extra));
  const hace = (dias: number) =>
    new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);

  it("sin servidores lo dice; con uno sin fecha avisa de que el panel NO avisará", async () => {
    await expect(token()).rejects.toThrow(/Todavía no hay ningún servidor/);
    await titular();
    await servidor();
    await token();
    expect(dicho.join("\n")).toMatch(/SIN fecha de emisión[\s\S]*NO avisará/);
  });

  it("muestra la fecha anotada y los días que quedan", async () => {
    await titular();
    await servidor("--token-emitido", hace(20));
    await token();
    expect(dicho.join("\n")).toContain(`token emitido el ${hace(20)}`);
    expect(dicho.join("\n")).toMatch(/caduca en 40 días/);
  });

  it("--emitido anota o corrige la fecha sin pedir ningún secreto y queda en la auditoría", async () => {
    await titular();
    await servidor();
    secretos = {}; // si pidiera un secreto, la prueba fallaría
    await token("--emitido", hace(5));
    const [fila] = await bd.select().from(servidoresMcp);
    expect(fila.tokenExternoEmitidoEn).toBe(hace(5));
    expect(dicho.join("\n")).toMatch(/Fecha anotada[\s\S]*caduca en 55 días/);
    expect((await bd.select().from(auditoria)).map((f) => f.accion)).toContain(
      "servidor.token_emitido",
    );
  });

  it("rechaza fechas mal escritas, inexistentes o futuras, y servidores que no existen", async () => {
    await titular();
    await servidor();
    for (const mala of ["01/12/2026", "2026-02-30", "mañana"])
      await expect(token("--emitido", mala), mala).rejects.toThrow(/AAAA-MM-DD/);
    const futura = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    await expect(token("--emitido", futura)).rejects.toThrow(/futura/);
    await expect(token("--slug", "no-existe")).rejects.toThrow(/no-existe/);
    expect((await bd.select().from(servidoresMcp))[0].tokenExternoEmitidoEn).toBeNull();
  });
});

describe("comando rotar-token-mcp (secreto maestro del MCP multiuso)", () => {
  let mf: McpMultiusoFalso;
  beforeEach(async () => {
    mf = new McpMultiusoFalso();
    await mf.iniciar();
    secretos = { "ADMIN_TOKEN NUEVO": MAESTRO_PRUEBA };
  });
  afterEach(async () => {
    await mf.cerrar();
  });
  const rotar = (...extra: string[]) =>
    comandoRotarTokenMcp(entorno(), orden("rotar-token-mcp", ...extra));
  const alta = () =>
    rotar(
      "--url-admin",
      mf.url,
      "--url-mcp",
      "http://multipurpose-mcp:3000",
      "--rotado",
      "2026-12-01",
    );

  it("el servicio nuevo pide las dos direcciones; con ellas se da de alta cifrado y se audita", async () => {
    await expect(rotar()).rejects.toThrow(/--url-admin y --url-mcp/);
    await alta();
    const fila = await obtenerServicioMcp(bd, SLUG_MULTIUSO);
    expect(fila?.rotadoEn).toBe("2026-12-01");
    expect(JSON.stringify(fila)).not.toContain(MAESTRO_PRUEBA);
    expect(dicho.join("\n")).toMatch(
      /dado de alta[\s\S]*envíos en vuelo ahora: 0[\s\S]*seguro reiniciar/,
    );
    expect((await bd.select().from(auditoria)).map((f) => f.accion)).toContain("servicio_mcp.alta");
    expect(dicho.join("\n")).not.toContain(MAESTRO_PRUEBA);
  });

  it("si el MCP aún no acepta el secreto nuevo NO lo guarda (el panel no se queda sin acceso)", async () => {
    await alta();
    secretos = { "ADMIN_TOKEN NUEVO": "z".repeat(40) };
    await expect(rotar()).rejects.toThrow(/no acepta ese secreto/);
    const fila = await obtenerServicioMcp(bd, SLUG_MULTIUSO);
    expect((await clienteDelServicio(boveda, fila!).estado()).admin_token.max_age_days).toBe(30);
  });

  it("rotar con el MCP ya cambiado: actualiza la fila (versión +1) y avisa si hay envíos en vuelo", async () => {
    await alta();
    mf.enVuelo = { total: 2, instagram: 1, webhook: 1, email: 0 };
    dicho = [];
    await rotar("--rotado", "2026-12-08");
    const [fila] = await bd.select().from(serviciosMcp);
    expect(fila?.version).toBe(2);
    expect(fila?.rotadoEn).toBe("2026-12-08");
    expect(dicho.join("\n")).toMatch(/rotado[\s\S]*en vuelo ahora: 2[\s\S]*NO reinicies/);
    expect((await bd.select().from(auditoria)).map((f) => f.accion)).toContain(
      "servicio_mcp.rotacion",
    );
  });

  it("--estado solo informa (no pide secretos ni cambia nada) y señala la rotación a medias", async () => {
    await alta();
    mf.estadoToken.next_configured = true;
    mf.estadoToken.next_stale = true;
    secretos = {};
    dicho = [];
    await rotar("--estado");
    expect(dicho.join("\n")).toMatch(/fecha anotada[\s\S]*A MEDIAS/);
    expect((await obtenerServicioMcp(bd, SLUG_MULTIUSO))?.version).toBe(1);
  });

  it("--solo-fecha corrige la fecha sin tocar el secreto; rechaza fechas futuras o inexistentes", async () => {
    await alta();
    secretos = {};
    await rotar("--solo-fecha", "--rotado", "2026-12-05");
    const fila = await obtenerServicioMcp(bd, SLUG_MULTIUSO);
    expect(fila?.rotadoEn).toBe("2026-12-05");
    expect(fila?.version).toBe(1);
    await expect(rotar("--solo-fecha", "--rotado", "2999-01-01")).rejects.toThrow(/futura/);
    await expect(rotar("--solo-fecha", "--rotado", "2026-13-45")).rejects.toThrow(/AAAA-MM-DD/);
    await expect(rotar("--solo-fecha")).rejects.toThrow(/--rotado/);
  });
});
