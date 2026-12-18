/**
 * CLOUDFLARE ACCESS IN THE BACKEND: defence in depth for administration.
 *
 * Cloudflare Access sits IN FRONT of `/admin/*` and `/api/v1/admin/*`: it only lets through whoever identifies with
 * their provider (Google…) and 2FA, and adds to every allowed request the `Cf-Access-Jwt-Assertion` header, a JWT signed
 * by Cloudflare. Here that JWT is CHECKED: so even if someone reached the origin without going through Access (a
 * configuration mistake, a badly set tunnel), the administration API answers 403 anyway.
 *
 * What is checked (see `verificarJwtAccess`): format, RS256 algorithm, SIGNATURE with the public keys of YOUR team,
 * issuer (`iss` = your team), audience (`aud` = the AUD tag of THIS Access application) and expiry. At any
 * doubt it rejects ("fails closed"). It is the same logic the guardian Worker already uses, adapted to Node.
 *
 * Three modes (`ACCESS_MODO`):
 *   - `off` (default): nothing is checked. Lets you deploy BEFORE Access is configured.
 *   - `observar`: it is checked and a warning is LOGGED if it is missing or invalid, but nothing is blocked.
 *     Use it for a few days to confirm that Access sends the JWT to ALL administration routes without locking you out.
 *   - `on`: it is REQUIRED; without a valid JWT, 403 `forbidden`.
 * With `observar` or `on`, `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` are needed (validated at startup).
 */
import { ErrorHttp } from "../http/errores";
import { registrarAviso } from "../registro";

/** An RSA public key in JWK format, as Cloudflare publishes it at `/cdn-cgi/access/certs`. */
export interface ClaveJwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
}
/** `forzar = true` asks for a fresh download (an unknown `kid` arrived: Cloudflare rotates its keys). */
export type ObtenerClaves = (forzar: boolean) => Promise<ClaveJwk[]>;

export interface ConfigAccess {
  equipo: string;
  aud: string;
}

/** Valid shape of the team domain and of the AUD tag (also used when validating the configuration). */
export const EQUIPO_ACCESS_VALIDO = /^[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/;
export const AUD_ACCESS_VALIDA = /^[0-9a-f]{64}$/;

const MAX_JWT = 8 * 1024;
/** Margin (seconds) for `exp` and `nbf`: tolerates small clock differences. */
const MARGEN = 30;

function deBase64Url(s: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(Buffer.from(s, "base64url"));
}
function jsonDeBase64Url(s: string): Record<string, unknown> {
  const v: unknown = JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("no es un objeto");
  return v as Record<string, unknown>;
}

/** `true` ONLY if everything is correct; at any doubt, `false`. Never throws. */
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

    // Content: only looked at AFTER the signature has been checked.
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

/* ------------------------------ Access public keys ------------------------------ */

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
 * Downloads (and remembers for 1 h) Access's public keys. Never more than one download per minute, so nobody can make
 * us bombard Cloudflare with made-up JWTs. If it fails, whatever there was is used; with no keys, everything is rejected.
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
        /* whatever there was is kept */
      }
    }
    return m.claves;
  };
}

/** For tests only. */
export function olvidarClavesAccess(): void {
  memorias.clear();
}

/* ------------------------------ the check on the administration routes ------------------------------ */

export interface AjustesAccess {
  ACCESS_MODO?: "off" | "observar" | "on" | undefined;
  ACCESS_TEAM_DOMAIN?: string | undefined;
  ACCESS_AUD?: string | undefined;
}

/** Is it an administration API route? */
export const esRutaAdmin = (req: Request): boolean =>
  new URL(req.url).pathname.startsWith("/api/v1/admin/");

/**
 * Checks the Access JWT on administration requests. Throws 403 if the mode is `on` and it is not valid.
 * `obtenerClaves` can be injected (tests); otherwise the team's keys are downloaded.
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
    // Only a warning: this way the logs show whether Access reaches every route BEFORE switching to `on`.
    registrarAviso({
      mensaje: "access_jwt_no_valido_observado",
      ruta: new URL(req.url).pathname,
      configurado,
    });
    return;
  }
  throw new ErrorHttp(403, "forbidden");
}
