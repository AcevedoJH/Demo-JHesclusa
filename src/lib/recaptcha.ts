/**
 * reCAPTCHA v3 en el navegador (solo para los formularios de contacto y de denuncias).
 *
 * El script de Google se carga SOLO cuando alguien envía uno de esos formularios (no al abrir la página ni en el
 * resto del sitio) y solo si el Worker de formularios tiene clave de sitio (`GET {NEXT_PUBLIC_FORMS_URL}/config`, doc 43).
 * Sin clave no se carga nada y el envío va sin token (el Worker lo rechazará: falla cerrado). La clave de sitio es
 * pública; el secreto vive solo en el Worker y nunca llega aquí.
 */
type Grecaptcha = {
  ready(f: () => void): void;
  execute(clave: string, o: { action: string }): Promise<string>;
};

let claveEnCache: Promise<string | null> | null = null;
let scriptCargado: Promise<void> | null = null;

/** Dirección del Worker de formularios (se fija al compilar). Sin ella no hay formularios reales. */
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
      scriptCargado = null; // permite reintentar
      fallo(new Error("recaptcha_no_cargado"));
    };
    document.head.appendChild(s);
  });
  return scriptCargado;
}

/** Token para `accion` (`contact` o `abuse`), o `undefined` si no hay reCAPTCHA configurado o no se pudo obtener. */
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

/** Solo para pruebas: olvida la clave y el script cargados. */
export function reiniciarRecaptchaParaPruebas(): void {
  claveEnCache = null;
  scriptCargado = null;
}
