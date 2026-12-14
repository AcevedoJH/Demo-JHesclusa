/**
 * Ayudas para probar la API SIN navegador ni servidor web: se construyen `Request` de verdad y se
 * llama a los mismos manejadores que usan las rutas de Next (la tabla `RUTAS`).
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

/** Reloj falso: permite «avanzar el tiempo» en las pruebas del límite de intentos. */
export class Reloj {
  t = 1_800_000_000_000;
  ahora = () => this.t;
  avanzarSegundos(s: number) {
    this.t += s * 1000;
  }
}

/** Servidor completo con la base de datos de PGlite y el titular ya sembrado. */
export async function crearServidorPrueba() {
  const { bd, cerrar } = await crearBdPrueba();
  const reloj = new Reloj();
  // Para sembrar hace falta la librería con altas abiertas; el servidor real las lleva cerradas.
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  await sembrarTitular(bd, abierta, {
    correo: CORREO_TITULAR,
    nombre: "Titular",
    contrasena: CLAVE_PRUEBA,
  });
  // Bóveda con una clave maestra aleatoria (la de producción sale del entorno o del guardián).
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
    // Reconexión casi inmediata (en producción espera 1 s, 2 s, 4 s…) para que las pruebas sean rápidas.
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
  /** Cuerpo JSON (o `null` si no hay cuerpo). */
  cuerpo: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  cabeceras: Headers;
  /** Solo con `crudo`: la respuesta sin consumir. */
  respuesta?: Response;
}

/** Pone el 2FA al titular directamente en la base de datos (la bandeja lo exige a quien administra). */
export async function activarDosFactoresDelTitular(bd: Bd): Promise<void> {
  await bd.update(user).set({ twoFactorEnabled: true });
  for (const u of await bd.select({ id: user.id }).from(user)) await ponerAplicacion2fa(bd, u.id);
}

/** Da a la persona una aplicación autenticadora ya confirmada (el factor FUERTE: no basta el flag del usuario). */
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
  /** Valores de los parámetros de la ruta: `{ sid, id }` para `/servers/:sid/posts/:id`. */
  params?: Record<string, string>;
  /** Devuelve la `Response` sin leer su cuerpo (para el tiempo real, que no termina nunca). */
  crudo?: boolean;
  /** Para cortar la petición como lo haría el navegador al cerrar la pestaña. */
  señal?: AbortSignal;
  /** Cabecera `If-Match` con la versión. */
  version?: number | string;
  /** Cabecera `Idempotency-Key`. */
  idempotencia?: string;
  /** Parámetros de la URL (`?status=…`). */
  consulta?: Record<string, string>;
  /** No enviar el token CSRF (para probar que se rechaza). */
  sinCsrf?: boolean;
  /** Origen a enviar (por defecto el del panel). `null` = sin cabecera `Origin`. */
  origen?: string | null;
  ip?: string;
  userAgent?: string;
  /** Cookie extra a enviar tal cual («nombre=valor»), además de las del navegador. */
  cookie?: string;
  /** Cabeceras extra a enviar tal cual (p. ej. `cf-access-jwt-assertion`). */
  cabeceras?: Record<string, string>;
}

/** Un «navegador» de pruebas: guarda cookies y pide el token CSRF una vez. */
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
