// Pruebas de las invitaciones de ejemplo y de sus reglas (doc 23 §2).
import { describe, expect, it } from "vitest";
import { crearFuenteInvitacionesMock } from "@/datos/mock/invitaciones";
import type { SolicitudInvitacion } from "@/datos/tipos";

const AHORA = new Date("2026-11-27T10:00:00.000Z");
const nueva = () => crearFuenteInvitacionesMock({ latenciaMs: 0, ahora: () => AHORA });

const base: SolicitudInvitacion = {
  correo: "nueva@ejemplo.com",
  nota: "Compañera de trabajo",
  dias: 7,
  rol: "user",
  permisos: [],
  caducaRol: null,
};

describe("invitaciones de ejemplo", () => {
  it("lista las de partida y cuenta los usuarios activos (las usadas + el titular)", async () => {
    const { invitaciones, usuariosActivos } = await nueva().listar();
    expect(invitaciones.map((i) => i.estado)).toEqual(["pending", "used", "expired"]);
    expect(usuariosActivos).toBe(2);
  });

  it("crear: la caducidad es la elegida (1–7 días), entra la primera, y el código tiene el formato JAH-XXXX-XXXX", async () => {
    const f = nueva();
    for (const dias of [1, 4, 7]) {
      const { invitacion, codigo } = await f.crear({
        ...base,
        dias,
        correo: `d${dias}@ejemplo.com`,
      });
      const esperado = new Date(AHORA.getTime() + dias * 86_400_000).toISOString().slice(0, 10);
      expect(invitacion.caduca).toBe(esperado);
      expect(invitacion).toMatchObject({ estado: "pending", envios: 1, rol: "user" });
      expect(codigo).toMatch(/^JAH-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
    expect((await f.listar()).invitaciones[0]?.correo).toBe("d7@ejemplo.com");
  });

  it("el código no forma parte de la lista y dos códigos nunca coinciden", async () => {
    const f = nueva();
    const a = await f.crear({ ...base, correo: "a@ejemplo.com" });
    const b = await f.crear({ ...base, correo: "b@ejemplo.com" });
    expect(a.codigo).not.toBe(b.codigo);
    expect(JSON.stringify(await f.listar())).not.toContain(a.codigo);
  });

  it("rechaza correo inválido y días fuera de 1–7", async () => {
    const f = nueva();
    await expect(f.crear({ ...base, correo: "no-es-un-correo" })).rejects.toMatchObject({
      codigo: "validacion",
    });
    for (const dias of [0, 8, 3.5, -1]) {
      await expect(f.crear({ ...base, dias }), String(dias)).rejects.toMatchObject({
        codigo: "validacion",
      });
    }
  });

  it("invitar como administrador: exige permisos y, si hay caducidad del permiso, una fecha futura", async () => {
    const f = nueva();
    await expect(f.crear({ ...base, rol: "admin", permisos: [] })).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(
      f.crear({
        ...base,
        rol: "admin",
        permisos: ["invitations_manage"],
        caducaRol: "2026-11-27T09:59:00.000Z",
      }),
    ).rejects.toMatchObject({ codigo: "validacion" });
    const { invitacion } = await f.crear({
      ...base,
      rol: "admin",
      permisos: ["invitations_manage"],
      caducaRol: "2026-12-27T10:00:00.000Z",
    });
    expect(invitacion).toMatchObject({
      rol: "admin",
      permisos: ["invitations_send", "invitations_manage"],
      caducaRol: "2026-12-27T10:00:00.000Z",
    });
    // Un usuario normal no arrastra permisos aunque se envíen.
    const normal = await f.crear({
      ...base,
      correo: "n@ejemplo.com",
      permisos: ["moderation_manage"],
      caducaRol: "2026-12-27T10:00:00.000Z",
    });
    expect(normal.invitacion).toMatchObject({ rol: "user", permisos: [], caducaRol: null });
  });

  it("tope de 10 pendientes", async () => {
    const f = nueva(); // ya hay 1 pendiente
    for (let n = 0; n < 9; n++) await f.crear({ ...base, correo: `p${n}@ejemplo.com` });
    await expect(f.crear({ ...base, correo: "otra@ejemplo.com" })).rejects.toMatchObject({
      codigo: "limite",
    });
  });

  it("reenviar: hasta 3 envíos; regenerar da un código nuevo; revocar la deja revocada", async () => {
    const f = nueva();
    expect((await f.reenviar("i-1")).invitacion.envios).toBe(2);
    expect((await f.reenviar("i-1")).invitacion.envios).toBe(3);
    await expect(f.reenviar("i-1")).rejects.toMatchObject({ codigo: "limite" });
    const r = await f.regenerar("i-1");
    expect(r.codigo).toMatch(/^JAH-/);
    expect((await f.revocar("i-1")).estado).toBe("revoked");
  });

  it("solo las pendientes admiten acciones (usada, caducada, revocada → error de estado) y las inexistentes dan error", async () => {
    const f = nueva();
    for (const id of ["i-2", "i-3"]) {
      await expect(f.reenviar(id)).rejects.toMatchObject({ codigo: "estado" });
      await expect(f.regenerar(id)).rejects.toMatchObject({ codigo: "estado" });
      await expect(f.revocar(id)).rejects.toMatchObject({ codigo: "estado" });
    }
    await f.revocar("i-1");
    await expect(f.revocar("i-1")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.reenviar("no-existe")).rejects.toMatchObject({ codigo: "no_existe" });
  });
});

describe("BE-16 bis · correo bloqueado en la demo", () => {
  it("invitar al correo bloqueado da `correo_bloqueado` con categoría y fecha; tras levantarlo se invita", async () => {
    const f = nueva();
    const err = await f
      .crear({ ...base, correo: " Bloqueado@Ejemplo.com " })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({
      codigo: "correo_bloqueado",
      detalle: { bloqueo: { categoria: "fraud", desde: "2026-11-07" } },
    });
    await expect(
      f.desbloquearCorreo("bloqueado@ejemplo.com", "Motivo de prueba", "incorrecta"),
    ).rejects.toMatchObject({ codigo: "clave" });
    await expect(
      f.desbloquearCorreo("bloqueado@ejemplo.com", "corto", "buena"),
    ).rejects.toMatchObject({ codigo: "validacion" });
    await f.desbloquearCorreo("bloqueado@ejemplo.com", "Motivo de prueba", "buena");
    expect((await f.crear({ ...base, correo: "bloqueado@ejemplo.com" })).invitacion.estado).toBe(
      "pending",
    );
    // Ya no estaba bloqueado: no hay nada que levantar.
    await expect(
      f.desbloquearCorreo("bloqueado@ejemplo.com", "Motivo de prueba", "buena"),
    ).rejects.toMatchObject({ codigo: "no_existe" });
  });
});
