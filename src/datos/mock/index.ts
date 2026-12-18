/**
 * Fuente de datos de EJEMPLO (mock): simula al servidor en memoria, sin red ni base de datos.
 * Reproduce las reglas del doc 23 §2 para que la interfaz se pueda probar entera:
 * mensaje único para los fallos de invitación, bloqueo tras 5 intentos de código y
 * rechazo a menores de 18 años.
 */
import { esMayorDeEdad } from "@/lib/edad";
import { claveValida, correoValido, normalizarCodigo } from "@/lib/validaciones";
import { ErrorFuente } from "../errores";
import type { FuenteAcceso, FuenteDatos } from "../fuente";
import type { ResultadoRegistro, SolicitudRegistro, Usuario } from "../tipos";
import { crearFuenteAvisosMock } from "./avisos";
import { crearFuenteBandejaMock } from "./bandeja";
import { crearFuenteCatalogoMock } from "./catalogo";
import { crearFuenteAjustesMock } from "./ajustes";
import { crearFuenteContactoMock } from "./contacto";
import { crearFuenteCuentaMock } from "./cuenta";
import { crearFuenteDenunciasMock } from "./denuncias";
import { crearFuenteBandejaDenunciasMock } from "./bandejaDenuncias";
import { crearFuenteInvitacionesMock } from "./invitaciones";
import { crearFuenteModeracionMock } from "./moderacion";
import { crearFuenteServidoresMock } from "./servidores";
import { crearFuenteTokensMock } from "./tokens";
import { crearFuenteUsuariosMock } from "./usuarios";
import { CODIGO_2FA_DEMO } from "./cuenta";
import { INTENTOS_MAXIMOS, INVITACION_DEMO, LATENCIA_MS } from "./datosDemo";

/** Código de recuperación de ejemplo (doc 20 §3.5): sirve en el segundo paso del acceso. */
export const CODIGO_RECUPERACION_DEMO = "RECUP-DEMO";

/** Espera artificial para simular el tiempo de respuesta de un servidor. */
const esperar = (ms: number = LATENCIA_MS) =>
  new Promise<void>((resolver) => setTimeout(resolver, ms));

/**
 * Crea una fuente de acceso NUEVA con su propio estado (los intentos restantes).
 * Se crea de nuevo en cada prueba para que no se contaminen entre sí.
 */
export function crearFuenteAccesoMock(latenciaMs: number = LATENCIA_MS): FuenteAcceso {
  // Intentos fallidos acumulados por token de invitación.
  const intentosFallidos = new Map<string, number>();
  // Declaraciones que la persona (suspendida de ejemplo) ya envió, y el máximo por medida.
  const MAX_DECLARACIONES_DEMO = 3;
  const declaracionesDemo: { id: string; texto: string; creadaEn: string }[] = [];
  // Sesión de ejemplo: se guarda en sessionStorage para que sobreviva a recargar la página.
  const CLAVE_SESION = "jah-sesion-demo";
  let sesion: Usuario | null = null;
  // Persona que ya puso bien la contraseña y espera el código del 2FA (aún sin sesión).
  let pendienteDosFactores: Usuario | null = null;
  /** Abre la sesión de ejemplo y la guarda para que sobreviva a recargar la página. */
  function abrirSesion(persona: Usuario): Usuario {
    sesion = persona;
    try {
      sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    } catch {
      /* sin almacenamiento: la sesión dura mientras la página siga abierta */
    }
    return persona;
  }
  try {
    const guardada = sessionStorage.getItem(CLAVE_SESION);
    if (guardada) sesion = JSON.parse(guardada) as Usuario;
  } catch {
    /* sin almacenamiento o dato corrupto: se empieza sin sesión */
  }

  return {
    async consultarInvitacion(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.token ? { correo: INVITACION_DEMO.correo } : null;
    },

    async verificarCorreo(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.tokenVerificacion;
    },

    async solicitarRecuperacion() {
      await esperar(latenciaMs);
    },

    async confirmarCambioCorreo(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.tokenCambioCorreo;
    },

    async confirmarCorreoRecuperacion(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.tokenCorreoRecuperacion;
    },

    async revertirCambioCorreo(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.tokenRevertirCorreo;
    },

    async restablecerClave(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.tokenRecuperacion;
    },

    async registrar(solicitud: SolicitudRegistro): Promise<ResultadoRegistro> {
      await esperar(latenciaMs);

      // 1) Sin token no hay invitación: mismo mensaje neutro, sin gastar intentos.
      const token = solicitud.tokenInvitacion;
      if (!token || token !== INVITACION_DEMO.token) {
        return { ok: false, motivo: "invitacion", intentosRestantes: null };
      }

      // 2) Invitación ya bloqueada por demasiados intentos.
      const fallos = intentosFallidos.get(token) ?? 0;
      if (fallos >= INTENTOS_MAXIMOS) return { ok: false, motivo: "bloqueada" };

      // 3) Código y correo deben coincidir con la invitación (todo o nada).
      const codigoCorrecto = normalizarCodigo(solicitud.codigo) === INVITACION_DEMO.codigo;
      const correoCorrecto =
        solicitud.correo.trim().toLowerCase() === INVITACION_DEMO.correo.toLowerCase();
      if (!codigoCorrecto || !correoCorrecto) {
        const nuevos = fallos + 1;
        intentosFallidos.set(token, nuevos);
        if (nuevos >= INTENTOS_MAXIMOS) return { ok: false, motivo: "bloqueada" };
        return { ok: false, motivo: "invitacion", intentosRestantes: INTENTOS_MAXIMOS - nuevos };
      }

      // 4) El servidor repite SIEMPRE las comprobaciones del formulario.
      if (!esMayorDeEdad(solicitud.fechaNacimiento)) return { ok: false, motivo: "menor" };
      if (
        !correoValido(solicitud.correo) ||
        !claveValida(solicitud.clave) ||
        !solicitud.declaraMayorEdad ||
        !solicitud.aceptaTerminos ||
        solicitud.nombreCompleto.trim().length < 3 ||
        !solicitud.declaraIdentidad
      ) {
        return { ok: false, motivo: "datos" };
      }
      return { ok: true };
    },

    async estadoCuentaSuspendida() {
      await esperar(latenciaMs);
      return {
        estado: "suspended" as const,
        avisos: 0,
        medida: {
          tipo: "suspend" as const,
          categoria: "third_data",
          explicacion:
            "Hemos comprobado contenido con datos personales de terceras personas sin base para tratarlos, lo que incumple las Condiciones de uso.",
          decididaEn: "2026-12-09T10:00:00.000Z",
        },
        declaraciones: declaracionesDemo.map((d) => ({ ...d })),
        puedeDeclarar: declaracionesDemo.length < MAX_DECLARACIONES_DEMO,
        maxDeclaraciones: MAX_DECLARACIONES_DEMO,
      };
    },

    async enviarDeclaracion(d) {
      await esperar(latenciaMs);
      // Como el servidor: como mucho 3 por medida (409 limit_reached) y un texto de 20 a 2000 caracteres.
      if (declaracionesDemo.length >= MAX_DECLARACIONES_DEMO) throw new ErrorFuente("limite");
      const texto = d.texto.trim();
      if (texto.length < 20 || texto.length > 2000) throw new ErrorFuente("validacion");
      declaracionesDemo.push({
        id: `dec-${declaracionesDemo.length + 1}`,
        texto,
        creadaEn: new Date().toISOString(),
      });
    },

    async obtenerSesion() {
      await esperar(0);
      return sesion;
    },

    async iniciarSesion(correo, clave) {
      await esperar(latenciaMs);
      // En el ejemplo vale cualquier correo con forma válida y una contraseña no vacía.
      if (!correoValido(correo) || clave.length === 0) return { tipo: "credenciales" };
      // Para probar los roles con datos de ejemplo (doc 20 §3.10), el rol sale del principio del correo:
      //   «usuario…» → usuario normal · «moderador…» → administrador solo con Moderación
      //   «gestor…» → administrador solo con Usuarios (ver y gestionar)
      //   «invitador…» → administrador solo con Invitaciones · cualquier otro → el titular.
      // «doble…» → el titular CON 2FA activado: tras la contraseña pide el código (123456).
      const inicio = correo.trim().toLowerCase();
      let persona: Usuario;
      if (inicio.startsWith("usuario")) {
        persona = { correo: correo.trim(), nombre: "Usuario", rol: "user", permisos: [] };
      } else if (inicio.startsWith("moderador")) {
        persona = {
          correo: correo.trim(),
          nombre: "Moderador",
          rol: "admin",
          permisos: ["moderation_view", "moderation_manage"],
        };
      } else if (inicio.startsWith("gestor")) {
        persona = {
          correo: correo.trim(),
          nombre: "Gestor",
          rol: "admin",
          permisos: ["users_view", "users_manage"],
        };
      } else if (inicio.startsWith("invitador")) {
        persona = {
          correo: correo.trim(),
          nombre: "Invitador",
          rol: "admin",
          permisos: ["invitations_send", "invitations_manage"],
        };
      } else {
        persona = {
          correo: correo.trim(),
          nombre: "Titular",
          rol: "owner",
          permisos: [
            "users_view",
            "users_manage",
            "moderation_view",
            "moderation_manage",
            "invitations_send",
            "invitations_manage",
          ],
        };
      }
      if (inicio.startsWith("doble")) {
        // La contraseña sola NO abre sesión: queda pendiente del código.
        pendienteDosFactores = persona;
        // `doble-correo@…` simula una cuenta con el segundo factor por correo.
        return inicio.startsWith("doble-correo")
          ? { tipo: "dos_factores", metodo: "email" }
          : { tipo: "dos_factores" };
      }
      return { tipo: "ok", usuario: abrirSesion(persona) };
    },

    async completarDosFactores(entrada) {
      await esperar(latenciaMs);
      const persona = pendienteDosFactores;
      if (!persona) return null;
      const valido =
        "codigo" in entrada
          ? entrada.codigo.trim() === CODIGO_2FA_DEMO
          : "codigoCorreo" in entrada
            ? entrada.codigoCorreo.trim() === CODIGO_2FA_DEMO
            : entrada.recuperacion.trim().toUpperCase() === CODIGO_RECUPERACION_DEMO;
      if (!valido) return null;
      pendienteDosFactores = null;
      return abrirSesion(persona);
    },

    async enviarCodigoCorreo() {
      await esperar(0);
    },

    // Demostración: no hay proveedores configurados (la pantalla los ofrece como «próximamente»).
    async proveedoresSociales() {
      await esperar(0);
      return [];
    },
    async iniciarSocial() {
      await esperar(0);
      throw new ErrorFuente("no_existe");
    },
    async identidadSocial() {
      await esperar(0);
      return null;
    },

    async cerrarSesion() {
      await esperar(0);
      sesion = null;
      try {
        sessionStorage.removeItem(CLAVE_SESION);
      } catch {
        /* nada que borrar */
      }
    },
  };
}

/** Crea un conjunto COMPLETO de fuentes de ejemplo nuevas (cada prueba usa el suyo, sin pausas si latenciaMs = 0). */
export function crearFuenteDatosMock(
  latenciaMs: number = LATENCIA_MS,
  opciones: { externoCambiado?: boolean; multiuso?: boolean } = {},
): FuenteDatos {
  const fuente: FuenteDatos = {
    avisos: undefined as unknown as FuenteDatos["avisos"],
    acceso: crearFuenteAccesoMock(latenciaMs),
    bandeja: crearFuenteBandejaMock({ latenciaMs }),
    servidores: crearFuenteServidoresMock({
      latenciaMs,
      externoCambiado: opciones.externoCambiado ?? false,
      multiuso: opciones.multiuso ?? false,
    }),
    tokens: crearFuenteTokensMock({ latenciaMs }),
    catalogo: crearFuenteCatalogoMock(latenciaMs),
    usuarios: crearFuenteUsuariosMock({ latenciaMs }),
    invitaciones: crearFuenteInvitacionesMock({ latenciaMs }),
    bandejaDenuncias: crearFuenteBandejaDenunciasMock({ latenciaMs }),
    moderacion: crearFuenteModeracionMock({ latenciaMs }),
    cuenta: crearFuenteCuentaMock({ latenciaMs }),
    denuncias: crearFuenteDenunciasMock({ latenciaMs }),
    contacto: crearFuenteContactoMock({ latenciaMs }),
    ajustes: crearFuenteAjustesMock({ latenciaMs }),
  };
  // El buzón de avisos se deduce del resto de datos de ejemplo, así que se crea al final.
  fuente.avisos = crearFuenteAvisosMock(() => fuente, latenciaMs);
  return fuente;
}

/**
 * Fuente de datos de ejemplo que usa la aplicación por defecto. Se crea al pedirla (no al importar el
 * módulo) para que, si nadie la pide, el empaquetador pueda descartar todo este código.
 */
let unica: FuenteDatos | null = null;
export function obtenerFuenteMock(): FuenteDatos {
  unica ??= crearFuenteDatosMock(LATENCIA_MS, { externoCambiado: true });
  return unica;
}
