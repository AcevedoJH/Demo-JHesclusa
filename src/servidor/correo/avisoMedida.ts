/**
 * MEASURE NOTICE email (suspend, block, reactivate): the person finds out even if they do not enter the panel
 * (DSA art. 17: reason, category, that a person decides and how to appeal).
 *
 * PURE function: it receives what was already stored and returns subject and text. It sends nothing: the caller passes it through
 * `EnviadorCorreo`, whatever the provider.
 *  - If the person chose a notification language, it goes only in that one; otherwise, bilingual (Spanish and English in the same message).
 *  - It reuses the texts of the "suspended account" screen (`susBodyMan1/3`, `susManual`…): one place for
 *    each sentence, so the email and the screen cannot contradict each other.
 *  - It carries the explanation the owner wrote FOR the person; NEVER the internal note.
 *  - No links with a token: only the panel's address to sign in.
 *  - Deleting the account generates no email (there is nobody left to appeal to and no account to sign in to).
 */
import { CATEGORIAS_MODERACION, claveDeCategoria } from "@/lib/categoriasModeracion";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

export interface DatosAvisoMedida {
  tipo: "suspend" | "block" | "reactivate";
  categoria: string | null;
  /** What the owner wrote for the person. */
  explicacion: string | null;
  /** Warnings in force after the measure (0–3). */
  avisosN: number;
  /** Base address of the panel (no trailing slash). */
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

/** With no language chosen (`null`) it goes bilingual; with a chosen language, only in that one. */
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
