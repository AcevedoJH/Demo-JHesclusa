/**
 * `EnviadorWorker`: the panel's REAL email sending. It does not talk to Brevo: it talks to the Cloudflare
 * notice Worker (folder `Worker-avisos-jhesclusa`), which checks the signature, applies the day's limits and
 * hands the message to Brevo. It fulfils `EnviadorCorreo`, so the rest of the panel does not notice the change.
 *
 * The call: `POST {AVISOS_WORKER_URL}/v1/send`, JSON body `{to, subject, text, lang, kind}` and four headers:
 *   X-Jh-Timestamp  Unix seconds
 *   X-Jh-Signature  v1=HMAC-SHA256(secret, "timestamp \n POST \n /v1/send \n SHA-256(body)")
 *   X-Jh-Key-Id     `current` or `next` (to rotate the secret without cutting the service)
 *   Idempotency-Key UUID: the SAME value on the retry, so the Worker does not send the email twice
 *
 * Rules:
 *  - `entregado: true` only with 200/202 (the provider accepted the message).
 *  - A SINGLE retry and only if safe: network failure before receiving a response, or `502` with
 *    `retryable: true` (provider down, nothing went out). With `uncertain` (it may have gone out), `409`, `429`, `503`… it is not retried.
 *  - An exception is never thrown for an email failure and the content is never logged: email is an extra and
 *    the text carries links with tokens.
 */
import { registrarAviso } from "../registro";
import { createHash, createHmac, randomUUID } from "node:crypto";
import type { EnviadorCorreo, MensajeCorreo } from "./enviador";

const RUTA = "/v1/send";
/** The Worker waits for the provider up to 8 s; here we give 10 so as to receive its error response instead of cutting earlier. */
const ESPERA_MS = 10_000;
const PAUSA_REINTENTO_MS = 1_000;

export interface OpcionesEnviadorWorker {
  /** Base address of the Worker, without the path (e.g. `https://notices.example.workers.dev`). */
  urlBase: string;
  secreto: string;
  /** `current` normally; `next` while the secret is being rotated. */
  idClave?: "current" | "next";
  /** Injectable to test without a network or waits. */
  peticion?: typeof fetch;
  ahora?: () => number;
  pausar?: (ms: number) => Promise<void>;
  /** Log WITHOUT content. */
  registrar?: (evento: Record<string, string | number | boolean>) => void;
}

/** String that is signed: the same one the Worker builds (`firma.ts`). Any change goes in both places. */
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

/** Validates the Worker's address: HTTPS (or http only on the machine itself, for development), no path or credentials. */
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
    // One key per logical message, the same on the retry: so the Worker never sends it twice.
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
      // No response (network, DNS, timeout): the Worker may not have seen it. It is retried ONCE with the
      // same key; if it did receive it, its idempotency avoids the duplicate (or returns 409 if it is still in progress).
      this.registrar({ evento: "worker_sin_respuesta" });
      return "reintentar";
    }
    if (r.status === 200 || r.status === 202) {
      // There is no need to read the response; the connection is released without waiting.
      r.body?.cancel().catch(() => undefined);
      return "entregado";
    }
    let detalle: { error?: string; retryable?: boolean; uncertain?: boolean } = {};
    try {
      detalle = (await r.json()) as typeof detalle;
    } catch {
      /* no readable body: handled by the code alone */
    }
    this.registrar({
      evento: "worker_rechazo",
      estado: r.status,
      error: String(detalle.error ?? ""),
    });
    // It is only safe to repeat when the provider failed and it is CERTAIN nothing went out.
    return r.status === 502 && detalle.retryable === true ? "reintentar" : "fallido";
  }
}
