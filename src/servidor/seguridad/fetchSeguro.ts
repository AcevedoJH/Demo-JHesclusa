/**
 * Cliente HTTP saliente seguro para servidores MCP externos (BE-6 paso 6.1).
 *
 * Garantías:
 *  - Solo https; certificado SIEMPRE verificado (`rejectUnauthorized: true`).
 *  - El DNS se resuelve UNA vez por conexión, se exige que TODAS las
 *    direcciones sean públicas y se conecta a esa IP ya verificada, con SNI
 *    del nombre original (evita DNS rebinding y TOCTOU).
 *  - Nunca sigue redirecciones (3xx → error): el token no puede viajar a otro host.
 *  - Límites de tiempo (cabeceras), de inactividad y de tamaño de respuesta.
 *  - `hostFijo` ancla el cliente a un único host (donde va el token).
 *  - `hostBloqueado` permite la lista de bloqueo global (paso 6.8).
 */
import https from "node:https";
import { Readable, Transform } from "node:stream";
import type { LookupFunction } from "node:net";
import { esDireccionPublica } from "./direccionesIp";
import {
  ErrorDestino,
  PUERTOS_PERMITIDOS,
  resolutorDns,
  resolverDestino,
  validarUrlExterna,
  type Resolutor,
} from "./destinoExterno";

export interface OpcionesFetchSeguro {
  /** Tiempo máximo hasta recibir las cabeceras. */
  timeoutMs?: number;
  /** Tiempo máximo sin recibir datos del cuerpo. */
  inactividadMs?: number;
  /** Tope de bytes del cuerpo de la respuesta. */
  maxRespuestaBytes?: number;
  puertosPermitidos?: readonly number[];
  resolutor?: Resolutor;
  esDireccionPublica?: (ip: string) => boolean;
  /** CA adicionales de confianza (solo pruebas). La verificación nunca se desactiva. */
  ca?: string | Buffer;
  /** Si se indica, solo se permite este host. */
  hostFijo?: string;
  hostBloqueado?: (host: string) => boolean | Promise<boolean>;
}

export const LIMITES_POR_DEFECTO = {
  timeoutMs: 10_000,
  inactividadMs: 60_000,
  maxRespuestaBytes: 5 * 1024 * 1024,
} as const;

type FetchSeguro = typeof fetch;

function aCabeceras(init?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  new Headers(init).forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

export function crearFetchSeguro(opciones: OpcionesFetchSeguro = {}): FetchSeguro {
  const timeoutMs = opciones.timeoutMs ?? LIMITES_POR_DEFECTO.timeoutMs;
  const inactividadMs = opciones.inactividadMs ?? LIMITES_POR_DEFECTO.inactividadMs;
  const maxBytes = opciones.maxRespuestaBytes ?? LIMITES_POR_DEFECTO.maxRespuestaBytes;
  const puertos = opciones.puertosPermitidos ?? PUERTOS_PERMITIDOS;
  const resolutor = opciones.resolutor ?? resolutorDns;
  const esPublica = opciones.esDireccionPublica ?? esDireccionPublica;

  const lookup: LookupFunction = (hostname, opts, cb) => {
    resolverDestino(hostname, resolutor, esPublica).then(
      (dirs) => {
        if ((opts as { all?: boolean }).all) {
          (cb as unknown as (e: null, d: typeof dirs) => void)(null, dirs);
        } else {
          cb(null, dirs[0].address, dirs[0].family);
        }
      },
      (e: unknown) => cb(e as NodeJS.ErrnoException, "", 0),
    );
  };

  return async (entrada, init = {}) => {
    if (typeof entrada !== "string" && !(entrada instanceof URL)) {
      throw new TypeError("solo se admite una dirección (texto o URL), no un objeto Request");
    }
    const { url, host } = validarUrlExterna(String(entrada), { puertosPermitidos: puertos });
    if (opciones.hostFijo && host !== opciones.hostFijo.toLowerCase()) {
      throw new ErrorDestino("host_bloqueado", "host distinto del servidor registrado");
    }
    if (opciones.hostBloqueado && (await opciones.hostBloqueado(host))) {
      throw new ErrorDestino("host_bloqueado");
    }
    const metodo = (init.method ?? "GET").toUpperCase();
    const cuerpo = init.body ?? null;
    if (cuerpo !== null && typeof cuerpo !== "string" && !(cuerpo instanceof Uint8Array)) {
      throw new TypeError("cuerpo no soportado");
    }
    const cabeceras = aCabeceras(init.headers);
    cabeceras["accept-encoding"] = "identity";
    delete cabeceras["host"];
    if (cuerpo !== null) cabeceras["content-length"] = String(Buffer.byteLength(cuerpo));

    return new Promise<Response>((resolve, reject) => {
      let terminado = false;
      const fallar = (e: unknown) => {
        if (terminado) return;
        terminado = true;
        clearTimeout(temporizador);
        req.destroy();
        reject(e);
      };
      const req = https.request(
        {
          protocol: "https:",
          hostname: host,
          port: url.port === "" ? 443 : Number(url.port),
          path: `${url.pathname}${url.search}`,
          method: metodo,
          headers: cabeceras,
          servername: host,
          lookup,
          rejectUnauthorized: true,
          ca: opciones.ca,
          agent: false,
        },
        (res) => {
          clearTimeout(temporizador);
          const estado = res.statusCode ?? 0;
          if (estado >= 300 && estado < 400) {
            res.resume();
            return fallar(new ErrorDestino("redireccion_no_permitida"));
          }
          const declarada = Number(res.headers["content-length"] ?? NaN);
          if (Number.isFinite(declarada) && declarada > maxBytes) {
            res.resume();
            return fallar(new ErrorDestino("respuesta_demasiado_grande"));
          }
          terminado = true;
          const h = new Headers();
          for (let i = 0; i < res.rawHeaders.length; i += 2)
            h.append(res.rawHeaders[i], res.rawHeaders[i + 1]);
          const sinCuerpo = estado === 204 || estado === 205 || estado === 304 || metodo === "HEAD";
          let cuenta = 0;
          const tope = new Transform({
            transform(trozo: Buffer, _enc, done) {
              cuenta += trozo.length;
              if (cuenta > maxBytes) done(new ErrorDestino("respuesta_demasiado_grande"));
              else done(null, trozo);
            },
          });
          res.setTimeout(inactividadMs, () => res.destroy(new ErrorDestino("tiempo_agotado")));
          res.on("error", (e) => tope.destroy(e));
          const web = sinCuerpo
            ? null
            : (Readable.toWeb(res.pipe(tope)) as unknown as ReadableStream<Uint8Array>);
          if (sinCuerpo) res.resume();
          resolve(
            new Response(web, { status: estado, statusText: res.statusMessage ?? "", headers: h }),
          );
        },
      );
      const temporizador = setTimeout(() => fallar(new ErrorDestino("tiempo_agotado")), timeoutMs);
      req.on("error", fallar);
      const senal = init.signal;
      if (senal) {
        if (senal.aborted) return fallar(senal.reason ?? new Error("abortado"));
        senal.addEventListener("abort", () => req.destroy(senal.reason ?? new Error("abortado")), {
          once: true,
        });
      }
      req.end(cuerpo as string | Uint8Array | null);
    });
  };
}
