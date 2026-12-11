/**
 * Correo de AVISO DE MEDIDA (suspender, bloquear, reactivar): la persona se entera aunque no entre al panel
 * (DSA art. 17: motivo, categoría, que decide una persona y cómo reclamar; doc 11 §6).
 *
 * Función PURA: recibe lo que ya se guardó y devuelve asunto y texto. No envía nada: quien la llama lo pasa por
 * `EnviadorCorreo`, sea cual sea el proveedor (hoy ninguno; mañana el Worker de avisos del panel).
 *  - Si la persona eligió idioma de notificaciones, sale solo en ese; si no, bilingüe (español e inglés en el mismo mensaje).
 *  - Reutiliza los textos de la pantalla de «cuenta suspendida» (`susBodyMan1/3`, `susManual`…): un solo sitio para
 *    cada frase, así el correo y la pantalla no pueden contradecirse.
 *  - Lleva la explicación que escribió el titular PARA la persona; JAMÁS la nota interna.
 *  - Sin enlaces con token: solo la dirección del panel para iniciar sesión.
 *  - Borrar la cuenta no genera correo (ya no hay a quién reclamar ni cuenta a la que entrar).
 */
import { CATEGORIAS_MODERACION, claveDeCategoria } from "@/lib/categoriasModeracion";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

export interface DatosAvisoMedida {
  tipo: "suspend" | "block" | "reactivate";
  categoria: string | null;
  /** Lo que escribió el titular para la persona. */
  explicacion: string | null;
  /** Avisos vigentes tras la medida (0–3). */
  avisosN: number;
  /** Dirección base del panel (sin barra final). */
  urlPanel: string;
}

const SEPARADOR = "\n\n—————\n\n";

const TEXTOS = {
  es: {
    asunto: {
      suspend: "Tu cuenta de JHesclusa ha sido suspendida",
      block: "Tu cuenta de JHesclusa ha sido bloqueada",
      reactivate: "Tu cuenta de JHesclusa vuelve a estar activa",
    },
    reactivarLimpio:
      "Una persona ha revisado tu caso y tu cuenta vuelve a estar activa, sin aviso.",
    reactivarAviso: (n: number) =>
      `Una persona ha revisado tu caso y tu cuenta vuelve a estar activa, con un aviso (${n} de 3). Los avisos caducan a los 12 meses del último; con el tercero la cuenta se bloquea.`,
    entrar: (url: string) => `Para ver los detalles, inicia sesión en ${url}/login.`,
    vias: (url: string) =>
      `Puedes dar tu versión y reclamar desde ${url}/login: se revisará de nuevo por una persona, sin demora indebida.`,
    categoria: "Categoría",
    motivo: "Motivo",
  },
  en: {
    asunto: {
      suspend: "Your JHesclusa account has been suspended",
      block: "Your JHesclusa account has been blocked",
      reactivate: "Your JHesclusa account is active again",
    },
    reactivarLimpio:
      "A person has reviewed your case and your account is active again, without a warning.",
    reactivarAviso: (n: number) =>
      `A person has reviewed your case and your account is active again, with a warning (${n} of 3). Warnings expire 12 months after the last one; the third one blocks the account.`,
    entrar: (url: string) => `To see the details, sign in at ${url}/login.`,
    vias: (url: string) =>
      `You can give your side and appeal from ${url}/login: a person will review it again without undue delay.`,
    categoria: "Category",
    motivo: "Reason",
  },
} as const;

function parte(idioma: "es" | "en", d: DatosAvisoMedida): string {
  const x = TEXTOS[idioma];
  const dic = idioma === "es" ? es : en;
  if (d.tipo === "reactivate")
    return [
      d.avisosN > 0 ? x.reactivarAviso(d.avisosN) : x.reactivarLimpio,
      x.entrar(d.urlPanel),
    ].join("\n\n");
  const lineas = [d.tipo === "block" ? dic.susBodyMan3 : dic.susBodyMan1];
  if (d.categoria && CATEGORIAS_MODERACION.some((c) => c.id === d.categoria))
    lineas.push(`${x.categoria}: ${dic[claveDeCategoria(d.categoria)]}`);
  if (d.explicacion?.trim()) lineas.push(`${x.motivo}:\n${d.explicacion.trim()}`);
  lineas.push(dic.susManual, x.vias(d.urlPanel));
  return lineas.join("\n\n");
}

/** Sin idioma elegido (`null`) sale bilingüe; con idioma elegido, solo en ese. */
export function componerAvisoMedida(
  d: DatosAvisoMedida,
  idioma: "es" | "en" | null = null,
): { asunto: string; texto: string } {
  if (idioma) return { asunto: TEXTOS[idioma].asunto[d.tipo], texto: parte(idioma, d) };
  return {
    asunto: `${TEXTOS.es.asunto[d.tipo]} / ${TEXTOS.en.asunto[d.tipo]}`,
    texto: parte("es", d) + SEPARADOR + parte("en", d),
  };
}
