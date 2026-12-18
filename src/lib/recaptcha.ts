/**
 * reCAPTCHA v3 in the browser (only for the contact and report forms).
 *
 * Google's script is loaded ONLY when somebody submits one of those forms (not on opening the page nor in the
 * rest of the site) and only if the forms Worker has a site key (`GET {NEXT_PUBLIC_FORMS_URL}/config`).
 * Without a key nothing is loaded and the submission goes without a token (the Worker will reject it: it fails closed). The site key is
 * public; the secret lives only in the Worker and never reaches here.
 */
type Grecaptcha = {
  ready(f: () => void): void;
  execute(clave: string, o: { action: string }): Promise<string>;
};

let claveEnCache: Promise<string | null> | null = null;
let scriptCargado: Promise<void> | null = null;

/** Address of the forms Worker (set at build time). Without it there are no real forms. */
export const urlFormularios = (): string =>
  (process.env.NEXT_PUBLIC_FORMS_URL ?? "").replace(/\/+$/, "");

function pedirClave(): Promise<string | null> {
  const base = urlFormularios();
  if (base === "") return Promise.resolve(null);
  claveEnCache ??= fetch(`${base}/config`, { credentials: "omit" })
    .then((r) => (r.ok ? (r.json() as Promise<{ recaptcha_site_key?: unknown }>) : {}))
    .then((d) => {
      const k = (d as { recaptcha_site_key?: unknown }).recaptcha_site_key;
      return typeof k === "string" && k !== "" ? k : null;
    })
    .catch(() => null);
  return claveEnCache;
}

function cargarScript(clave: string): Promise<void> {
  scriptCargado ??= new Promise<void>((ok, fallo) => {
    const s = document.createElement("script");
    s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(clave)}`;
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => {
      scriptCargado = null; // allows retrying
      fallo(new Error("recaptcha_no_cargado"));
    };
    document.head.appendChild(s);
  });
  return scriptCargado;
}

/** Token for `accion` (`contact` or `abuse`), or `undefined` if reCAPTCHA is not configured or one could not be obtained. */
export async function obtenerTokenRecaptcha(accion: string): Promise<string | undefined> {
  const clave = await pedirClave();
  if (clave === null) return undefined;
  try {
    await cargarScript(clave);
    const g = (window as unknown as { grecaptcha?: Grecaptcha }).grecaptcha;
    if (!g) return undefined;
    await new Promise<void>((ok) => g.ready(ok));
    return await g.execute(clave, { action: accion });
  } catch {
    return undefined;
  }
}

/** For tests only: forgets the loaded key and script. */
export function reiniciarRecaptchaParaPruebas(): void {
  claveEnCache = null;
  scriptCargado = null;
}
