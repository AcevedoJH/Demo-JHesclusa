// @vitest-environment node
// Perfil (punto 12): `PUT /me/profile` — nombre de usuario, nombre completo (con declaración) y avatar.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditoria } from "@/servidor/bd/esquema";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let cerrarBd: () => Promise<void>;
beforeEach(async () => {
  ({ srv, cerrar: cerrarBd } = await crearServidorPrueba());
});
afterEach(async () => {
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}

describe("PUT /me/profile", () => {
  it("guarda el nombre de usuario recortado y /me lo devuelve", async () => {
    const c = await entrar();
    expect((await c.pedir("PUT /me/profile", { name: "  Ana López  " })).status).toBe(204);
    expect((await c.pedir("GET /me")).cuerpo.name).toBe("Ana López");
  });

  it("nombre completo: exige la declaración, guarda la fecha y se anota sin el texto", async () => {
    const c = await entrar();
    const sin = await c.pedir("PUT /me/profile", { full_name: "Ana López García" });
    expect(sin.status).toBe(422);
    const ok = await c.pedir("PUT /me/profile", {
      full_name: "  Ana López García ",
      identity_declaration: true,
    });
    expect(ok.status).toBe(204);
    const yo = (await c.pedir("GET /me")).cuerpo;
    expect(yo.full_name).toBe("Ana López García");
    expect(yo.full_name_declared_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const filas = await srv.bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "cuenta.cambiar_nombre_completo"));
    expect(filas).toHaveLength(1);
    expect(JSON.stringify(filas[0])).not.toContain("López");
  });

  it("avatar: uno de la lista, null vuelve a las iniciales, uno inventado es 422", async () => {
    const c = await entrar();
    expect((await c.pedir("PUT /me/profile", { avatar: "p08" })).status).toBe(204);
    expect((await c.pedir("GET /me")).cuerpo.avatar).toBe("p08");
    expect((await c.pedir("PUT /me/profile", { avatar: null })).status).toBe(204);
    expect((await c.pedir("GET /me")).cuerpo.avatar).toBeNull();
    for (const raro of ["x9", "f1", "", "../etc/passwd", "<svg>", "jh9"]) {
      expect((await c.pedir("PUT /me/profile", { avatar: raro })).status).toBe(422);
    }
  });

  it("rechaza vacío, espacios, demasiado largo, caracteres de control, nombre real corto o sin letras y campos extra", async () => {
    const c = await entrar();
    const antes = (await c.pedir("GET /me")).cuerpo.name;
    for (const cuerpo of [
      { name: "" },
      { name: "   " },
      { name: "a".repeat(61) },
      { name: "uno\ndos" },
      { name: "Ana", role: "owner" },
      { full_name: "Al", identity_declaration: true },
      { full_name: "12345", identity_declaration: true },
      { full_name: "a".repeat(101), identity_declaration: true },
      { identity_declaration: true },
      {},
    ]) {
      expect((await c.pedir("PUT /me/profile", cuerpo)).status, JSON.stringify(cuerpo)).toBe(422);
    }
    expect((await c.pedir("GET /me")).cuerpo.name).toBe(antes);
  });

  it("acepta exactamente 60 caracteres y exige sesión", async () => {
    const c = await entrar();
    expect((await c.pedir("PUT /me/profile", { name: "a".repeat(60) })).status).toBe(204);
    const anonimo = new ClientePrueba(srv);
    expect((await anonimo.pedir("PUT /me/profile", { name: "Ana" })).status).toBe(401);
  });
});
