/**
 * Ayudas para probar la API SIN navegador ni servidor web: se construyen `Request` de verdad y se
 * llama a los mismos manejadores que usan las rutas de Next (la tabla `RUTAS`).
 */
import { createHmac } from "node:crypto";
import { crearAuth } from "@/servidor/auth/auth";
import { sembrarTitular } from "@/servidor/auth/siembra";
import type { Servidor } from "@/servidor/http/contexto";
import { manejar } from "@/servidor/http/enrutador";
import { Limitador } from "@/servidor/http/limitador";
import { RUTAS, type ClaveRuta } from "@/servidor/http/rutas";
import { CLAVE_PRUEBA, HuchaCookies, SECRETO_PRUEBA } from "./ayudasAuth";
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
  const srv: Servidor = {
    config: { DATABASE_URL: "pglite", APP_URL: ORIGEN, NODE_ENV: "test" },
    bd,
    auth: crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN }),
    limitador: new Limitador(reloj.ahora),
    secretoCsrf: createHmac("sha256", SECRETO_PRUEBA).update("jah:csrf:v1").digest("base64url"),
    origenPanel: ORIGEN,
    produccion: false,
  };
  return { srv, bd, reloj, cerrar };
}

export interface RespuestaPrueba {
  status: number;
  /** Cuerpo JSON (o `null` si no hay cuerpo). */
  cuerpo: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  cabeceras: Headers;
}

export interface OpcionesPeticion {
  /** No enviar el token CSRF (para probar que se rechaza). */
  sinCsrf?: boolean;
  /** Origen a enviar (por defecto el del panel). `null` = sin cabecera `Origin`. */
  origen?: string | null;
  ip?: string;
  userAgent?: string;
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
    const [metodo, ruta] = clave.split(" ") as [string, string];
    if (metodo !== "GET" && !o.sinCsrf && !this.tokenCsrf) {
      this.tokenCsrf = (await this.pedir("GET /csrf")).cuerpo.token;
    }
    const cabeceras = this.hucha.cabeceras();
    cabeceras.set("content-type", "application/json");
    if (o.origen !== null) cabeceras.set("origin", o.origen ?? ORIGEN);
    if (!o.sinCsrf && this.tokenCsrf && metodo !== "GET")
      cabeceras.set("x-csrf-token", this.tokenCsrf);
    if (o.ip) cabeceras.set("cf-connecting-ip", o.ip);
    if (o.userAgent) cabeceras.set("user-agent", o.userAgent);
    const req = new Request(`${ORIGEN}/api/v1${ruta}`, {
      method: metodo,
      headers: cabeceras,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const r = await manejar(req, this.srv, RUTAS[clave]);
    this.hucha.absorber(r);
    const texto = await r.text();
    return { status: r.status, cuerpo: texto ? JSON.parse(texto) : null, cabeceras: r.headers };
  }
}
