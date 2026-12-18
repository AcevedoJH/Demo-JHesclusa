/**
 * Helpers to test the API WITHOUT a browser or web server: real `Request`s are built and the
 * same handlers the Next routes use are called (the `RUTAS` table).
 */
import { EnviadorSinProveedor } from "@/servidor/correo/enviador";
import { LimiteEnvios } from "@/servidor/formularios/antiSpam";
import { createHmac } from "node:crypto";
import { claveSello } from "@/servidor/confianza/sello";
import { crearAuth } from "@/servidor/auth/auth";
import { enviarCodigoDosFactores } from "@/servidor/auth/dosFactoresCorreo";
import { sembrarTitular } from "@/servidor/auth/siembra";
import { almacenClaveDatosBd } from "@/servidor/bd/almacenClaveDatos";
import { twoFactor, user } from "@/servidor/bd/esquema";
import { resolverDestinoEventos } from "@/servidor/http/manejadoresCola";
import { EmisorAvisos } from "@/servidor/avisos/emisor";
import { ConcentradorEventos } from "@/servidor/mcp/concentradorEventos";
import { Boveda } from "@/servidor/secretos/boveda";
import { generarClave } from "@/servidor/secretos/cifrado";
import { ProveedorSecretosEntorno } from "@/servidor/secretos/proveedorEntorno";
import type { Servidor } from "@/servidor/http/contexto";
import { manejar } from "@/servidor/http/enrutador";
import { Limitador } from "@/servidor/http/limitador";
import { RUTAS, type ClaveRuta } from "@/servidor/http/rutas";
import { CLAVE_PRUEBA, HuchaCookies, SECRETO_PRUEBA } from "./ayudasAuth";
import type { Bd } from "@/servidor/bd/tipos";
import { crearBdPrueba } from "./bdPrueba";

export const ORIGEN = "http://localhost:3000";
export const CORREO_TITULAR = "titular@ejemplo.com";
export { CLAVE_PRUEBA };

/** Fake clock: it allows "advancing time" in the attempt-limit tests. */
export class Reloj {
  t = 1_800_000_000_000;
  ahora = () => this.t;
  avanzarSegundos(s: number) {
    this.t += s * 1000;
  }
}

/** Complete server with the PGlite database and the owner already seeded. */
export async function crearServidorPrueba() {
  const { bd, cerrar } = await crearBdPrueba();
  const reloj = new Reloj();
  // Seeding needs the library with sign-ups open; the real server keeps them closed.
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  await sembrarTitular(bd, abierta, {
    correo: CORREO_TITULAR,
    nombre: "Titular",
    contrasena: CLAVE_PRUEBA,
  });
  // Vault with a random master key (production's comes from the environment or the guardian).
  const boveda = new Boveda(
    new ProveedorSecretosEntorno({ ENCRYPTION_KEY: generarClave().toString("base64") }),
    almacenClaveDatosBd(bd),
  );
  await boveda.iniciar();
  const srv: Servidor = {
    config: { DATABASE_URL: "pglite", APP_URL: ORIGEN, NODE_ENV: "test" },
    bd,
    auth: crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      enviarCodigo: (persona, codigo) =>
        enviarCodigoDosFactores({ bd, correo: () => srv.correo, origen: ORIGEN }, persona, codigo),
    }),
    limitador: new Limitador(reloj.ahora),
    secretoCsrf: createHmac("sha256", SECRETO_PRUEBA).update("jah:csrf:v1").digest("base64url"),
    claveSello: claveSello(SECRETO_PRUEBA),
    origenPanel: ORIGEN,
    produccion: false,
    boveda,
    // Almost immediate reconnection (in production it waits 1 s, 2 s, 4 s…) so tests are fast.
    eventos: undefined as unknown as ConcentradorEventos,
    avisos: new EmisorAvisos(),
    correo: new EnviadorSinProveedor(),
    limiteRecuperacion: new LimiteEnvios(3),
  };
  srv.eventos = new ConcentradorEventos(
    (id) => resolverDestinoEventos(srv, id),
    () => new Promise((r) => setTimeout(r, 20)),
  );
  return { srv, bd, reloj, cerrar };
}

export interface RespuestaPrueba {
  status: number;
  /** JSON body (or `null` if there is no body). */
  cuerpo: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  cabeceras: Headers;
  /** Only with `crudo`: the response unconsumed. */
  respuesta?: Response;
}

/** Sets the owner's 2FA directly in the database (the inbox requires it from whoever administers). */
export async function activarDosFactoresDelTitular(bd: Bd): Promise<void> {
  await bd.update(user).set({ twoFactorEnabled: true });
  for (const u of await bd.select({ id: user.id }).from(user)) await ponerAplicacion2fa(bd, u.id);
}

/** Gives the person an already confirmed authenticator app (the STRONG factor: the user's flag is not enough). */
export async function ponerAplicacion2fa(bd: Bd, idUsuario: string): Promise<void> {
  await bd
    .insert(twoFactor)
    .values({
      id: `tf-${idUsuario}`,
      secret: "x",
      backupCodes: "y",
      userId: idUsuario,
      verified: true,
    })
    .onConflictDoNothing();
}

export interface OpcionesPeticion {
  /** Values of the route's parameters: `{ sid, id }` for `/servers/:sid/posts/:id`. */
  params?: Record<string, string>;
  /** Returns the `Response` without reading its body (for real time, which never ends). */
  crudo?: boolean;
  /** To cut the request as the browser would on closing the tab. */
  señal?: AbortSignal;
  /** `If-Match` header with the version. */
  version?: number | string;
  /** `Idempotency-Key` header. */
  idempotencia?: string;
  /** URL parameters (`?status=…`). */
  consulta?: Record<string, string>;
  /** Do not send the CSRF token (to test that it is rejected). */
  sinCsrf?: boolean;
  /** Origin to send (default, the panel's). `null` = without an `Origin` header. */
  origen?: string | null;
  ip?: string;
  userAgent?: string;
  /** Extra cookie to send as-is ("name=value"), besides the browser's. */
  cookie?: string;
  /** Cabeceras extra a enviar tal cual (p. ej. `cf-access-jwt-assertion`). */
  cabeceras?: Record<string, string>;
}

/** A test "browser": it stores cookies and requests the CSRF token once. */
export class ClientePrueba {
  readonly hucha = new HuchaCookies();
  private tokenCsrf: string | null = null;

  constructor(private readonly srv: Servidor) {}

  async pedir(
    clave: ClaveRuta,
    cuerpo?: unknown,
    o: OpcionesPeticion = {},
  ): Promise<RespuestaPrueba> {
    const [metodo, plantilla] = clave.split(" ") as [string, string];
    const params = o.params ?? {};
    // `/servers/:sid/posts/:id` + { sid, id } → `/servers/abc/posts/123`
    const ruta = plantilla.replace(/:(\w+)/g, (_, k: string) => params[k] ?? `:${k}`);
    const consulta = o.consulta ? `?${new URLSearchParams(o.consulta)}` : "";
    if (metodo !== "GET" && !o.sinCsrf && !this.tokenCsrf) {
      this.tokenCsrf = (await this.pedir("GET /csrf")).cuerpo.token;
    }
    const cabeceras = this.hucha.cabeceras();
    cabeceras.set("content-type", "application/json");
    if (o.origen !== null) cabeceras.set("origin", o.origen ?? ORIGEN);
    if (!o.sinCsrf && this.tokenCsrf && metodo !== "GET")
      cabeceras.set("x-csrf-token", this.tokenCsrf);
    if (o.version !== undefined) cabeceras.set("if-match", `"${o.version}"`);
    if (o.idempotencia !== undefined) cabeceras.set("idempotency-key", o.idempotencia);
    if (o.ip) cabeceras.set("cf-connecting-ip", o.ip);
    if (o.userAgent) cabeceras.set("user-agent", o.userAgent);
    for (const [k, v] of Object.entries(o.cabeceras ?? {})) cabeceras.set(k, v);
    if (o.cookie)
      cabeceras.set("cookie", [cabeceras.get("cookie"), o.cookie].filter(Boolean).join("; "));
    const req = new Request(`${ORIGEN}/api/v1${ruta}${consulta}`, {
      method: metodo,
      headers: cabeceras,
      signal: o.señal,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const r = await manejar(req, this.srv, RUTAS[clave], params);
    this.hucha.absorber(r);
    if (o.crudo) return { status: r.status, cuerpo: null, cabeceras: r.headers, respuesta: r };
    const texto = await r.text();
    return { status: r.status, cuerpo: texto ? JSON.parse(texto) : null, cabeceras: r.headers };
  }
}
