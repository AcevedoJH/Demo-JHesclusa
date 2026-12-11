/**
 * CLOUDFLARE ACCESS EN EL BACKEND (ADR-025, BE-13): defensa en profundidad para la administración.
 *
 * Cloudflare Access va DELANTE de `/admin/*` y `/api/v1/admin/*`: solo deja pasar a quien se identifica con su
 * proveedor (Google…) y 2FA, y añade a cada petición permitida la cabecera `Cf-Access-Jwt-Assertion`, un JWT firmado
 * por Cloudflare. Aquí se COMPRUEBA ese JWT: así, aunque alguien alcanzara el origen sin pasar por Access (un error
 * de configuración, un túnel mal puesto), la API de administración responde 403 igualmente.
 *
 * Se comprueba (ver `verificarJwtAccess`): formato, algoritmo RS256, FIRMA con las claves públicas de TU equipo,
 * emisor (`iss` = tu equipo), audiencia (`aud` = la AUD tag de ESTA aplicación Access) y caducidad. Ante cualquier
 * duda se rechaza («falla cerrado»). Es la misma lógica que ya usa el Worker guardián (G7), adaptada a Node.
 *
 * Tres modos (`ACCESS_MODO`):
 *   - `off` (por defecto): no se comprueba nada. Sirve para desplegar ANTES de tener Access configurado.
 *   - `observar`: se comprueba y se REGISTRA (aviso en los logs) si faltara o fuera inválido, pero NO se bloquea.
 *     Úsalo unos días para confirmar que Access envía el JWT a TODAS las rutas de administración sin dejarte fuera.
 *   - `on`: se EXIGE; sin JWT válido, 403 `forbidden`.
 * Con `observar` u `on` hacen falta `ACCESS_TEAM_DOMAIN` y `ACCESS_AUD` (se valida al arrancar).
 */
import { ErrorHttp } from "../http/errores";
import { registrarAviso } from "../registro";

/** Una clave pública RSA en formato JWK, como la publica Cloudflare en `/cdn-cgi/access/certs`. */
export interface ClaveJwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
}
/** `forzar = true` pide una descarga fresca (llegó un `kid` desconocido: Cloudflare rota sus claves). */
export type ObtenerClaves = (forzar: boolean) => Promise<ClaveJwk[]>;

export interface ConfigAccess {
  equipo: string;
  aud: string;
}

/** Forma válida del dominio de equipo y de la AUD tag (se usan también al validar la configuración). */
export const EQUIPO_ACCESS_VALIDO = /^[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/;
export const AUD_ACCESS_VALIDA = /^[0-9a-f]{64}$/;

const MAX_JWT = 8 * 1024;
/** Margen (segundos) para `exp` y `nbf`: tolera pequeños desajustes de reloj. */
const MARGEN = 30;

function deBase64Url(s: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(Buffer.from(s, "base64url"));
}
function jsonDeBase64Url(s: string): Record<string, unknown> {
  const v: unknown = JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("no es un objeto");
  return v as Record<string, unknown>;
}

/** `true` SOLO si todo es correcto; ante cualquier duda, `false`. Nunca lanza. */
export async function verificarJwtAccess(
  jwt: string | null,
  cfg: ConfigAccess,
  obtenerClaves: ObtenerClaves,
  ahora: number,
): Promise<boolean> {
  try {
    if (!jwt || jwt.length > MAX_JWT) return false;
    const partes = jwt.split(".");
    if (partes.length !== 3) return false;
    const [cabeceraB64, contenidoB64, firmaB64] = partes as [string, string, string];

    const cabecera = jsonDeBase64Url(cabeceraB64);
    if (cabecera["alg"] !== "RS256" || typeof cabecera["kid"] !== "string") return false;
    const kid = cabecera["kid"];

    let claves = await obtenerClaves(false);
    let clave = claves.find((k) => k.kid === kid);
    if (!clave) {
      claves = await obtenerClaves(true);
      clave = claves.find((k) => k.kid === kid);
    }
    if (clave?.kty !== "RSA") return false;
    const importada = await crypto.subtle.importKey(
      "jwk",
      { kty: "RSA", n: clave.n, e: clave.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const firmaValida = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      importada,
      deBase64Url(firmaB64),
      new TextEncoder().encode(`${cabeceraB64}.${contenidoB64}`),
    );
    if (!firmaValida) return false;

    // Contenido: solo se mira DESPUÉS de comprobar la firma.
    const c = jsonDeBase64Url(contenidoB64);
    if (c["iss"] !== `https://${cfg.equipo}`) return false;
    const aud = c["aud"];
    const audiencias = Array.isArray(aud) ? aud : [aud];
    if (!audiencias.includes(cfg.aud)) return false;
    const exp = c["exp"];
    if (typeof exp !== "number" || !Number.isFinite(exp) || exp + MARGEN < ahora) return false;
    const nbf = c["nbf"];
    if (nbf !== undefined && (typeof nbf !== "number" || nbf - MARGEN > ahora)) return false;
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------ claves públicas de Access ------------------------------ */

const VIGENCIA_MS = 60 * 60 * 1000;
const MIN_ENTRE_DESCARGAS_MS = 60 * 1000;
const TIEMPO_MAXIMO_MS = 3000;

interface Memoria {
  claves: ClaveJwk[];
  en: number;
  ultimoIntento: number;
}
const memorias = new Map<string, Memoria>();

function aClaves(json: unknown): ClaveJwk[] {
  const keys = (json as { keys?: unknown } | null)?.keys;
  if (!Array.isArray(keys)) return [];
  const salida: ClaveJwk[] = [];
  for (const k of keys as unknown[]) {
    if (typeof k !== "object" || k === null) continue;
    const { kid, kty, n, e } = k as Record<string, unknown>;
    if (
      typeof kid === "string" &&
      typeof kty === "string" &&
      typeof n === "string" &&
      typeof e === "string"
    )
      salida.push({ kid, kty, n, e });
  }
  return salida;
}

/**
 * Descarga (y recuerda 1 h) las claves públicas de Access. Nunca más de una descarga por minuto, para que nadie nos
 * haga bombardear a Cloudflare con JWT inventados. Si falla, se usa lo que hubiera; sin claves, se rechaza todo.
 */
export function clavesDeAccess(
  equipo: string,
  descargar: typeof fetch = fetch,
  ahoraMs: () => number = Date.now,
): ObtenerClaves {
  return async (forzar) => {
    const ahora = ahoraMs();
    const m = memorias.get(equipo) ?? { claves: [], en: 0, ultimoIntento: 0 };
    memorias.set(equipo, m);
    const caducada = m.en === 0 || ahora - m.en > VIGENCIA_MS;
    if ((caducada || forzar) && ahora - m.ultimoIntento > MIN_ENTRE_DESCARGAS_MS) {
      m.ultimoIntento = ahora;
      try {
        const r = await descargar(`https://${equipo}/cdn-cgi/access/certs`, {
          redirect: "manual",
          signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
        });
        if (r.ok) {
          const claves = aClaves(await r.json());
          if (claves.length > 0) {
            m.claves = claves;
            m.en = ahora;
          }
        }
      } catch {
        /* se conserva lo que hubiera */
      }
    }
    return m.claves;
  };
}

/** Solo para pruebas. */
export function olvidarClavesAccess(): void {
  memorias.clear();
}

/* ------------------------------ el control en las rutas de administración ------------------------------ */

export interface AjustesAccess {
  ACCESS_MODO?: "off" | "observar" | "on" | undefined;
  ACCESS_TEAM_DOMAIN?: string | undefined;
  ACCESS_AUD?: string | undefined;
}

/** ¿Es una ruta de la API de administración? */
export const esRutaAdmin = (req: Request): boolean =>
  new URL(req.url).pathname.startsWith("/api/v1/admin/");

/**
 * Comprueba el JWT de Access en las peticiones de administración. Lanza 403 si el modo es `on` y no es válido.
 * `obtenerClaves` se puede inyectar (pruebas); si no, se descargan las del equipo.
 */
export async function exigirAccessAdmin(
  req: Request,
  ajustes: AjustesAccess,
  obtenerClaves?: ObtenerClaves,
  ahoraSeg: number = Math.floor(Date.now() / 1000),
): Promise<void> {
  const modo = ajustes.ACCESS_MODO ?? "off";
  if (modo === "off" || !esRutaAdmin(req)) return;
  const equipo = (ajustes.ACCESS_TEAM_DOMAIN ?? "").toLowerCase();
  const aud = (ajustes.ACCESS_AUD ?? "").toLowerCase();
  const configurado = EQUIPO_ACCESS_VALIDO.test(equipo) && AUD_ACCESS_VALIDA.test(aud);
  const ok =
    configurado &&
    (await verificarJwtAccess(
      req.headers.get("cf-access-jwt-assertion"),
      { equipo, aud },
      obtenerClaves ?? clavesDeAccess(equipo),
      ahoraSeg,
    ));
  if (ok) return;
  if (modo === "observar") {
    // Solo se avisa: así se ve en los logs si Access llega a todas las rutas ANTES de pasar a `on`.
    registrarAviso({
      mensaje: "access_jwt_no_valido_observado",
      ruta: new URL(req.url).pathname,
      configurado,
    });
    return;
  }
  throw new ErrorHttp(403, "forbidden");
}
