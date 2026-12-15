// @vitest-environment node
// BE-14: recuperación de contraseña por correo (`/auth/password/forgot` y `/auth/password/reset`).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, session, user, verification } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { esperarRecuperaciones } from "@/servidor/http/manejadoresRecuperacion";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let anonimo: ClientePrueba;
let buzon: MensajeCorreo[];
const CORREO = "nueva@ejemplo.com";
const CLAVE_VIEJA = "una-clave-larga-y-segura";
const CLAVE_NUEVA = "otra-clave-larguisima-9";

class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}
const tokenDe = (m: MensajeCorreo) =>
  new URL(/https?:\/\/\S+/.exec(m.texto)![0]).searchParams.get("t")!;
const deRecuperacion = () => buzon.filter((x) => x.tipo === "password_reset");

async function registrarNueva(correo: string) {
  const inv = await titular.pedir("POST /admin/invitations", {
    email: correo,
    note: "",
    days: 7,
    role: "user",
    permissions: [],
    role_expires_on: null,
  });
  const mail = buzon.find((x) => x.para === correo && x.tipo === "invitation")!;
  const enlace = /https?:\/\/\S+/.exec(mail.texto)![0];
  return anonimo.pedir("POST /auth/register", {
    invitation_token: new URL(enlace).searchParams.get("i"),
    invitation_code: inv.cuerpo.code,
    email: correo,
    password: CLAVE_VIEJA,
    birth_date: "1990-01-01",
    age_declaration: true,
    terms_accepted: true,
    full_name: "Persona de Prueba",
    identity_declaration: true,
  });
}

/** Pide el enlace y espera a que el trabajo en segundo plano termine. */
async function pedirEnlace(correo: string, cliente = anonimo) {
  const r = await cliente.pedir("POST /auth/password/forgot", { email: correo });
  await esperarRecuperaciones();
  return r;
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon = [];
  srv.correo = new EnviadorCaptura();
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);
  expect((await registrarNueva(CORREO)).status).toBe(201);
  buzon = buzon.filter((m) => m.tipo === "invitation");
});
afterEach(async () => {
  await cerrarBd();
});

describe("pedir el enlace", () => {
  it("con cuenta: 202 y un correo con enlace de un solo uso", async () => {
    const r = await pedirEnlace(CORREO);
    expect([r.status, r.cuerpo.accepted]).toEqual([202, true]);
    const [m] = deRecuperacion();
    expect(m?.para).toBe(CORREO);
    expect(m?.html).toContain("<!DOCTYPE html>");
    expect(tokenDe(m!).length).toBeGreaterThan(20);
  });

  it("sin cuenta: la MISMA respuesta y ningún correo (no se puede averiguar quién tiene cuenta)", async () => {
    const con = await pedirEnlace(CORREO);
    const sin = await pedirEnlace("nadie@ejemplo.com");
    expect([sin.status, sin.cuerpo]).toEqual([con.status, con.cuerpo]);
    expect(deRecuperacion().map((m) => m.para)).toEqual([CORREO]);
  });

  it("espera de 5 minutos entre enlaces de la misma cuenta; luego el nuevo invalida el anterior", async () => {
    await pedirEnlace(CORREO);
    await pedirEnlace(CORREO);
    expect(deRecuperacion()).toHaveLength(1);
    await bd.update(verification).set({ createdAt: new Date(Date.now() - 6 * 60_000) });
    await pedirEnlace(CORREO);
    const [primero, segundo] = deRecuperacion();
    expect(tokenDe(primero!)).not.toBe(tokenDe(segundo!));
    const vieja = await anonimo.pedir("POST /auth/password/reset", {
      token: tokenDe(primero!),
      new_password: CLAVE_NUEVA,
    });
    expect([vieja.status, vieja.cuerpo.code]).toEqual([422, "invalid_token"]);
  });

  it("máximo 3 peticiones por hora y por IP", async () => {
    for (let i = 0; i < 3; i++) expect((await pedirEnlace(`x${i}@ejemplo.com`)).status).toBe(202);
    expect((await pedirEnlace("x9@ejemplo.com")).status).toBe(429);
  });

  it("una cuenta bloqueada no recibe enlace; una suspendida sí", async () => {
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.email, CORREO));
    await pedirEnlace(CORREO);
    expect(deRecuperacion()).toHaveLength(1);
    await bd.delete(verification);
    await bd
      .update(user)
      .set({ estado: "blocked", suspendidoEn: new Date() })
      .where(eq(user.email, CORREO));
    await pedirEnlace(CORREO);
    expect(deRecuperacion()).toHaveLength(1);
  });

  it("un proveedor de correo caído no cambia la respuesta", async () => {
    srv.correo = {
      enviar: async () => {
        throw new Error("caído");
      },
    };
    expect((await pedirEnlace(CORREO)).status).toBe(202);
  });

  it("cuerpo con campos de más o sin correo: 422", async () => {
    expect(
      (await anonimo.pedir("POST /auth/password/forgot", { email: CORREO, x: 1 })).status,
    ).toBe(422);
    expect((await anonimo.pedir("POST /auth/password/forgot", {})).status).toBe(422);
  });
});

describe("cambiar la contraseña con el enlace", () => {
  async function conEnlace() {
    await pedirEnlace(CORREO);
    return tokenDe(deRecuperacion()[0]!);
  }

  it("cambia la contraseña, cierra TODAS las sesiones, avisa por correo y gasta el enlace", async () => {
    const abierta = new ClientePrueba(srv);
    await abierta.pedir("POST /auth/login", { email: CORREO, password: CLAVE_VIEJA });
    expect((await abierta.pedir("GET /me")).status).toBe(200);

    const token = await conEnlace();
    const r = await anonimo.pedir("POST /auth/password/reset", {
      token,
      new_password: CLAVE_NUEVA,
    });
    expect(r.status).toBe(204);

    expect((await abierta.pedir("GET /me")).status).toBe(401);
    expect(
      await bd
        .select()
        .from(session)
        .where(eq(session.userId, await idDe(CORREO))),
    ).toEqual([]);
    const vieja = await new ClientePrueba(srv).pedir("POST /auth/login", {
      email: CORREO,
      password: CLAVE_VIEJA,
    });
    expect(vieja.status).not.toBe(200);
    const nuevo = new ClientePrueba(srv);
    expect(
      (await nuevo.pedir("POST /auth/login", { email: CORREO, password: CLAVE_NUEVA })).status,
    ).toBe(200);

    const aviso = deRecuperacion().find((m) => m.asunto.includes("ha cambiado"));
    expect(aviso?.para).toBe(CORREO);
    expect(JSON.stringify(aviso)).not.toContain(CLAVE_NUEVA);

    const otra = await anonimo.pedir("POST /auth/password/reset", {
      token,
      new_password: CLAVE_NUEVA + "x",
    });
    expect([otra.status, otra.cuerpo.code]).toEqual([422, "invalid_token"]);
  });

  it("con «mantener mis sesiones» las sesiones abiertas siguen valiendo, queda anotado y el correo lo dice", async () => {
    const abierta = new ClientePrueba(srv);
    await abierta.pedir("POST /auth/login", { email: CORREO, password: CLAVE_VIEJA });
    const token = await conEnlace();
    const r = await anonimo.pedir("POST /auth/password/reset", {
      token,
      new_password: CLAVE_NUEVA,
      keep_sessions: true,
    });
    expect(r.status).toBe(204);
    expect((await abierta.pedir("GET /me")).status).toBe(200);
    expect((await bd.select().from(auditoria)).map((a) => a.accion)).toContain(
      "password.recuperar_conservando_sesiones",
    );
    const aviso = deRecuperacion().find((m) => m.asunto.includes("ha cambiado"));
    expect(aviso?.texto).toContain("se mantuvieron");
  });

  it("por defecto el correo de aviso dice que se cerraron todas las sesiones", async () => {
    await anonimo.pedir("POST /auth/password/reset", {
      token: await conEnlace(),
      new_password: CLAVE_NUEVA,
    });
    const aviso = deRecuperacion().find((m) => m.asunto.includes("ha cambiado"));
    expect(aviso?.texto).toContain("Se cerraron todas tus sesiones");
  });

  it("deja rastro en la auditoría sin correo ni contraseñas", async () => {
    await anonimo.pedir("POST /auth/password/reset", {
      token: await conEnlace(),
      new_password: CLAVE_NUEVA,
    });
    const filas = await bd.select().from(auditoria);
    expect(filas.map((a) => a.accion)).toContain("password.recuperar");
    const texto = JSON.stringify(filas);
    for (const prohibido of [CORREO, CLAVE_NUEVA, CLAVE_VIEJA])
      expect(texto).not.toContain(prohibido);
  });

  it("token desconocido o caducado: el mismo error neutro, y no se cambia nada", async () => {
    const mal = await anonimo.pedir("POST /auth/password/reset", {
      token: "x".repeat(43),
      new_password: CLAVE_NUEVA,
    });
    expect([mal.status, mal.cuerpo.code]).toEqual([422, "invalid_token"]);
    const token = await conEnlace();
    await bd.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    const cad = await anonimo.pedir("POST /auth/password/reset", {
      token,
      new_password: CLAVE_NUEVA,
    });
    expect([cad.status, cad.cuerpo.code]).toEqual([422, "invalid_token"]);
    const sigue = new ClientePrueba(srv);
    expect(
      (await sigue.pedir("POST /auth/login", { email: CORREO, password: CLAVE_VIEJA })).status,
    ).toBe(200);
  });

  it("contraseña demasiado corta: 422 y el enlace sigue valiendo", async () => {
    const token = await conEnlace();
    const corta = await anonimo.pedir("POST /auth/password/reset", {
      token,
      new_password: "corta",
    });
    expect(corta.status).toBe(422);
    expect(
      (await anonimo.pedir("POST /auth/password/reset", { token, new_password: CLAVE_NUEVA }))
        .status,
    ).toBe(204);
  });

  it("si la cuenta se bloquea después de pedir el enlace, el enlace ya no sirve", async () => {
    const token = await conEnlace();
    await bd
      .update(user)
      .set({ estado: "blocked", suspendidoEn: new Date() })
      .where(eq(user.email, CORREO));
    const r = await anonimo.pedir("POST /auth/password/reset", {
      token,
      new_password: CLAVE_NUEVA,
    });
    expect([r.status, r.cuerpo.code]).toEqual([422, "invalid_token"]);
  });

  it("el 2FA NO se salta: con él activado, la contraseña nueva sola no abre sesión", async () => {
    await pedirEnlace(CORREO_TITULAR);
    const token = tokenDe(deRecuperacion().find((m) => m.para === CORREO_TITULAR)!);
    expect(
      (await anonimo.pedir("POST /auth/password/reset", { token, new_password: CLAVE_NUEVA }))
        .status,
    ).toBe(204);
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_NUEVA });
    expect((await c.pedir("GET /me")).status).toBe(401);
  });

  it("los fallos de token cuentan contra la IP (límite progresivo)", async () => {
    let ultimo = 0;
    for (let i = 0; i < 25; i++) {
      ultimo = (
        await anonimo.pedir("POST /auth/password/reset", {
          token: "y".repeat(43) + i,
          new_password: CLAVE_NUEVA,
        })
      ).status;
    }
    expect(ultimo).toBe(429);
  });
});

async function idDe(correo: string): Promise<string> {
  return (await bd.select().from(user).where(eq(user.email, correo)))[0]!.id;
}
