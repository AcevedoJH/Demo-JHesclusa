/**
 * The person's account, SAMPLE (mock). It reproduces the rules:
 *  - changing the email requires the password and leaves the new one PENDING until the link is opened,
 *  - changing the password asks for the current one and closes the other sessions,
 *  - 2FA is confirmed with a 6-digit code and hands over 10 recovery codes (once);
 *    for whoever administers it is mandatory and cannot be disabled,
 *  - deletion has 14 days of grace and can be cancelled.
 * Test data: any password is valid except "incorrecta"; the correct 2FA code is "123456".
 */
import { ErrorFuente } from "../errores";
import type { FuenteCuenta } from "../fuente";
import {
  PROVEEDORES_SOCIALES,
  type CuentaVinculada,
  type CuentasVinculadas,
  type EstadoCuenta,
  type RolUsuario,
} from "../tipos";
import { fechaEnZona, sumarDias } from "@/lib/fechas";
import { esAvatarValido } from "@/lib/avatares";
import { claveValida, correoValido } from "@/lib/validaciones";
import { LATENCIA_MS } from "./datosDemo";

export const CODIGO_2FA_DEMO = "123456";
export const CLAVE_INCORRECTA_DEMO = "incorrecta";
export const DIAS_GRACIA_BAJA = 14;

export interface OpcionesCuentaMock {
  latenciaMs?: number;
  ahora?: () => Date;
  /** The person's role (to know whether 2FA is mandatory). By default, that of the sample session. */
  rol?: () => RolUsuario;
  /** The account's email. By default, that of the sample session. */
  correo?: () => string;
}

/** Reads the sample session stored by the sign-in source (if there is none, default values). */
function sesionDemo(): {
  correo: string;
  rol: RolUsuario;
  nombre: string;
  avatar: string | null;
} {
  try {
    const guardada = sessionStorage.getItem("jah-sesion-demo");
    if (guardada) {
      const s = JSON.parse(guardada) as {
        correo?: string;
        rol?: RolUsuario;
        nombre?: string;
        avatar?: string | null;
      };
      const correo = s.correo ?? "titular@ejemplo.com";
      return {
        correo,
        rol: s.rol ?? "user",
        nombre: s.nombre ?? correo.split("@")[0]!,
        avatar: s.avatar ?? null,
      };
    }
  } catch {
    /* no storage: default values */
  }
  return { correo: "titular@ejemplo.com", rol: "user", nombre: "titular", avatar: null };
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 8-character recovery code (on the real server, cryptographically secure and stored as a fingerprint). */
function codigoRecuperacion(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const c = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

export function crearFuenteCuentaMock(opciones: OpcionesCuentaMock = {}): FuenteCuenta {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const rol = opciones.rol ?? (() => sesionDemo().rol);
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let iniciado2FA = false;
  let iniciadoCorreo = false;

  const ahora = reloj();
  const estado: EstadoCuenta = {
    nombre: sesionDemo().nombre,
    nombreCompleto: null,
    nombreDeclaradoEl: "",
    avatar: sesionDemo().avatar,
    correo: (opciones.correo ?? (() => sesionDemo().correo))(),
    correoPendiente: null,
    correoRecuperacion: null,
    correoRecuperacionVerificado: false,
    // To see the notice in the demo: sign in with an email starting with "sinverificar".
    correoVerificado: !/^sinverificar/i.test((opciones.correo ?? (() => sesionDemo().correo))()),
    edadDeclaradaEl: "2026-11-27",
    dosFactores: false,
    metodoDosFactores: null,
    passkeys: [],
    sesiones: [
      { id: "s-1", dispositivo: "Chrome en Linux (este dispositivo)", ultimaActividad: ahora.toISOString(), actual: true },
      { id: "s-2", dispositivo: "Firefox en Windows", ultimaActividad: new Date(ahora.getTime() - 2 * 86_400_000).toISOString(), actual: false },
    ],
    bajaProgramadaPara: null,
    bajaPorInactividad: false,
  }; // prettier-ignore
  const copia = () => structuredClone(estado);
  // Accounts from other providers. In the demo nobody goes out to a provider: linking is instant.
  const vinculadas: CuentaVinculada[] = [];
  const resumenVinculadas = (): CuentasVinculadas => ({
    cuentas: structuredClone(vinculadas),
    tieneContrasena: true,
    disponibles: [...PROVEEDORES_SOCIALES],
  });
  /** Checks the password that confirms a sensitive action. */
  const comprobarClave = (clave: string) => {
    if (clave.length === 0 || clave === CLAVE_INCORRECTA_DEMO) throw new ErrorFuente("clave");
  };

  return {
    async obtener() {
      await esperar();
      return copia();
    },

    async cambiarCorreo(nuevo, clave) {
      await esperar();
      comprobarClave(clave);
      if (!correoValido(nuevo) || nuevo.trim().toLowerCase() === estado.correo.toLowerCase()) {
        throw new ErrorFuente("validacion");
      }
      estado.correoPendiente = nuevo.trim();
      return copia();
    },

    async cambiarPerfil(cambios) {
      await esperar();
      // Same rules as the server.
      const control = /[\u0000-\u001f\u007f-\u009f]/;
      const limpiar = (v: string) => v.normalize("NFC").trim();
      const nuevo: Partial<typeof estado> = {};
      if (cambios.nombre !== undefined) {
        const n = limpiar(cambios.nombre);
        if (n.length < 1 || n.length > 60 || control.test(n)) throw new ErrorFuente("validacion");
        nuevo.nombre = n;
      }
      if (cambios.nombreCompleto !== undefined) {
        const n = limpiar(cambios.nombreCompleto);
        if (
          n.length < 3 ||
          n.length > 100 ||
          control.test(n) ||
          !/\p{L}/u.test(n) ||
          cambios.declaraIdentidad !== true
        )
          throw new ErrorFuente("validacion");
        nuevo.nombreCompleto = n;
        nuevo.nombreDeclaradoEl = fechaEnZona(reloj());
      }
      if (cambios.avatar !== undefined) {
        if (cambios.avatar !== null && !esAvatarValido(cambios.avatar))
          throw new ErrorFuente("validacion");
        nuevo.avatar = cambios.avatar;
      }
      if (Object.keys(nuevo).length === 0) throw new ErrorFuente("validacion");
      Object.assign(estado, nuevo);
      // The sample session also remembers name and avatar (they survive reloading the page).
      try {
        const guardada = sessionStorage.getItem("jah-sesion-demo");
        if (guardada) {
          sessionStorage.setItem(
            "jah-sesion-demo",
            JSON.stringify({
              ...JSON.parse(guardada),
              nombre: estado.nombre,
              avatar: estado.avatar,
            }),
          );
        }
      } catch {
        /* no storage: it lasts while the page stays open */
      }
      return copia();
    },

    async ponerCorreoRecuperacion(correo) {
      await esperar();
      if (!correoValido(correo)) throw new ErrorFuente("validacion");
      estado.correoRecuperacion = correo.trim();
      // Equal to the sign-in one (and that verified): it is confirmed at once; otherwise it stays pending its link.
      estado.correoRecuperacionVerificado =
        correo.trim().toLowerCase() === estado.correo.toLowerCase() && estado.correoVerificado;
      return copia();
    },

    async quitarCorreoRecuperacion() {
      await esperar();
      estado.correoRecuperacion = null;
      estado.correoRecuperacionVerificado = false;
      return copia();
    },

    async cambiarClave(actual, nueva, sesiones = "all") {
      const modo = sesiones === true ? "none" : sesiones === false ? "all" : sesiones;
      await esperar();
      comprobarClave(actual);
      if (!claveValida(nueva) || nueva === actual) throw new ErrorFuente("validacion");
      // By default ALL sessions are closed, this one too: you must sign in again.
      if (modo === "all") {
        estado.sesiones = [];
        return null;
      }
      // `others`: only this one remains; `none`: nothing is touched.
      if (modo === "others") estado.sesiones = estado.sesiones.filter((s) => s.actual);
      return copia();
    },

    async iniciarDosFactores(clave) {
      await esperar();
      comprobarClave(clave);
      iniciado2FA = true;
      return {
        secreto: "JBSWY3DPEHPK3PXP",
        uriOtpauth: "otpauth://totp/JHesclusa:demo?secret=JBSWY3DPEHPK3PXP&issuer=JHesclusa",
      };
    },

    async iniciarDosFactoresCorreo(clave) {
      await esperar();
      comprobarClave(clave);
      if (rol() !== "user") throw new ErrorFuente("prohibido");
      iniciadoCorreo = true;
    },

    async confirmarDosFactoresCorreo(codigo) {
      await esperar();
      if (!iniciadoCorreo || codigo.trim() !== CODIGO_2FA_DEMO) throw new ErrorFuente("validacion");
      estado.dosFactores = true;
      estado.metodoDosFactores = "email";
      iniciadoCorreo = false;
      return copia();
    },

    async confirmarDosFactores(codigo) {
      await esperar();
      if (!iniciado2FA || codigo.trim() !== CODIGO_2FA_DEMO) throw new ErrorFuente("validacion");
      estado.dosFactores = true;
      estado.metodoDosFactores = "totp";
      iniciado2FA = false;
      return {
        codigosRecuperacion: Array.from({ length: 10 }, codigoRecuperacion),
        estado: copia(),
      };
    },

    async desactivarDosFactores(clave) {
      await esperar();
      comprobarClave(clave);
      // Mandatory for whoever administers: it cannot be removed.
      if (rol() !== "user") throw new ErrorFuente("prohibido");
      estado.dosFactores = false;
      estado.metodoDosFactores = null;
      return copia();
    },

    async anadirPasskey(nombre) {
      await esperar();
      const limpio = nombre.trim();
      if (limpio === "") throw new ErrorFuente("validacion");
      estado.passkeys.push({
        id: `p-${estado.passkeys.length + 1}`,
        nombre: limpio,
        creada: fechaEnZona(reloj()),
      });
      return copia();
    },

    async quitarPasskey(id) {
      await esperar();
      if (!estado.passkeys.some((p) => p.id === id)) throw new ErrorFuente("no_existe");
      estado.passkeys = estado.passkeys.filter((p) => p.id !== id);
      return copia();
    },

    async cuentasVinculadas() {
      await esperar();
      return resumenVinculadas();
    },

    async iniciarVinculo(proveedor, clave) {
      await esperar();
      comprobarClave(clave);
      if (vinculadas.some((v) => v.proveedor === proveedor)) throw new ErrorFuente("estado");
      vinculadas.push({
        proveedor,
        correo: estado.correo,
        correoVerificado: proveedor !== "microsoft",
        vinculadaEn: reloj().toISOString(),
        ultimoUsoEn: null,
      });
      return null;
    },

    async desvincular(proveedor, clave) {
      await esperar();
      comprobarClave(clave);
      const i = vinculadas.findIndex((v) => v.proveedor === proveedor);
      if (i < 0) throw new ErrorFuente("no_existe");
      vinculadas.splice(i, 1);
      return resumenVinculadas();
    },

    async cerrarOtrasSesiones() {
      await esperar();
      estado.sesiones = estado.sesiones.filter((s) => s.actual);
      return copia();
    },

    async actividad() {
      await esperar();
      const hace = (min: number) => new Date(reloj().getTime() - min * 60_000).toISOString();
      return [
        { id: "a-1", en: hace(5), accion: "acceso.login" },
        { id: "a-2", en: hace(3 * 24 * 60), accion: "acceso.dispositivo_nuevo" },
        { id: "a-3", en: hace(3 * 24 * 60 + 2), accion: "acceso.login" },
        { id: "a-4", en: hace(12 * 24 * 60), accion: "token_gateway.crear" },
      ];
    },

    async reenviarVerificacion() {
      await esperar();
      if (estado.correoVerificado) throw new ErrorFuente("estado");
      return { entregado: true };
    },

    async cerrarSesion(id) {
      await esperar();
      const objetivo = estado.sesiones.find((s) => s.id === id);
      if (!objetivo) throw new ErrorFuente("no_existe");
      if (objetivo.actual) throw new ErrorFuente("estado");
      estado.sesiones = estado.sesiones.filter((s) => s.id !== id);
      return copia();
    },

    async programarBaja(clave) {
      await esperar();
      comprobarClave(clave);
      estado.bajaProgramadaPara = sumarDias(reloj(), DIAS_GRACIA_BAJA);
      return copia();
    },

    async cancelarBaja() {
      await esperar();
      estado.bajaProgramadaPara = null;
      return copia();
    },
  };
}
