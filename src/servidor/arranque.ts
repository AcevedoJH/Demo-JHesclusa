/**
 * Server startup: creates ONCE (and reuses) the configuration, the PostgreSQL connection, the
 * migrations and the sign-in module. The API routes request it with `obtenerServidor()`.
 *
 * If anything is missing (configuration, secret, database), it fails with a clear error on the FIRST
 * access; on the next attempt it tries again (in case it has been fixed).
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

// The started server is kept in `globalThis`: so there is only ONE per process even if Next bundles each
// route separately or reloads modules in development (two database connections, two vaults… no).
const global = globalThis as { __jahServidor?: Promise<Servidor> | null };

/**
 * Real email if a notice Worker is configured (`AVISOS_WORKER_URL` + signing secret); otherwise the panel keeps
 * working WITHOUT sending emails (invitations: a link by hand for the owner). If the URL is set but the
 * secret is missing, startup fails with a clear error: it is a half-done configuration.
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
 * Signing keys of the Forms Worker. Optional: without `FORMS_SIGNING_SECRET` the internal entry point
 * stays closed (503). `FORMS_SIGNING_SECRET_NEXT` only exists during a rotation. A short secret
 * (< 32 characters) is a bad configuration: it prevents startup.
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
 * Sign-in providers (Google, Microsoft, GitHub). Each one is activated only if BOTH its values are present; with none, social
 * sign-in stays off and the login buttons say so. They are never written to the activity log.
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
      // Sending the code by email uses the real sender, which is created right below (that is why it is requested on use).
      enviarCodigo: (persona, codigo) =>
        enviarCodigoDosFactores(
          { bd, correo: () => servidor.correo, origen: new URL(config.APP_URL).origin },
          persona,
          codigo,
        ),
    }),
    limitador: new Limitador(),
    // The CSRF token is signed with a DERIVED key: so the session secret is not reused as-is.
    secretoCsrf: createHmac("sha256", secreto).update("jah:csrf:v1").digest("base64url"),
    claveSello: claveSello(secreto),
    origenPanel: new URL(config.APP_URL).origin,
    // The demo runs over plain http on localhost: no `Secure` / `__Host-` cookies there.
    produccion: config.NODE_ENV === "production" && !esModoDemo(),
    boveda,
    // The concentrator asks for each server's client when needed (already with the decrypted token).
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
  // Warning at startup if administration does not require the Access JWT (it should be `on` in production).
  if (servidor.produccion && config.ACCESS_MODO !== "on") {
    registrarAviso({ mensaje: "access_admin_sin_exigir", modo: config.ACCESS_MODO ?? "off" });
  }
  // Health of the MCP servers: they are checked by themselves every 5 minutes (the first, 15 seconds after startup).
  // It is started here because this module is only used with the panel running (never during `next build` nor in tests).
  programarPeriodica(() => comprobarTodos(servidor), VALIDEZ_ESTADO_MS, 15_000);
  // Email "your server has been down 60 min" (and "it is back"): right after each round of checks.
  programarPeriodica(() => avisarServidoresCaidos(servidor), VALIDEZ_ESTADO_MS, 45_000);
  // Email when a publication or a send FAILS (according to each person's preference).
  programarPeriodica(() => avisarFallosDePublicacion(servidor), 5 * 60_000, 55_000);
  // Real-time notices: every minute the conditions of whoever has the connection open are reviewed.
  programarPeriodica(() => sincronizarSuscritos(servidor), 60_000, 20_000);
  // Deletions requested by people: every hour the ones that have completed their 14 days of grace are purged.
  programarPeriodica(() => purgarBajasVencidas(servidor), 60 * 60_000, 40_000);
  // History of measures: 12 months after the penalty was lifted (once a day is enough).
  programarPeriodica(() => purgarHistorialAntiguo(servidor), 24 * 60 * 60_000, 50_000);
  programarPeriodica(() => purgarFormulariosAntiguos(servidor), 24 * 60 * 60_000, 60_000);
  // Reports open for 90 days: notice to the owner, only once per report.
  programarPeriodica(() => avisarDenunciasSinResolver(servidor), 24 * 60 * 60_000, 65_000);
  // 12-month inactivity: notice at 11 months and deletion at 12, one pass a day.
  programarPeriodica(() => revisarInactividad(servidor), 24 * 60 * 60_000, 70_000);
  programarPeriodica(() => limpiarCambiosCorreo(servidor), 24 * 60 * 60_000, 80_000);
  // Delegated-administration permissions that expire in ≤ 7 days: notice to the owner (once per grant).
  programarPeriodica(() => avisarCaducidades(servidor), 24 * 60 * 60_000, 90_000);
  return servidor;
}

export function obtenerServidor(): Promise<Servidor> {
  global.__jahServidor ??= crear().catch((e) => {
    global.__jahServidor = null; // it can be tried again
    throw e;
  });
  return global.__jahServidor;
}
