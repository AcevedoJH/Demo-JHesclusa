// Pruebas de la cuenta de ejemplo y de sus reglas (doc 20 §3).
import { describe, expect, it } from "vitest";
import { crearFuenteCuentaMock, CODIGO_2FA_DEMO } from "@/datos/mock/cuenta";
import type { RolUsuario } from "@/datos/tipos";

const AHORA = new Date("2026-11-27T10:00:00.000Z");
const nueva = (rol: RolUsuario = "user") =>
  crearFuenteCuentaMock({
    latenciaMs: 0,
    ahora: () => AHORA,
    rol: () => rol,
    correo: () => "yo@ejemplo.com",
  });

describe("cuenta de ejemplo", () => {
  it("estado inicial: sin 2FA, sin passkeys, dos sesiones (una es la actual) y sin baja", async () => {
    const c = await nueva().obtener();
    expect(c).toMatchObject({
      correo: "yo@ejemplo.com",
      dosFactores: false,
      passkeys: [],
      bajaProgramadaPara: null,
      bajaPorInactividad: false,
      correoPendiente: null,
    });
    expect(c.sesiones.map((s) => s.actual)).toEqual([true, false]);
  });

  it("cambiar el correo: exige la contraseña y deja el nuevo PENDIENTE (el actual sigue valiendo)", async () => {
    const f = nueva();
    await expect(f.cambiarCorreo("nuevo@ejemplo.com", "incorrecta")).rejects.toMatchObject({
      codigo: "clave",
    });
    await expect(f.cambiarCorreo("no-es-correo", "bien")).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(f.cambiarCorreo("YO@ejemplo.com", "bien")).rejects.toMatchObject({
      codigo: "validacion",
    });
    const c = await f.cambiarCorreo("nuevo@ejemplo.com", "bien");
    expect(c).toMatchObject({ correo: "yo@ejemplo.com", correoPendiente: "nuevo@ejemplo.com" });
  });

  it("cambiar la contraseña: pide la actual, la nueva ≥ 12 y distinta, y por defecto cierra todas las sesiones", async () => {
    const f = nueva();
    await expect(f.cambiarClave("incorrecta", "una-clave-larga-1")).rejects.toMatchObject({
      codigo: "clave",
    });
    await expect(f.cambiarClave("vieja", "corta")).rejects.toMatchObject({ codigo: "validacion" });
    await expect(f.cambiarClave("una-clave-larga-1", "una-clave-larga-1")).rejects.toMatchObject({
      codigo: "validacion",
    });
    // Por defecto se cierran TODAS las sesiones (también esta): no hay estado que devolver.
    expect(await f.cambiarClave("vieja", "una-clave-larga-1")).toBeNull();
  });

  it("cambiar la contraseña con «mantener mis sesiones» no cierra ninguna", async () => {
    const f = nueva();
    const antes = (await f.obtener()).sesiones.length;
    const c = await f.cambiarClave("vieja", "una-clave-larga-1", true);
    expect(c?.sesiones).toHaveLength(antes);
  });

  it("2FA: se confirma con el código; da 10 códigos de recuperación distintos; un código malo no activa nada", async () => {
    const f = nueva();
    await expect(f.confirmarDosFactores(CODIGO_2FA_DEMO)).rejects.toMatchObject({
      codigo: "validacion",
    }); // sin iniciar
    // Antes de dar la clave pide la contraseña (reautenticación).
    await expect(f.iniciarDosFactores("incorrecta")).rejects.toMatchObject({ codigo: "clave" });
    expect((await f.iniciarDosFactores("bien")).secreto).toMatch(/^[A-Z2-7]+$/);
    await expect(f.confirmarDosFactores("000000")).rejects.toMatchObject({ codigo: "validacion" });
    expect((await f.obtener()).dosFactores).toBe(false);
    const r = await f.confirmarDosFactores(CODIGO_2FA_DEMO);
    expect(r.estado.dosFactores).toBe(true);
    expect(r.codigosRecuperacion).toHaveLength(10);
    expect(new Set(r.codigosRecuperacion).size).toBe(10);
    expect(r.codigosRecuperacion[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    // Los códigos no vuelven a aparecer en el estado de la cuenta.
    expect(JSON.stringify(await f.obtener())).not.toContain(r.codigosRecuperacion[0]!);
  });

  it("desactivar el 2FA: un usuario normal puede (con contraseña); titular y administradores NO", async () => {
    for (const rol of ["owner", "admin"] as const) {
      const f = nueva(rol);
      await f.iniciarDosFactores("bien");
      await f.confirmarDosFactores(CODIGO_2FA_DEMO);
      await expect(f.desactivarDosFactores("bien")).rejects.toMatchObject({ codigo: "prohibido" });
      expect((await f.obtener()).dosFactores).toBe(true);
    }
    const f = nueva("user");
    await f.iniciarDosFactores("bien");
    await f.confirmarDosFactores(CODIGO_2FA_DEMO);
    await expect(f.desactivarDosFactores("incorrecta")).rejects.toMatchObject({ codigo: "clave" });
    expect((await f.desactivarDosFactores("bien")).dosFactores).toBe(false);
  });

  it("passkeys y cierre de otras sesiones", async () => {
    const f = nueva();
    expect((await f.anadirPasskey("Passkey 1")).passkeys.map((p) => p.nombre)).toEqual([
      "Passkey 1",
    ]);
    await expect(f.anadirPasskey("  ")).rejects.toMatchObject({ codigo: "validacion" });
    expect((await f.cerrarOtrasSesiones()).sesiones.map((s) => s.actual)).toEqual([true]);
  });

  it("correo sin verificar: solo se ofrece reenviar si falta; con la dirección «sinverificar…» de la demo", async () => {
    expect((await nueva().obtener()).correoVerificado).toBe(true);
    await expect(nueva().reenviarVerificacion()).rejects.toMatchObject({ codigo: "estado" });
    const f = crearFuenteCuentaMock({ latenciaMs: 0, correo: () => "sinverificar@ejemplo.com" });
    expect((await f.obtener()).correoVerificado).toBe(false);
    expect(await f.reenviarVerificacion()).toEqual({ entregado: true });
  });

  it("cerrar una sesión concreta: la de otro dispositivo sí; la actual y las inexistentes no", async () => {
    const f = nueva();
    await expect(f.cerrarSesion("s-1")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.cerrarSesion("nada")).rejects.toMatchObject({ codigo: "no_existe" });
    expect((await f.cerrarSesion("s-2")).sesiones.map((s) => s.id)).toEqual(["s-1"]);
  });

  it("la baja: pide contraseña, se programa a 14 días y se puede cancelar", async () => {
    const f = nueva();
    await expect(f.programarBaja("incorrecta")).rejects.toMatchObject({ codigo: "clave" });
    await expect(f.programarBaja("")).rejects.toMatchObject({ codigo: "clave" });
    expect((await f.programarBaja("bien")).bajaProgramadaPara).toBe("2026-12-11");
    expect((await f.cancelarBaja()).bajaProgramadaPara).toBeNull();
  });
});
