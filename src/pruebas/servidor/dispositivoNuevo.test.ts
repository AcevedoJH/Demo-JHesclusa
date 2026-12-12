// @vitest-environment node
// Aviso de DISPOSITIVO NUEVO: cookie aleatoria por navegador, solo su huella en la base de datos, correo al entrar
// desde un navegador desconocido (no en el primero de la cuenta) y nunca la IP ni el User-Agent entero.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_DISPOSITIVOS, resumirAgente } from "@/servidor/cuentas/dispositivos";
import { auditoria, dispositivos, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrar: () => Promise<void>;
const buzon: MensajeCorreo[] = [];
class Captura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0";
const CHROME_WIN =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

beforeEach(async () => {
  ({ srv, bd, cerrar } = await crearServidorPrueba());
  srv.correo = new Captura();
  buzon.length = 0;
});
afterEach(() => cerrar());

const entrar = (c: ClientePrueba, userAgent: string) =>
  c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA }, { userAgent });
const avisos = () => buzon.filter((m) => m.tipo === "new_device");

describe("aviso de dispositivo nuevo", () => {
  it("el primer dispositivo de la cuenta recibe cookie pero NO manda aviso", async () => {
    const r = await entrar(new ClientePrueba(srv), FIREFOX);
    expect(r.status).toBe(200);
    expect(r.cabeceras.getSetCookie().some((c) => c.startsWith("jah_dispositivo="))).toBe(true);
    expect(avisos()).toHaveLength(0);
    expect(await bd.select().from(dispositivos)).toHaveLength(1);
  });

  it("quien ya tenía una sesión abierta ANTES de que existiera el aviso (sin filas) sí avisa en su primer registro", async () => {
    const antiguo = new ClientePrueba(srv);
    await entrar(antiguo, FIREFOX);
    // Se simula la situación previa al despliegue: la sesión sigue abierta pero no hay dispositivos guardados.
    await bd.delete(dispositivos);
    buzon.length = 0;
    await entrar(new ClientePrueba(srv), CHROME_WIN);
    expect(avisos()).toHaveLength(1);
    expect(avisos()[0]!.html).toContain("Chrome en Windows");
  });

  it("el mismo navegador (con su cookie) no vuelve a avisar ni a crear filas", async () => {
    const c = new ClientePrueba(srv);
    await entrar(c, FIREFOX);
    await entrar(c, FIREFOX);
    expect(avisos()).toHaveLength(0);
    expect(await bd.select().from(dispositivos)).toHaveLength(1);
  });

  it("un navegador sin cookie propia avisa por correo, con HTML y sin IP ni User-Agent completo", async () => {
    await entrar(new ClientePrueba(srv), FIREFOX);
    await new ClientePrueba(srv).pedir(
      "POST /auth/login",
      { email: CORREO_TITULAR, password: CLAVE_PRUEBA },
      { userAgent: CHROME_WIN, ip: "203.0.113.77" },
    );
    const [m] = avisos();
    expect(m).toBeDefined();
    expect(m!.para).toBe(CORREO_TITULAR);
    expect(m!.html).toContain("Chrome en Windows");
    expect(m!.texto).toContain("Chrome en Windows");
    expect(m!.texto + m!.html).not.toContain("203.0.113.77");
    expect(m!.texto + m!.html).not.toContain("AppleWebKit");
    expect(m!.texto).toContain("/forgot-password"); // el botón del HTML solo sale con https (producción)
    expect(await bd.select().from(dispositivos)).toHaveLength(2);
  });

  it("en la base solo hay huellas (no la cookie), y la auditoría no lleva el navegador", async () => {
    const c = new ClientePrueba(srv);
    const r = await entrar(c, FIREFOX);
    const valor = r.cabeceras
      .getSetCookie()
      .find((x) => x.startsWith("jah_dispositivo="))!
      .split(";")[0]!
      .split("=")[1]!;
    const filas = await bd.select().from(dispositivos);
    expect(JSON.stringify(filas)).not.toContain(valor);
    expect(filas[0]!.resumen).toBe("Firefox en Linux");
    await entrar(new ClientePrueba(srv), CHROME_WIN);
    const a = (await bd.select().from(auditoria)).filter(
      (x) => x.accion === "acceso.dispositivo_nuevo",
    );
    expect(a).toHaveLength(1);
    expect(JSON.stringify(a)).not.toMatch(/Chrome|Windows/);
  });

  it("una cookie inventada o de otra persona no cuenta como conocida", async () => {
    await entrar(new ClientePrueba(srv), FIREFOX);
    const c = new ClientePrueba(srv);
    const r = await c.pedir(
      "POST /auth/login",
      { email: CORREO_TITULAR, password: CLAVE_PRUEBA },
      { userAgent: FIREFOX, cookie: "jah_dispositivo=" + "a".repeat(43) },
    );
    expect(r.status).toBe(200);
    expect(avisos()).toHaveLength(1);
  });

  it("si el correo falla, el acceso funciona igual", async () => {
    await entrar(new ClientePrueba(srv), FIREFOX);
    srv.correo = {
      enviar: async () => {
        throw new Error("sin proveedor");
      },
    };
    expect((await entrar(new ClientePrueba(srv), CHROME_WIN)).status).toBe(200);
  });

  it("guarda como máximo 20 dispositivos por persona", async () => {
    for (let i = 0; i < MAX_DISPOSITIVOS + 3; i++) await entrar(new ClientePrueba(srv), FIREFOX);
    const [u] = await bd.select().from(user).where(eq(user.email, CORREO_TITULAR));
    expect(
      (await bd.select().from(dispositivos).where(eq(dispositivos.userId, u!.id))).length,
    ).toBe(MAX_DISPOSITIVOS);
  });
});

describe("resumirAgente", () => {
  it("resume navegador y sistema, y no revienta con basura", () => {
    expect(resumirAgente(FIREFOX)).toBe("Firefox en Linux");
    expect(resumirAgente(CHROME_WIN)).toBe("Chrome en Windows");
    expect(resumirAgente("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Safari/604")).toBe(
      "Safari en iOS",
    );
    // Edge en móvil se anuncia como «EdgA» (Android) o «EdgiOS» (iPhone), no como «Edg».
    expect(
      resumirAgente(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 EdgA/120.0",
      ),
    ).toBe("Edge en Android");
    expect(
      resumirAgente(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605 Version/17 Mobile/15E148 EdgiOS/120.0",
      ),
    ).toBe("Edge en iOS");
    expect(resumirAgente(null)).toBe("Navegador desconocido");
    expect(resumirAgente("x".repeat(5000)).length).toBeLessThanOrEqual(60);
  });
});
