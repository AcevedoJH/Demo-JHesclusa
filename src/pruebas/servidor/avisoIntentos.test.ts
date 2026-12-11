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

describe("aviso de intentos fallidos", () => {
  it("al quinto fallo la cuenta se bloquea y su titular recibe UN correo (sin IP)", async () => {
    await fallar(CORREO_TITULAR, 4);
    expect(buzon).toHaveLength(0);
    await fallar(CORREO_TITULAR, 1);
    expect(buzon).toHaveLength(1);
    expect(buzon[0]!.para).toBe(CORREO_TITULAR);
    expect(buzon[0]!.texto).toMatch(/varias veces seguidas/);
    expect(buzon[0]!.texto).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    const [f] = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "acceso.bloqueo_por_intentos"));
    expect(f).toBeTruthy();
  });

  it("como mucho uno por hora: el siguiente bloqueo no manda otro correo", async () => {
    await fallar(CORREO_TITULAR, 5);
    expect(buzon).toHaveLength(1);
    // Se levanta el bloqueo de la cuenta y se vuelve a fallar 5 veces más (10 en total).
    srv.limitador = new Limitador();
    await fallar(CORREO_TITULAR, 5);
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
    expect(ultimo).toBe(401);
  });

  it("también va al correo de recuperación confirmado, si es otro", async () => {
    await bd
      .update(user)
      .set({ correoRecuperacion: "respaldo@ejemplo.com", correoRecuperacionVerificado: true })
      .where(eq(user.email, CORREO_TITULAR));
    await fallar(CORREO_TITULAR, 5);
    expect(buzon.map((m) => m.para).sort()).toEqual(
      [CORREO_TITULAR, "respaldo@ejemplo.com"].sort(),
    );
  });
});
