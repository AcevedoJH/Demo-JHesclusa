/**
 * `EnviadorWorker`: el envío REAL de correo del panel. No habla con Brevo: habla con el Worker de avisos de
 * Cloudflare (carpeta `Worker-avisos-jhesclusa`, doc 39), que comprueba la firma, aplica los límites del día y
 * entrega el mensaje a Brevo. Cumple `EnviadorCorreo`, así que el resto del panel no se entera del cambio.
 *
 * La llamada: `POST {AVISOS_WORKER_URL}/v1/send`, cuerpo JSON `{to, subject, text, lang, kind}` y cuatro cabeceras:
 *   X-Jh-Timestamp  segundos Unix
 *   X-Jh-Signature  v1=HMAC-SHA256(secreto, «marca \n POST \n /v1/send \n SHA-256(cuerpo)»)
 *   X-Jh-Key-Id     `current` o `next` (para rotar el secreto sin cortar el servicio, doc 39 §4)
 *   Idempotency-Key UUID: el MISMO valor en el reintento, para que el Worker no mande el correo dos veces
 *
 * Reglas (doc 39 §2):
 *  - `entregado: true` solo con 200/202 (Brevo aceptó el mensaje).
 *  - UN único reintento y solo si es seguro: fallo de red antes de recibir respuesta, o `502` con
 *    `retryable: true` (Brevo caído, nada salió). Con `uncertain` (pudo salir), `409`, `429`, `503`… no se reintenta.
 *  - Nunca se lanza una excepción por un fallo de correo ni se registra el contenido: el correo es un extra y
 *    el texto lleva enlaces con tokens.
 */
import { registrarAviso } from "../registro";
import { createHash, createHmac, randomUUID } from "node:crypto";
import type { EnviadorCorreo, MensajeCorreo } from "./enviador";

const RUTA = "/v1/send";
/** El Worker espera a Brevo hasta 8 s; aquí damos 10 para recibir su respuesta de error en vez de cortar antes. */
const ESPERA_MS = 10_000;
const PAUSA_REINTENTO_MS = 1_000;

export interface OpcionesEnviadorWorker {
  /** Dirección base del Worker, sin la ruta (p. ej. `https://avisos.ejemplo.workers.dev`). */
  urlBase: string;
  secreto: string;
  /** `current` normalmente; `next` mientras se rota el secreto. */
  idClave?: "current" | "next";
  /** Inyectables para probar sin red ni esperas. */
  peticion?: typeof fetch;
  ahora?: () => number;
  pausar?: (ms: number) => Promise<void>;
  /** Registro SIN contenido. */
  registrar?: (evento: Record<string, string | number | boolean>) => void;
}

/** Cadena que se firma: la misma que construye el Worker (`firma.ts`). Cualquier cambio va en los dos sitios. */
export function cadenaCanonica(
  marca: string,
  metodo: string,
  ruta: string,
  cuerpo: Buffer,
): string {
  return `${marca}\n${metodo}\n${ruta}\n${createHash("sha256").update(cuerpo).digest("hex")}`;
}

export function firmar(secreto: string, marca: string, cuerpo: Buffer): string {
  return (
    "v1=" +
    createHmac("sha256", secreto)
      .update(cadenaCanonica(marca, "POST", RUTA, cuerpo))
      .digest("hex")
  );
}

/** Valida la dirección del Worker: HTTPS (o http solo en el propio equipo, para desarrollo), sin ruta ni credenciales. */
export function validarUrlWorker(url: string): URL {
  const u = new URL(url);
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) {
    throw new Error("AVISOS_WORKER_URL debe ser https:// (http solo en localhost)");
  }
  if (u.username || u.password)
    throw new Error("AVISOS_WORKER_URL no debe llevar usuario ni contraseña");
  return u;
}

export class EnviadorWorker implements EnviadorCorreo {
  private readonly url: string;
  private readonly secreto: string;
  private readonly idClave: "current" | "next";
  private readonly peticion: typeof fetch;
  private readonly ahora: () => number;
  private readonly pausar: (ms: number) => Promise<void>;
  private readonly registrar: (e: Record<string, string | number | boolean>) => void;

  constructor(o: OpcionesEnviadorWorker) {
    const base = validarUrlWorker(o.urlBase);
    this.url = `${base.origin}${RUTA}`;
    if (o.secreto.length < 32)
      throw new Error("El secreto de firma de avisos debe tener al menos 32 caracteres");
    this.secreto = o.secreto;
    this.idClave = o.idClave ?? "current";
    this.peticion = o.peticion ?? fetch;
    this.ahora = o.ahora ?? Date.now;
    this.pausar = o.pausar ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.registrar = o.registrar ?? ((e) => registrarAviso({ origen: "correo", ...e }));
  }

  async enviar(m: MensajeCorreo): Promise<{ entregado: boolean }> {
    const cuerpo = Buffer.from(
      JSON.stringify({
        to: m.para,
        subject: m.asunto,
        text: m.texto,
        ...(m.html !== undefined && { html: m.html }),
        lang: m.idioma ?? "es",
        kind: m.tipo,
      }),
    );
    // Una clave por mensaje lógico, igual en el reintento: así el Worker nunca lo manda dos veces.
    const clave = randomUUID();
    const primero = await this.intentar(cuerpo, clave);
    if (primero !== "reintentar") return { entregado: primero === "entregado" };
    await this.pausar(PAUSA_REINTENTO_MS);
    return { entregado: (await this.intentar(cuerpo, clave)) === "entregado" };
  }

  private async intentar(
    cuerpo: Buffer,
    clave: string,
  ): Promise<"entregado" | "fallido" | "reintentar"> {
    const marca = String(Math.floor(this.ahora() / 1000));
    let r: Response;
    try {
      r = await this.peticion(this.url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(ESPERA_MS),
        headers: {
          "content-type": "application/json",
          "x-jh-timestamp": marca,
          "x-jh-signature": firmar(this.secreto, marca, cuerpo),
          "x-jh-key-id": this.idClave,
          "idempotency-key": clave,
        },
        body: new Uint8Array(cuerpo),
      });
    } catch {
      // Sin respuesta (red, DNS, tiempo agotado): el Worker puede no haberlo visto. Se reintenta UNA vez con la
      // misma clave; si sí lo recibió, su idempotencia evita el duplicado (o devuelve 409 si sigue en curso).
      this.registrar({ evento: "worker_sin_respuesta" });
      return "reintentar";
    }
    if (r.status === 200 || r.status === 202) {
      // No hace falta leer la respuesta; se libera la conexión sin esperar.
      r.body?.cancel().catch(() => undefined);
      return "entregado";
    }
    let detalle: { error?: string; retryable?: boolean; uncertain?: boolean } = {};
    try {
      detalle = (await r.json()) as typeof detalle;
    } catch {
      /* sin cuerpo legible: se trata solo por el código */
    }
    this.registrar({
      evento: "worker_rechazo",
      estado: r.status,
      error: String(detalle.error ?? ""),
    });
    // Solo es seguro repetir cuando Brevo falló y SEGURO no salió nada.
    return r.status === 502 && detalle.retryable === true ? "reintentar" : "fallido";
  }
}
