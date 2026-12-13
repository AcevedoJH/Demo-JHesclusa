/**
 * Piezas anti-spam de los formularios públicos (BE-17, doc 06).
 *
 *  - `VerificadorCaptcha`: INTERFAZ para comprobar el token anti-bot (reCAPTCHA v3, decidido por el titular). Hoy el
 *    servidor usa `VerificadorCaptchaAbierto`, que lo da todo por bueno: el verificador real (Google) se escribe el
 *    día de configurar workers y proveedores y se cambia en `arranque.ts`; nada más cambia. Mientras tanto la defensa
 *    son el campo trampa y el límite de envíos.
 *  - `LimiteEnvios`: ventana deslizante EN MEMORIA por IP. No se guarda la IP en la base de datos ni se mezcla con el
 *    limitador del acceso (que cuenta fallos): aquí cada envío gasta uno.
 */
export interface VerificadorCaptcha {
  /** `true` si el token es válido para esa acción (`contact`, `abuse`). Un token ausente puede ser válido o no según el verificador. */
  verificar(token: string | undefined, accion: "contact" | "abuse", ip: string): Promise<boolean>;
}

export class VerificadorCaptchaAbierto implements VerificadorCaptcha {
  async verificar(): Promise<boolean> {
    return true;
  }
}

/** Dirección FIJA de Google para comprobar un token (nunca la elige quien llama). */
const URL_VERIFICACION = "https://www.google.com/recaptcha/api/siteverify";
/** Puntuación mínima (0 = robot seguro, 1 = persona segura). 0,5 es el valor que recomienda Google por defecto. */
export const UMBRAL_RECAPTCHA = 0.5;

/**
 * Verificador REAL de reCAPTCHA v3 (decidido por el titular, doc 10 §6.2 bis). Falla CERRADO: sin token, con un
 * token que Google no acepta, con la acción cambiada, con puntuación baja o si Google no responde a tiempo, el
 * envío se rechaza (`403 captcha_failed`). El token y el secreto nunca se registran.
 * Nota de red: el panel debe poder salir a `www.google.com` (aislamiento de salida, doc 08).
 */
export class VerificadorRecaptchaV3 implements VerificadorCaptcha {
  constructor(
    private readonly secreto: string,
    private readonly peticion: typeof fetch = fetch,
    private readonly umbral = UMBRAL_RECAPTCHA,
    private readonly plazoMs = 5000,
  ) {}

  async verificar(
    token: string | undefined,
    accion: "contact" | "abuse",
    ip: string,
  ): Promise<boolean> {
    if (token === undefined || token === "") return false;
    try {
      const cuerpo = new URLSearchParams({ secret: this.secreto, response: token, remoteip: ip });
      const r = await this.peticion(URL_VERIFICACION, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: cuerpo,
        redirect: "error",
        signal: AbortSignal.timeout(this.plazoMs),
      });
      if (!r.ok) return false;
      const d = (await r.json()) as { success?: unknown; score?: unknown; action?: unknown };
      return (
        d.success === true &&
        typeof d.score === "number" &&
        d.score >= this.umbral &&
        d.action === accion
      );
    } catch {
      return false;
    }
  }
}

export class LimiteEnvios {
  private porIp = new Map<string, number[]>();
  constructor(
    private readonly max = 5,
    private readonly ventanaMs = 60 * 60_000,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** Segundos que faltan si esa IP ya agotó sus envíos de la ventana; `null` si puede enviar. */
  espera(ip: string): number | null {
    const t = this.ahora();
    const recientes = (this.porIp.get(ip) ?? []).filter((x) => x > t - this.ventanaMs);
    if (recientes.length >= this.max) return Math.ceil((recientes[0]! + this.ventanaMs - t) / 1000);
    return null;
  }

  /** Anota un envío aceptado (también los que el campo trampa descarta: un robot no debe poder sondear gratis). */
  anotar(ip: string): void {
    const t = this.ahora();
    const recientes = (this.porIp.get(ip) ?? []).filter((x) => x > t - this.ventanaMs);
    recientes.push(t);
    this.porIp.set(ip, recientes);
    if (this.porIp.size > 5000) {
      for (const [k, v] of this.porIp)
        if (v.every((x) => x <= t - this.ventanaMs)) this.porIp.delete(k);
    }
  }
}
