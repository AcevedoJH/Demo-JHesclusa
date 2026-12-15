// Pruebas de las reglas que reproduce la fuente de datos de ejemplo (doc 23 §2.3).
import { describe, expect, it } from "vitest";
import { crearFuenteAccesoMock } from "@/datos/mock";
import { INTENTOS_MAXIMOS, INVITACION_DEMO } from "@/datos/mock/datosDemo";
import type { SolicitudRegistro } from "@/datos/tipos";

/** Solicitud correcta de partida; cada prueba cambia solo lo que quiere probar. */
const base: SolicitudRegistro = {
  tokenInvitacion: INVITACION_DEMO.token,
  codigo: INVITACION_DEMO.codigo,
  correo: INVITACION_DEMO.correo,
  clave: "una-clave-muy-larga",
  fechaNacimiento: "1990-01-01",
  declaraMayorEdad: true,
  aceptaTerminos: true,
  nombreUsuario: "invitada",
  nombreCompleto: "Persona Invitada",
  declaraIdentidad: true,
};

// Latencia 0 para que las pruebas sean instantáneas.
const nuevaFuente = () => crearFuenteAccesoMock(0);

describe("fuente de acceso de ejemplo", () => {
  it("registra con enlace, código y datos correctos", async () => {
    expect(await nuevaFuente().registrar(base)).toEqual({ ok: true });
  });

  it("consultar la invitación devuelve el correo solo con el token correcto", async () => {
    const fuente = nuevaFuente();
    expect(await fuente.consultarInvitacion(INVITACION_DEMO.token)).toEqual({
      correo: INVITACION_DEMO.correo,
    });
    expect(await fuente.consultarInvitacion("otro")).toBeNull();
  });

  it("verificar el correo solo vale con el enlace de la demo", async () => {
    const fuente = nuevaFuente();
    expect(await fuente.verificarCorreo(INVITACION_DEMO.tokenVerificacion)).toBe(true);
    expect(await fuente.verificarCorreo("otro")).toBe(false);
  });

  it("sin token da el mismo fallo neutro y no gasta intentos", async () => {
    const fuente = nuevaFuente();
    const r = await fuente.registrar({ ...base, tokenInvitacion: null });
    expect(r).toEqual({ ok: false, motivo: "invitacion", intentosRestantes: null });
    // Después, el flujo correcto sigue funcionando (no se bloqueó nada).
    expect(await fuente.registrar(base)).toEqual({ ok: true });
  });

  it("un código incorrecto resta intentos y al quinto bloquea la invitación", async () => {
    const fuente = nuevaFuente();
    for (let i = 1; i < INTENTOS_MAXIMOS; i++) {
      const r = await fuente.registrar({ ...base, codigo: "JAH-MALO" });
      expect(r).toEqual({
        ok: false,
        motivo: "invitacion",
        intentosRestantes: INTENTOS_MAXIMOS - i,
      });
    }
    expect(await fuente.registrar({ ...base, codigo: "JAH-MALO" })).toEqual({
      ok: false,
      motivo: "bloqueada",
    });
    // Ya bloqueada: ni siquiera el código correcto sirve.
    expect(await fuente.registrar(base)).toEqual({ ok: false, motivo: "bloqueada" });
  });

  it("un correo distinto al invitado también cuenta como fallo", async () => {
    const r = await nuevaFuente().registrar({ ...base, correo: "otra@ejemplo.com" });
    expect(r).toEqual({ ok: false, motivo: "invitacion", intentosRestantes: INTENTOS_MAXIMOS - 1 });
  });

  it("rechaza a menores de 18 años en el servidor", async () => {
    const hoy = new Date();
    const menor = `${hoy.getFullYear() - 10}-01-01`;
    expect(await nuevaFuente().registrar({ ...base, fechaNacimiento: menor })).toEqual({
      ok: false,
      motivo: "menor",
    });
  });

  it("repite las comprobaciones de contraseña y casillas aunque el navegador las salte", async () => {
    const fuente = nuevaFuente();
    expect(await fuente.registrar({ ...base, clave: "corta" })).toEqual({
      ok: false,
      motivo: "datos",
    });
    expect(await fuente.registrar({ ...base, declaraMayorEdad: false })).toEqual({
      ok: false,
      motivo: "datos",
    });
    expect(await fuente.registrar({ ...base, aceptaTerminos: false })).toEqual({
      ok: false,
      motivo: "datos",
    });
  });
});

describe("inicio de sesión en dos pasos (ejemplo)", () => {
  it("el correo «doble…» pide el código; el 123456 o el código de recuperación abren la sesión", async () => {
    const { crearFuenteAccesoMock } = await import("@/datos/mock");
    const f = crearFuenteAccesoMock(0);
    expect(await f.iniciarSesion("doble@ejemplo.com", "x")).toEqual({ tipo: "dos_factores" });
    // La contraseña sola NO abre sesión.
    expect(await f.obtenerSesion()).toBeNull();
    expect(await f.completarDosFactores({ codigo: "000000" })).toBeNull();
    expect((await f.completarDosFactores({ codigo: "123456" }))?.rol).toBe("owner");
    expect((await f.obtenerSesion())?.correo).toBe("doble@ejemplo.com");
    const g = crearFuenteAccesoMock(0);
    await g.iniciarSesion("doble@ejemplo.com", "x");
    expect(await g.completarDosFactores({ recuperacion: "RECUP-DEMO" })).not.toBeNull();
  });

  it("sin haber puesto antes la contraseña, un código no sirve de nada", async () => {
    const { crearFuenteAccesoMock } = await import("@/datos/mock");
    expect(await crearFuenteAccesoMock(0).completarDosFactores({ codigo: "123456" })).toBeNull();
  });
});
