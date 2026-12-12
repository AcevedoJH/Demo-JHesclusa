// @vitest-environment node
// Idioma de notificaciones (2026-12-11) y cuenta en las filas de «login fallido».
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { esperarAvisosIntentos, olvidarAvisosIntentos } from "@/servidor/seguridad/avisoIntentos";
import { ClientePrueba, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let buzon: MensajeCorreo[];

class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon = [];
  srv.correo = new EnviadorCaptura();
  olvidarAvisosIntentos();
});
afterEach(async () => {
  await cerrarBd();
});

const mala = { password: "clave-incorrecta-123" };

describe("login fallido: cuenta en la auditoría", () => {
  it("si el correo es de una cuenta, la fila lleva su id; si no, solo la IP y nada de lo escrito", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, ...mala });
    await c.pedir("POST /auth/login", { email: "nadie@ejemplo.com", ...mala });
    const [titular] = await bd.select().from(user).where(eq(user.email, CORREO_TITULAR));
    const filas = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "acceso.login_fallido"));
    expect(filas).toHaveLength(2);
    expect(filas.filter((f) => f.propietario === titular!.id)).toHaveLength(1);
    const sinCuenta = filas.find((f) => f.propietario === null)!;
    expect(JSON.stringify(sinCuenta)).not.toMatch(/nadie@ejemplo/);
  });
});

describe("ajuste «idioma de notificaciones»", () => {
  async function entrar() {
    const c = new ClientePrueba(srv);
    const r = await c.pedir("POST /auth/login", {
      email: CORREO_TITULAR,
      password: (await import("./ayudasHttp")).CLAVE_PRUEBA,
    });
    expect(r.status).toBe(200);
    return c;
  }

  it("se guarda, se lee, se puede quitar y rechaza valores raros", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /me/settings")).cuerpo.notification_language).toBeNull();
    let r = await c.pedir("PUT /me/settings", { notification_language: "en" });
    expect(r.cuerpo.notification_language).toBe("en");
    r = await c.pedir("PUT /me/settings", { trash_retention_days: 7 });
    expect(r.cuerpo.notification_language).toBe("en"); // otros cambios no lo tocan
    r = await c.pedir("PUT /me/settings", { notification_language: null });
    expect(r.cuerpo.notification_language).toBeNull();
    expect((await c.pedir("PUT /me/settings", { notification_language: "fr" })).status).toBe(422);
  });

  it("sin elegir, el correo sigue el idioma de la pantalla; elegido, manda la preferencia", async () => {
    const c = new ClientePrueba(srv);
    const fallar = (cabeceras: Record<string, string>) =>
      c.pedir("POST /auth/login", { email: CORREO_TITULAR, ...mala }, { cabeceras });
    const { Limitador } = await import("@/servidor/http/limitador");
    // El aviso por correo sale desde los 10 fallos (bloqueo de 5 min): se «espera» el primer bloqueo con un reloj propio.
    const diez = async () => {
      let t = Date.now();
      srv.limitador = new Limitador(() => t);
      for (let i = 0; i < 5; i++) await fallar({ "accept-language": "en" });
      t += 61_000;
      for (let i = 0; i < 5; i++) await fallar({ "accept-language": "en" });
    };
    await diez();
    await esperarAvisosIntentos();
    expect(buzon.at(-1)!.idioma).toBe("en"); // sin elegir: el de la pantalla

    // Con preferencia «es» y pantalla en inglés: sale en español.
    const [t] = await bd.select().from(user).where(eq(user.email, CORREO_TITULAR));
    const { ajustesUsuario } = await import("@/servidor/bd/esquema");
    await bd
      .update(ajustesUsuario)
      .set({ idiomaNotificaciones: "es" })
      .where(eq(ajustesUsuario.userId, t!.id));
    olvidarAvisosIntentos();
    await diez();
    await esperarAvisosIntentos();
    expect(buzon.at(-1)!.idioma).toBe("es");
  });
});

describe("correos del sistema: bilingües sin preferencia, de un solo idioma con ella", () => {
  const medida = {
    tipo: "suspend" as const,
    categoria: null,
    explicacion: null,
    avisosN: 0,
    urlPanel: "https://x.test",
  };
  const inact = { urlPanel: "https://x.test", fechaLimite: "2027-01-01", diasGracia: 14 };

  it("aviso de medida", async () => {
    const { componerAvisoMedida } = await import("@/servidor/correo/avisoMedida");
    expect(componerAvisoMedida(medida).texto).toMatch(/suspended[\s\S]*|suspendida/);
    expect(componerAvisoMedida(medida).asunto).toContain(" / ");
    const solo = componerAvisoMedida(medida, "en");
    expect(solo.asunto).toBe("Your JHesclusa account has been suspended");
    expect(solo.texto).not.toMatch(/suspendida/);
  });

  it("aviso de inactividad", async () => {
    const { componerAvisoInactividad } = await import("@/servidor/correo/avisoInactividad");
    expect(componerAvisoInactividad(inact).asunto).toContain(" / ");
    const es = componerAvisoInactividad(inact, "es");
    expect(es.asunto).not.toContain(" / ");
    expect(es.texto).not.toMatch(/Hello/);
    expect(componerAvisoInactividad(inact, "en").texto).not.toMatch(/Hola/);
  });
});
