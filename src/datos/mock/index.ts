/**
 * SAMPLE data source (mock): simulates the server in memory, without network or database.
 * It reproduces the sign-up rules so the interface can be tried in full:
 * a single message for invitation failures, a block after 5 code attempts and
 * rejection of people under 18.
 */
import { DEMO_PUBLICA } from "@/configuracion/demo";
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
import { crearFuenteOauthMock } from "./oauth";
import { crearFuenteTokensMock } from "./tokens";
import { crearFuenteUsuariosMock } from "./usuarios";
import { CODIGO_2FA_DEMO } from "./cuenta";
import { INTENTOS_MAXIMOS, INVITACION_DEMO, LATENCIA_MS } from "./datosDemo";

/** Sample recovery code: it works in the second sign-in step. */
export const CODIGO_RECUPERACION_DEMO = "RECUP-DEMO";

/** Artificial wait to simulate a server's response time. */
const esperar = (ms: number = LATENCIA_MS) =>
  new Promise<void>((resolver) => setTimeout(resolver, ms));

/**
 * Creates a NEW sign-in source with its own state (the remaining attempts).
 * It is created anew in each test so they do not contaminate each other.
 */
/** The only kind of person in the public demo. */
function usuarioNormal(correo: string): Usuario {
  return { correo, nombre: "Usuario demo", rol: "user", permisos: [] };
}

export function crearFuenteAccesoMock(latenciaMs: number = LATENCIA_MS): FuenteAcceso {
  // Failed attempts accumulated per invitation token.
  const intentosFallidos = new Map<string, number>();
  // Statements the (sample suspended) person already sent, and the maximum per measure.
  const MAX_DECLARACIONES_DEMO = 3;
  const declaracionesDemo: { id: string; texto: string; creadaEn: string }[] = [];
  // Sample session: it is stored in sessionStorage so it survives reloading the page.
  const CLAVE_SESION = "jah-sesion-demo";
  let sesion: Usuario | null = null;
  // Person who already typed the password correctly and awaits the 2FA code (still without a session).
  let pendienteDosFactores: Usuario | null = null;
  /** Opens the sample session and stores it so it survives reloading the page. */
  function abrirSesion(persona: Usuario): Usuario {
    sesion = DEMO_PUBLICA ? usuarioNormal(persona.correo) : persona;
    try {
      sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    } catch {
      /* no storage: the session lasts while the page stays open */
    }
    return sesion;
  }
  try {
    const guardada = sessionStorage.getItem(CLAVE_SESION);
    if (guardada) sesion = JSON.parse(guardada) as Usuario;
  } catch {
    /* no storage or corrupt data: it starts without a session */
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

      // 1) Without a token there is no invitation: same neutral message, without spending attempts.
      const token = solicitud.tokenInvitacion;
      if (!token || token !== INVITACION_DEMO.token) {
        return { ok: false, motivo: "invitacion", intentosRestantes: null };
      }

      // 2) Invitation already blocked for too many attempts.
      const fallos = intentosFallidos.get(token) ?? 0;
      if (fallos >= INTENTOS_MAXIMOS) return { ok: false, motivo: "bloqueada" };

      // 3) Code and email must match the invitation (all or nothing).
      const codigoCorrecto = normalizarCodigo(solicitud.codigo) === INVITACION_DEMO.codigo;
      const correoCorrecto =
        solicitud.correo.trim().toLowerCase() === INVITACION_DEMO.correo.toLowerCase();
      if (!codigoCorrecto || !correoCorrecto) {
        const nuevos = fallos + 1;
        intentosFallidos.set(token, nuevos);
        if (nuevos >= INTENTOS_MAXIMOS) return { ok: false, motivo: "bloqueada" };
        return { ok: false, motivo: "invitacion", intentosRestantes: INTENTOS_MAXIMOS - nuevos };
      }

      // 4) The server ALWAYS repeats the form's checks.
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
      // Like the server: at most 3 per measure (409 limit_reached) and a text of 20 to 2000 characters.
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
      // The role is never taken from what the browser stored.
      return DEMO_PUBLICA && sesion ? usuarioNormal(sesion.correo) : sesion;
    },

    async iniciarSesion(correo, clave) {
      await esperar(latenciaMs);
      // In the sample any email with a valid shape and a non-empty password is accepted.
      if (!correoValido(correo) || clave.length === 0) return { tipo: "credenciales" };
      // To try the roles with sample data, the role comes from the start of the email:
      //   "usuario…" → regular user · "moderador…" → administrator with Moderation only
      //   "gestor…" → administrator with Users only (view and manage)
      //   "invitador…" → administrator with Invitations only · anything else → the owner.
      // "doble…" → the owner WITH 2FA enabled: after the password it asks for the code (123456).
      // Public demo: whatever is typed, a regular user enters (no roles to try and no second factor).
      if (DEMO_PUBLICA) return { tipo: "ok", usuario: abrirSesion(usuarioNormal(correo.trim())) };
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
        // The password alone does NOT open a session: it stays pending the code.
        pendienteDosFactores = persona;
        // `doble-correo@…` simulates an account with the second factor by email.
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

    // Demonstration: no providers are configured (the screen offers them as "coming soon").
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
        /* nothing to delete */
      }
    },
  };
}

/** Creates a COMPLETE set of new sample sources (each test uses its own, with no pauses if latenciaMs = 0). */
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
    oauth: crearFuenteOauthMock({ latenciaMs }),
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
  // The notice inbox is derived from the rest of the sample data, so it is created last.
  fuente.avisos = crearFuenteAvisosMock(() => fuente, latenciaMs);
  return fuente;
}

/**
 * Sample data source the application uses by default. It is created on request (not on importing the
 * module) so that, if nobody asks for it, the bundler can discard all this code.
 */
let unica: FuenteDatos | null = null;
export function obtenerFuenteMock(): FuenteDatos {
  unica ??= crearFuenteDatosMock(LATENCIA_MS, { externoCambiado: true });
  return unica;
}
