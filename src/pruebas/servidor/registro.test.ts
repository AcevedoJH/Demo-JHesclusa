// @vitest-environment node
// BE-12 · a3: validar el enlace de invitación y registrarse (`/auth/invitation/validate`, `/auth/register`).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  account,
  auditoria,
  correosBloqueados,
  declaracionesEdad,
  invitaciones,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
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
const CORREO = "nueva@ejemplo.com";
const CLAVE_NUEVA = "una-clave-larga-y-segura";

const hace = (anios: number, dias = 0) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - anios);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const MAYOR = hace(30);

/** El titular crea una invitación y devuelve su token, código e id. */
async function invitar(extra: Record<string, unknown> = {}) {
  const r = await titular.pedir("POST /admin/invitations", {
    email: CORREO,
    note: "",
    days: 7,
    role: "user",
    permissions: [],
    role_expires_at: null,
    ...extra,
  });
  expect(r.status).toBe(201);
  return {
    token: new URL(r.cuerpo.link).searchParams.get("i")!,
    codigo: r.cuerpo.code as string,
    id: r.cuerpo.invitation.id as string,
  };
}
const registrarCon = (
  inv: { token: string; codigo: string },
  extra: Record<string, unknown> = {},
) =>
  anonimo.pedir("POST /auth/register", {
    invitation_token: inv.token,
    invitation_code: inv.codigo,
    email: CORREO,
    password: CLAVE_NUEVA,
    birth_date: MAYOR,
    age_declaration: true,
    terms_accepted: true,
    full_name: "Persona de Prueba",
    identity_declaration: true,
    ...extra,
  });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);
});
afterEach(async () => {
  await cerrarBd();
});

describe("POST /auth/invitation/validate", () => {
  it("con un enlace válido devuelve el correo fijado", async () => {
    const inv = await invitar();
    const r = await anonimo.pedir("POST /auth/invitation/validate", { token: inv.token });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({ email: CORREO });
  });

  it("desconocido, revocado, caducado, bloqueado y usado dan EXACTAMENTE la misma respuesta neutra", async () => {
    const respuestas: unknown[] = [];
    const ver = async (token: string) => {
      const r = await anonimo.pedir("POST /auth/invitation/validate", { token });
      expect(r.status).toBe(422);
      const resto = { ...r.cuerpo, request_id: undefined };
      respuestas.push(resto);
    };
    await ver("x".repeat(43)); // desconocido

    const a = await invitar({ email: "a@ejemplo.com" });
    await titular.pedir("DELETE /admin/invitations/:id", undefined, { params: { id: a.id } });
    await ver(a.token); // revocado

    const b = await invitar({ email: "b@ejemplo.com" });
    await bd
      .update(invitaciones)
      .set({ caducaEn: new Date(Date.now() - 1000) })
      .where(eq(invitaciones.id, b.id));
    await ver(b.token); // caducado

    const c = await invitar({ email: "c@ejemplo.com" });
    await bd.update(invitaciones).set({ estado: "locked" }).where(eq(invitaciones.id, c.id));
    await ver(c.token); // bloqueado

    const d = await invitar({ email: "d@ejemplo.com" });
    await bd.update(invitaciones).set({ estado: "used" }).where(eq(invitaciones.id, d.id));
    await ver(d.token); // usado

    expect(respuestas.every((x) => JSON.stringify(x) === JSON.stringify(respuestas[0]))).toBe(true);
    expect(respuestas[0]).toMatchObject({ code: "invalid_invitation" });
  });

  it("un cuerpo sin token o con campos de más da 422 de validación", async () => {
    expect((await anonimo.pedir("POST /auth/invitation/validate", {})).cuerpo.code).toBe(
      "validation_failed",
    );
    expect(
      (await anonimo.pedir("POST /auth/invitation/validate", { token: "x".repeat(43), a: 1 }))
        .status,
    ).toBe(422);
  });
});

describe("POST /auth/register: el camino feliz", () => {
  it("crea la cuenta (correo sin verificar, rol usuario), guarda la edad y consume la invitación", async () => {
    const inv = await invitar();
    const r = await registrarCon(inv);
    expect(r.status).toBe(201);
    const [u] = await bd.select().from(user).where(eq(user.email, CORREO));
    expect(u).toMatchObject({ rol: "user", emailVerified: false, estado: "active" });
    // Nombre real declarado (solo moderación) y nombre de usuario por defecto = parte local del correo.
    expect(u).toMatchObject({ nombreCompleto: "Persona de Prueba", name: CORREO.split("@")[0] });
    expect(u!.nombreDeclaradoEn).toBeInstanceOf(Date);
    const [cuenta] = await bd.select().from(account).where(eq(account.userId, u!.id));
    expect(cuenta!.password).toMatch(/argon2id/);
    expect(cuenta!.password).not.toContain(CLAVE_NUEVA);
    const [edad] = await bd
      .select()
      .from(declaracionesEdad)
      .where(eq(declaracionesEdad.cuenta, u!.id));
    expect(edad).toMatchObject({ fechaNacimiento: MAYOR });
    const [fila] = await bd.select().from(invitaciones).where(eq(invitaciones.id, inv.id));
    expect(fila).toMatchObject({ estado: "used", usadaPor: u!.id });
    // La cuenta funciona: se puede entrar con ella.
    const nueva = new ClientePrueba(srv);
    expect(
      (await nueva.pedir("POST /auth/login", { email: CORREO, password: CLAVE_NUEVA })).status,
    ).toBe(200);
  });

  it("el nombre de usuario elegido se guarda como nombre visible", async () => {
    const inv = await invitar();
    expect((await registrarCon(inv, { username: "  Ana_77 " })).status).toBe(201);
    const [u] = await bd.select().from(user).where(eq(user.email, CORREO));
    expect(u).toMatchObject({ name: "Ana_77" });
  });

  it("el código vale en minúsculas, con espacios y el correo con otras mayúsculas", async () => {
    const inv = await invitar();
    const r = await registrarCon(
      { token: inv.token, codigo: inv.codigo.toLowerCase().replaceAll("-", " ") },
      { email: "  NUEVA@Ejemplo.COM " },
    );
    expect(r.status).toBe(201);
  });

  it("un enlace ya usado no sirve otra vez (respuesta neutra)", async () => {
    const inv = await invitar();
    expect((await registrarCon(inv)).status).toBe(201);
    const otra = await registrarCon(inv, { email: CORREO });
    expect(otra.status).toBe(422);
    expect(otra.cuerpo.code).toBe("invalid_invitation");
  });

  it("dos registros a la vez con la misma invitación: solo uno crea la cuenta", async () => {
    const inv = await invitar();
    const otro = new ClientePrueba(srv); // cada petición con su propio cliente (cookies y CSRF propios)
    const dos = await Promise.all([
      registrarCon(inv),
      otro.pedir("POST /auth/register", {
        invitation_token: inv.token,
        invitation_code: inv.codigo,
        email: CORREO,
        password: CLAVE_NUEVA,
        birth_date: MAYOR,
        age_declaration: true,
        terms_accepted: true,
        full_name: "Persona de Prueba",
        identity_declaration: true,
      }),
    ]);
    expect(dos.map((x) => x.status).sort()).toEqual([201, 422]);
    expect(await bd.select().from(user).where(eq(user.email, CORREO))).toHaveLength(1);
  });
});

describe("POST /auth/register: el código y el bloqueo", () => {
  it("cada código erróneo avisa de los intentos que quedan y el 5.º bloquea la invitación", async () => {
    const inv = await invitar();
    for (const quedan of [4, 3, 2, 1]) {
      const r = await registrarCon({ token: inv.token, codigo: "JAH-AAAA-AAAA" });
      expect(r.status).toBe(422);
      expect(r.cuerpo).toMatchObject({ code: "invalid_invitation", attempts_left: quedan });
    }
    const quinto = await registrarCon({ token: inv.token, codigo: "JAH-AAAA-AAAA" });
    expect(quinto.cuerpo.code).toBe("invitation_locked");
    // Bloqueada: ni siquiera el código correcto sirve.
    const bueno = await registrarCon(inv);
    expect(bueno.cuerpo.code).toBe("invitation_locked");
    expect(await bd.select().from(user).where(eq(user.email, CORREO))).toHaveLength(0);
    const [fila] = await bd.select().from(invitaciones).where(eq(invitaciones.id, inv.id));
    expect(fila).toMatchObject({ estado: "locked", intentos: 5 });
  });

  it("un correo distinto al invitado no sirve y NO gasta intentos", async () => {
    const inv = await invitar();
    const r = await registrarCon(inv, { email: "otra@ejemplo.com" });
    expect(r.cuerpo.code).toBe("invalid_invitation");
    expect(r.cuerpo).not.toHaveProperty("attempts_left");
    const [fila] = await bd.select().from(invitaciones).where(eq(invitaciones.id, inv.id));
    expect(fila!.intentos).toBe(0);
  });

  it("los fallos quedan en la auditoría sin el código", async () => {
    const inv = await invitar();
    await registrarCon({ token: inv.token, codigo: "JAH-AAAA-AAAA" });
    const filas = (await bd.select().from(auditoria)).filter((f) =>
      f.accion.startsWith("invitacion.codigo"),
    );
    expect(filas).toHaveLength(1);
    expect(JSON.stringify(filas)).not.toContain("AAAA-AAAA");
    expect(JSON.stringify(filas)).not.toContain(inv.codigo);
  });
});

describe("POST /auth/register: edad y datos", () => {
  it("un menor recibe «underage» y NO se guarda nada: ni cuenta, ni constancia, ni intento", async () => {
    const inv = await invitar();
    const r = await registrarCon(inv, { birth_date: hace(17, 1) }); // cumple 18 mañana
    expect(r.status).toBe(422);
    expect(r.cuerpo.code).toBe("underage");
    expect(await bd.select().from(user).where(eq(user.email, CORREO))).toHaveLength(0);
    expect(await bd.select().from(declaracionesEdad)).toHaveLength(0);
    const [fila] = await bd.select().from(invitaciones).where(eq(invitaciones.id, inv.id));
    expect(fila).toMatchObject({ estado: "pending", intentos: 0 });
    // Y la invitación sigue sirviendo para quien sí es mayor.
    expect((await registrarCon(inv)).status).toBe(201);
  });

  it("quien cumple 18 hoy sí puede registrarse", async () => {
    const inv = await invitar();
    expect((await registrarCon(inv, { birth_date: hace(18) })).status).toBe(201);
  });

  it("fechas imposibles, futuras o mal escritas dan 422 de validación", async () => {
    const inv = await invitar();
    for (const birth_date of ["2000-02-31", "2999-01-01", "01/01/1990", "1800-01-01", ""]) {
      const r = await registrarCon(inv, { birth_date });
      expect(r.status, birth_date).toBe(422);
      expect(r.cuerpo.code, birth_date).toBe("validation_failed");
    }
  });

  it("exige contraseña de 12+, la declaración de edad y los términos, y rechaza campos de más", async () => {
    const inv = await invitar();
    for (const mal of [
      { password: "corta" },
      { password: "x".repeat(129) },
      { age_declaration: false },
      { terms_accepted: false },
      { age_declaration: undefined },
      { rol: "owner" },
      { full_name: undefined },
      { full_name: "Al" },
      { identity_declaration: false },
      { identity_declaration: undefined },
    ]) {
      const r = await registrarCon(inv, mal);
      expect(r.status, JSON.stringify(mal)).toBe(422);
      expect(r.cuerpo.code).toBe("validation_failed");
    }
    // Nada de eso gastó intentos ni consumió la invitación.
    const [fila] = await bd.select().from(invitaciones).where(eq(invitaciones.id, inv.id));
    expect(fila).toMatchObject({ estado: "pending", intentos: 0 });
  });
});

describe("POST /auth/register: casos que no deben registrar (respuesta neutra)", () => {
  it("correo que ya tiene cuenta, correo bloqueado, invitación caducada y beta llena", async () => {
    // Correo bloqueado DESPUÉS de invitar.
    const a = await invitar();
    await bd
      .insert(correosBloqueados)
      .values({ huella: huellaCorreo(srv.claveSello, CORREO), categoria: "fraud" });
    const bloq = await registrarCon(a);
    expect(bloq.cuerpo.code).toBe("invalid_invitation");
    await bd.delete(correosBloqueados);

    // Caducada.
    await bd
      .update(invitaciones)
      .set({ caducaEn: new Date(Date.now() - 1000) })
      .where(eq(invitaciones.id, a.id));
    expect((await registrarCon(a)).cuerpo.code).toBe("invalid_invitation");
    const [fila] = await bd.select().from(invitaciones).where(eq(invitaciones.id, a.id));
    expect(fila!.estado).toBe("expired");

    // Beta llena (el titular + 19 más).
    const b = await invitar({ email: "b@ejemplo.com" });
    const ahora = new Date();
    await bd.insert(user).values(
      Array.from({ length: 19 }, (_, i) => ({
        id: `u${i}`,
        name: `U${i}`,
        email: `u${i}@ejemplo.com`,
        emailVerified: true,
        createdAt: ahora,
        updatedAt: ahora,
      })),
    );
    expect((await registrarCon(b, { email: "b@ejemplo.com" })).cuerpo.code).toBe(
      "invalid_invitation",
    );
    expect(await bd.select().from(user).where(eq(user.email, "b@ejemplo.com"))).toHaveLength(0);
  });

  it("20 fallos desde la misma IP la bloquean un rato (429)", async () => {
    let ultimo = 0;
    for (let i = 0; i < 21; i++) {
      ultimo = (await registrarCon({ token: "x".repeat(43), codigo: "JAH-AAAA-AAAA" })).status;
    }
    expect(ultimo).toBe(429);
  });
});
