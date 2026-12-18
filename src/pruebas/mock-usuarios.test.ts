// Pruebas de los usuarios de ejemplo y de las reglas de gestión de administradores (doc 20 §3.10).
import { describe, expect, it } from "vitest";
import { crearFuenteUsuariosMock } from "@/datos/mock/usuarios";

const AHORA = new Date("2026-11-27T10:00:00.000Z");
const nueva = () => crearFuenteUsuariosMock({ latenciaMs: 0, ahora: () => AHORA });

/** Un usuario normal con 2FA y otro sin 2FA, para probar las reglas. */
async function elegir() {
  const lista = await nueva().listar();
  const con2fa = lista.find((u) => u.rol === "user" && u.tiene2FA)!;
  const sin2fa = lista.find((u) => u.rol === "user" && !u.tiene2FA)!;
  return { con2fa, sin2fa };
}

describe("usuarios de ejemplo", () => {
  it("lista 41 cuentas por orden alfabético (la «Á» con la «A») y no incluye actividad ni servidores", async () => {
    const lista = await nueva().listar();
    expect(lista).toHaveLength(41);
    const nombres = lista.map((u) => u.nombre);
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, "es")));
    expect(nombres[0]).toBe("Álvaro García");
    // Privacidad: solo estos datos de la cuenta, nada de lo que hace la persona.
    expect(Object.keys(lista[0]!).sort()).toEqual(
      [
        "alta",
        "avisos",
        "caducaRol",
        "correo",
        "estado",
        "id",
        "metodo2FA",
        "nombre",
        "nombreCompleto",
        "permisos",
        "rol",
        "senalesPendientes",
        "tiene2FA",
        "ultimaConexion",
      ].sort(),
    );
  });

  it("dar el rol de administrador con permisos y caducidad; luego quitarlo", async () => {
    const f = nueva();
    const { con2fa } = await elegir();
    const admin = await f.cambiarRol(con2fa.id, {
      rol: "admin",
      permisos: ["moderation_manage", "invitations_manage"],
      caduca: "2026-12-27T10:00:00.000Z",
      clave: "x",
    });
    expect(admin).toMatchObject({
      rol: "admin",
      permisos: ["moderation_view", "moderation_manage", "invitations_send", "invitations_manage"],
      caducaRol: "2026-12-27T10:00:00.000Z",
    });
    const normal = await f.cambiarRol(con2fa.id, {
      rol: "user",
      permisos: [],
      caduca: null,
      clave: "x",
    });
    expect(normal).toMatchObject({ rol: "user", permisos: [], caducaRol: null });
    expect((await f.listar()).find((u) => u.id === con2fa.id)?.rol).toBe("user");
  });

  it("cambiar los permisos de quien ya es administrador (p. ej. quitarle la moderación)", async () => {
    const f = nueva();
    const { con2fa } = await elegir();
    await f.cambiarRol(con2fa.id, {
      rol: "admin",
      permisos: ["moderation_manage", "invitations_manage"],
      caduca: null,
      clave: "x",
    });
    const cambiado = await f.cambiarRol(con2fa.id, {
      rol: "admin",
      permisos: ["invitations_manage"],
      caduca: null,
      clave: "x",
    });
    expect(cambiado.permisos).toEqual(["invitations_send", "invitations_manage"]);
  });

  it("sin 2FA no se puede ser administrador", async () => {
    const f = nueva();
    const { sin2fa } = await elegir();
    await expect(
      f.cambiarRol(sin2fa.id, {
        rol: "admin",
        permisos: ["moderation_manage"],
        caduca: null,
        clave: "x",
      }),
    ).rejects.toMatchObject({ codigo: "sin_2fa" });
    expect((await f.listar()).find((u) => u.id === sin2fa.id)?.rol).toBe("user");
  });

  it("un administrador necesita al menos un permiso y la caducidad debe ser futura", async () => {
    const f = nueva();
    const { con2fa } = await elegir();
    await expect(
      f.cambiarRol(con2fa.id, { rol: "admin", permisos: [], caduca: null, clave: "x" }),
    ).rejects.toMatchObject({ codigo: "validacion" });
    for (const caduca of [
      "2026-11-27T09:59:00.000Z",
      "2026-11-01T10:00:00.000Z",
      "2026-11-27",
      "mañana",
      "27/12/2026",
    ]) {
      await expect(
        f.cambiarRol(con2fa.id, {
          rol: "admin",
          permisos: ["moderation_manage"],
          caduca,
          clave: "x",
        }),
        caduca,
      ).rejects.toMatchObject({ codigo: "validacion" });
    }
    // Mañana sí vale.
    await expect(
      f.cambiarRol(con2fa.id, {
        rol: "admin",
        permisos: ["moderation_manage"],
        caduca: "2026-11-27T10:01:00.000Z",
        clave: "x",
      }),
    ).resolves.toMatchObject({ rol: "admin" });
  });

  it("el titular no se puede modificar y una cuenta inexistente da error", async () => {
    const f = nueva();
    await expect(
      f.cambiarRol("u-titular", { rol: "user", permisos: [], caduca: null, clave: "x" }),
    ).rejects.toMatchObject({ codigo: "prohibido" });
    await expect(
      f.cambiarRol("no-existe", { rol: "user", permisos: [], caduca: null, clave: "x" }),
    ).rejects.toMatchObject({ codigo: "no_existe" });
  });
});
