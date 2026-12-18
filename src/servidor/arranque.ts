/**
 * Arranque del servidor: crea UNA vez (y reutiliza) la configuración, la conexión a PostgreSQL, las
 * migraciones y el módulo de acceso. Las rutas de la API lo piden con `obtenerServidor()`.
 *
 * Si falta algo (configuración, secreto, base de datos), falla con un error claro en el PRIMER
 * acceso; en el siguiente intento vuelve a probar (por si ya se arregló).
 */
import { registrarAviso } from "./registro";
import { EnviadorBuzonDemo } from "./demo/buzon";
import { carpetaDatosDemo, esModoDemo } from "./demo/modo";
import { sembrarDemo } from "./demo/sembrado";
import { EnviadorSinProveedor, type EnviadorCorreo } from "./correo/enviador";
import { EnviadorWorker } from "./correo/enviadorWorker";
import { LimiteEnvios } from "./formularios/antiSpam";
import { createHmac } from "node:crypto";
import { claveSello } from "./confianza/sello";
import { crearAuth } from "./auth/auth";
import { enviarCodigoDosFactores } from "./auth/dosFactoresCorreo";
import { iniciarBase } from "./bootstrap";
import type { Servidor } from "./http/contexto";
import { Limitador } from "./http/limitador";
import { ConcentradorEventos } from "./mcp/concentradorEventos";
import { resolverDestinoEventos } from "./http/manejadoresCola";
import { EmisorAvisos, sincronizarSuscritos } from "./avisos/emisor";
import { avisarCaducidades } from "./admin/avisoCaducidad";
import { purgarBajasVencidas } from "./cuentas/purga";
import { revisarInactividad } from "./cuentas/inactividad";
import { limpiarCambiosCorreo } from "./http/manejadoresCambioCorreo";
import { avisarDenunciasSinResolver } from "./formularios/avisoDenunciasSinResolver";
import { purgarFormulariosAntiguos } from "./formularios/retencion";
import { purgarHistorialAntiguo } from "./moderacion/retencion";
import { ErrorSecretoNoEncontrado, type NombreSecreto } from "./secretos/proveedor";
import { crearRegistro, type Credenciales } from "./auth/social/proveedores";
import type { ProveedorAcceso, RegistroProveedores } from "./auth/social/tipos";
import type { ClavesFirma } from "./http/firmaFormularios";
import { avisarServidoresCaidos } from "./mcp/alertaCaida";
import { avisarFallosDePublicacion } from "./mcp/alertaFallos";
import { comprobarTodos, programarPeriodica, VALIDEZ_ESTADO_MS } from "./mcp/salud";

// El servidor arrancado se guarda en `globalThis`: así es UNO solo por proceso aunque Next empaquete cada
// ruta por separado o recargue módulos en desarrollo (dos conexiones a la base de datos, dos bóvedas… no).
const global = globalThis as { __jahServidor?: Promise<Servidor> | null };

/**
 * Correo real si hay Worker de avisos configurado (`AVISOS_WORKER_URL` + secreto de firma); si no, el panel sigue
 * funcionando SIN enviar correos (invitaciones: enlace a mano para el titular). Si la URL está puesta pero falta el
 * secreto, arrancar falla con un error claro: es una configuración a medias.
 */
async function crearEnviador(
  config: Awaited<ReturnType<typeof iniciarBase>>["config"],
  proveedor: Awaited<ReturnType<typeof iniciarBase>>["proveedor"],
): Promise<EnviadorCorreo> {
  // Demo: nothing is sent, messages go to the local mailbox (`/dev/correos`).
  if (esModoDemo()) return new EnviadorBuzonDemo();
  if (!config.AVISOS_WORKER_URL) return new EnviadorSinProveedor();
  return new EnviadorWorker({
    urlBase: config.AVISOS_WORKER_URL,
    secreto: await proveedor.obtener("AVISOS_SIGNING_SECRET"),
    ...(config.AVISOS_SIGNING_KEY_ID ? { idClave: config.AVISOS_SIGNING_KEY_ID } : {}),
  });
}

/**
 * Claves de firma del Worker de formularios (doc 43 §7). Opcionales: sin `FORMS_SIGNING_SECRET` el punto de entrada
 * interno queda cerrado (503). `FORMS_SIGNING_SECRET_NEXT` solo existe durante una rotación. Un secreto corto
 * (< 32 caracteres) es una configuración mala: impide arrancar.
 */
async function crearFirmaFormularios(
  proveedor: Awaited<ReturnType<typeof iniciarBase>>["proveedor"],
): Promise<ClavesFirma | null> {
  const leer = async (n: "FORMS_SIGNING_SECRET" | "FORMS_SIGNING_SECRET_NEXT") => {
    try {
      const v = await proveedor.obtener(n);
      if (v.length < 32) throw new Error(`${n} debe tener al menos 32 caracteres`);
      return v;
    } catch (e) {
      if (e instanceof ErrorSecretoNoEncontrado) return null;
      throw e;
    }
  };
  const actual = await leer("FORMS_SIGNING_SECRET");
  if (!actual) return null;
  return { actual, siguiente: await leer("FORMS_SIGNING_SECRET_NEXT") };
}

/**
 * Proveedores de acceso (Google, Microsoft, GitHub). Cada uno se activa solo si están sus DOS valores; sin ninguno, el
 * acceso social queda apagado y los botones del login avisan. Nunca se escriben en el registro de actividad.
 */
async function crearSocial(
  proveedor: Awaited<ReturnType<typeof iniciarBase>>["proveedor"],
): Promise<RegistroProveedores> {
  const leer = async (n: NombreSecreto) => {
    try {
      return await proveedor.obtener(n);
    } catch (e) {
      if (e instanceof ErrorSecretoNoEncontrado) return null;
      throw e;
    }
  };
  const credenciales: Partial<Record<ProveedorAcceso, Credenciales>> = {};
  for (const [id, mayus] of [
    ["google", "GOOGLE"],
    ["microsoft", "MICROSOFT"],
    ["github", "GITHUB"],
  ] as const) {
    const clientId = await leer(`OAUTH_${mayus}_CLIENT_ID`);
    const clientSecret = await leer(`OAUTH_${mayus}_CLIENT_SECRET`);
    if (clientId && clientSecret) credenciales[id] = { clientId, clientSecret };
  }
  return crearRegistro(credenciales);
}

async function crear(): Promise<Servidor> {
  const { config, proveedor, bd, boveda } = await iniciarBase();
  const secreto = await proveedor.obtener("BETTER_AUTH_SECRET");
  const servidor: Servidor = {
    config,
    bd,
    auth: crearAuth({
      bd,
      secreto,
      urlBase: config.APP_URL,
      // El envío del código por correo usa el enviador real, que se crea justo debajo (por eso se pide al usarlo).
      enviarCodigo: (persona, codigo) =>
        enviarCodigoDosFactores(
          { bd, correo: () => servidor.correo, origen: new URL(config.APP_URL).origin },
          persona,
          codigo,
        ),
    }),
    limitador: new Limitador(),
    // El token CSRF se firma con una clave DERIVADA: así no se reutiliza el secreto de sesiones tal cual.
    secretoCsrf: createHmac("sha256", secreto).update("jah:csrf:v1").digest("base64url"),
    claveSello: claveSello(secreto),
    origenPanel: new URL(config.APP_URL).origin,
    // The demo runs over plain http on localhost: no `Secure` / `__Host-` cookies there.
    produccion: config.NODE_ENV === "production" && !esModoDemo(),
    boveda,
    // El concentrador pide el cliente de cada servidor cuando hace falta (ya con el token descifrado).
    eventos: new ConcentradorEventos((id) => resolverDestinoEventos(servidor, id)),
    avisos: new EmisorAvisos(),
    correo: await crearEnviador(config, proveedor),
    firmaFormularios: await crearFirmaFormularios(proveedor),
    social: await crearSocial(proveedor),
    limiteRecuperacion: new LimiteEnvios(3),
  };
  // Demo: sample data on the first start (does nothing if the owner already exists).
  if (esModoDemo()) {
    await sembrarDemo(bd, {
      secretoAuth: secreto,
      urlBase: config.APP_URL,
      carpetaDatos: carpetaDatosDemo(),
    });
  }
  // Aviso al arrancar si la administración no exige el JWT de Access (doc 06: debería estar en `on` en producción).
  if (servidor.produccion && config.ACCESS_MODO !== "on") {
    registrarAviso({ mensaje: "access_admin_sin_exigir", modo: config.ACCESS_MODO ?? "off" });
  }
  // Salud de los servidores MCP: se comprueban solos cada 5 minutos (la primera, a los 15 segundos de arrancar).
  // Se arranca aquí porque este módulo solo se usa con el panel en marcha (nunca durante `next build` ni en las pruebas).
  programarPeriodica(() => comprobarTodos(servidor), VALIDEZ_ESTADO_MS, 15_000);
  // Correo de «tu servidor lleva 60 min caído» (y de «ha vuelto»): justo después de cada ronda de comprobaciones.
  programarPeriodica(() => avisarServidoresCaidos(servidor), VALIDEZ_ESTADO_MS, 45_000);
  // Correo cuando una publicación o un envío FALLA (según la preferencia de cada persona).
  programarPeriodica(() => avisarFallosDePublicacion(servidor), 5 * 60_000, 55_000);
  // Avisos en tiempo real (BE-9): cada minuto se revisan las condiciones de quien tiene la conexión abierta.
  programarPeriodica(() => sincronizarSuscritos(servidor), 60_000, 20_000);
  // Bajas pedidas por las personas (BE-14 b2): cada hora se purgan las que ya cumplieron los 14 días de gracia.
  programarPeriodica(() => purgarBajasVencidas(servidor), 60 * 60_000, 40_000);
  // Historial de medidas: a los 12 meses de levantada la sanción (una vez al día basta).
  programarPeriodica(() => purgarHistorialAntiguo(servidor), 24 * 60 * 60_000, 50_000);
  programarPeriodica(() => purgarFormulariosAntiguos(servidor), 24 * 60 * 60_000, 60_000);
  // Denuncias abiertas desde hace 90 días: aviso al titular, una sola vez por denuncia (doc 10 §17.7).
  programarPeriodica(() => avisarDenunciasSinResolver(servidor), 24 * 60 * 60_000, 65_000);
  // Inactividad de 12 meses (doc 20 §3.8b): aviso a los 11 meses y baja a los 12, una pasada al día.
  programarPeriodica(() => revisarInactividad(servidor), 24 * 60 * 60_000, 70_000);
  programarPeriodica(() => limpiarCambiosCorreo(servidor), 24 * 60 * 60_000, 80_000);
  // Permisos de administración delegada que caducan en ≤ 7 días: aviso al titular (BE-13, una vez por concesión).
  programarPeriodica(() => avisarCaducidades(servidor), 24 * 60 * 60_000, 90_000);
  return servidor;
}

export function obtenerServidor(): Promise<Servidor> {
  global.__jahServidor ??= crear().catch((e) => {
    global.__jahServidor = null; // se podrá volver a intentar
    throw e;
  });
  return global.__jahServidor;
}
