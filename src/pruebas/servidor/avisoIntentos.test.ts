// @vitest-environment node
// Aviso por correo cuando la cuenta se bloquea por contraseñas incorrectas (2026-12-11).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { esperarAvisosIntentos, olvidarAvisosIntentos } from "@/servidor/seguridad/avisoIntentos";
import { Limitador } from "@/servidor/http/limitador";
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

async function fallar(correo: string, veces: number) {
  const c = new ClientePrueba(srv);
  for (let i = 0; i < veces; i++) {
    await c.pedir("POST /auth/login", { email: correo, password: "clave-incorrecta-123" });
  }
  await esperarAvisosIntentos();
}

/** Limitador con reloj propio: permite «esperar» el bloqueo de 1 min para llegar a los 10 fallos. */
function conReloj() {
  let t = Date.now();
  srv.limitador = new Limitador(() => t);
  return (ms: number) => {
    t += ms;
  };
}

describe("aviso de intentos fallidos", () => {
  it("5 fallos (bloqueo de 1 min) NO mandan correo; los 10 (bloqueo de 5 min) mandan UNO, sin IP", async () => {
    const avanzar = conReloj();
    await fallar(CORREO_TITULAR, 5);
    expect(buzon).toHaveLength(0);
    avanzar(61_000);
    await fallar(CORREO_TITULAR, 5);
    expect(buzon).toHaveLength(1);
    expect(buzon[0]!.para).toBe(CORREO_TITULAR);
    expect(buzon[0]!.texto).toMatch(/varias veces seguidas/);
    expect(buzon[0]!.texto).toMatch(/5 min/);
    expect(buzon[0]!.texto).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    const [f] = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "acceso.bloqueo_por_intentos"));
    expect(f).toBeTruthy();
  });

  it("como mucho uno por hora: el siguiente bloqueo grande no manda otro correo", async () => {
    const avanzar = conReloj();
    await fallar(CORREO_TITULAR, 5);
    avanzar(61_000);
    await fallar(CORREO_TITULAR, 5);
    expect(buzon).toHaveLength(1);
    avanzar(301_000);
    await fallar(CORREO_TITULAR, 5); // 15 fallos: bloqueo de 15 min
    expect(buzon).toHaveLength(1);
  });

  it("una cuenta que no existe no recibe nada y la respuesta es la misma", async () => {
    const c = new ClientePrueba(srv);
    let ultimo = 0;
    for (let i = 0; i < 5; i++)
      ultimo = (
        await c.pedir("POST /auth/login", { email: "nadie@ejemplo.com", password: "x".repeat(14) })
      ).status;
    await esperarAvisosIntentos();
    expect(buzon).toHaveLength(0);
    expect(ultimo).toBe(429); // el 5.º fallo ya dice cuánto esperar, exista o no la cuenta
  });

  it("también va al correo de recuperación confirmado, si es otro", async () => {
    await bd
      .update(user)
      .set({ correoRecuperacion: "respaldo@ejemplo.com", correoRecuperacionVerificado: true })
      .where(eq(user.email, CORREO_TITULAR));
    const avanzar = conReloj();
    await fallar(CORREO_TITULAR, 5);
    avanzar(61_000);
    await fallar(CORREO_TITULAR, 5);
    expect(buzon.map((m) => m.para).sort()).toEqual(
      [CORREO_TITULAR, "respaldo@ejemplo.com"].sort(),
    );
  });
});

describe("el bloqueo dice cuánto esperar y cuántos intentos van", () => {
  it("el 5.º fallo ya responde 429 con Retry-After y failed_attempts; los siguientes también; otra cuenta, no", async () => {
    const c = new ClientePrueba(srv);
    const intento = (correo: string) =>
      c.pedir("POST /auth/login", { email: correo, password: "clave-incorrecta-123" });
    for (let i = 0; i < 4; i++) expect((await intento(CORREO_TITULAR)).status).toBe(401);
    const quinto = await intento(CORREO_TITULAR);
    expect(quinto.status).toBe(429);
    expect(quinto.cuerpo.failed_attempts).toBe(5);
    expect(Number(quinto.cabeceras.get("retry-after"))).toBe(60);
    const sexto = await intento(CORREO_TITULAR);
    expect(sexto.status).toBe(429);
    expect(sexto.cuerpo.failed_attempts).toBe(5);
    // Otra cuenta (desde la misma IP, por debajo del límite de IP) no está bloqueada: sigue el 401 normal.
    expect((await intento("otra@ejemplo.com")).status).toBe(401);
    await esperarAvisosIntentos();
  });

  it("también sale para un correo que no existe (no revela quién tiene cuenta)", async () => {
    const c = new ClientePrueba(srv);
    let ultimo = await c.pedir("POST /auth/login", {
      email: "nadie@ejemplo.com",
      password: "x".repeat(14),
    });
    for (let i = 0; i < 4; i++)
      ultimo = await c.pedir("POST /auth/login", {
        email: "nadie@ejemplo.com",
        password: "x".repeat(14),
      });
    expect([ultimo.status, ultimo.cuerpo.failed_attempts]).toEqual([429, 5]);
  });
});
