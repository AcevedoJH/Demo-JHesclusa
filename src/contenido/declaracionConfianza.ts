/**
 * Texto de la DECLARACIÓN DE CONFIANZA para añadir un servidor MCP externo (doc 12 §3, BE-6 paso 6.3).
 *
 * REGLAS (es un repositorio de textos de SOLO AÑADIR):
 *  - Cada versión es un literal CONGELADO: nunca se edita una versión ya publicada. Para cambiar una
 *    palabra se AÑADE una versión nueva al final de `VERSIONES_DECLARACION`. Así se puede mostrar siempre
 *    el texto exacto que aceptó cada persona.
 *  - La interfaz y el servidor leen de AQUÍ (una sola copia). El servidor guarda la versión y la huella
 *    SHA-256 (`src/servidor/confianza/texto.ts`); la prueba `declaracionTexto.test.ts` fija las huellas
 *    de las versiones ya publicadas y falla si alguien edita una en lugar de añadir otra.
 *  - BORRADOR pendiente de revisión profesional (doc 10): los textos legales los revisa un abogado antes
 *    de invitar a nadie.
 */
import type { Idioma } from "@/lib/preferencias";

export interface TextoDeclaracion {
  titulo: string;
  /** Qué puede pasar y qué asume la persona. */
  puntos: readonly string[];
  /** Introduce la dirección a la que se conectará. */
  donde: string;
  /** Constancia: qué se guarda. */
  registro: string;
  /** Texto de la casilla; termina en «:» y va seguido del dominio. */
  casilla: string;
}

export interface VersionDeclaracion {
  version: string;
  es: TextoDeclaracion;
  en: TextoDeclaracion;
}

export const VERSIONES_DECLARACION: readonly VersionDeclaracion[] = [
  {
    version: "2026-12-02.1",
    es: {
      titulo: "Este servidor no procede de Hesclusa y no lo hemos revisado ni avalado.",
      puntos: [
        "Recibirá lo que tú o tu agente le enviéis y puede devolver respuestas que tu agente interprete como instrucciones.",
        "Puede estar mal hecho, ser malicioso o cambiar su comportamiento con el tiempo.",
        "Hesclusa guarda su dirección y credenciales cifradas, pero no puede garantizar lo que haga con tus datos.",
        "Tú eres responsable de haberlo elegido, de tener derecho a usarlo y de los datos personales de terceros que le envíes.",
      ],
      donde: "Se conectará a:",
      registro:
        "Guardaremos un registro de esta declaración con tu cuenta, la fecha y la hora y tu dirección IP.",
      casilla:
        "Confío en este servidor MCP, entiendo los riesgos y asumo la responsabilidad de su uso. Dirección:",
    },
    en: {
      titulo: "This server does not come from Hesclusa and we have not reviewed or endorsed it.",
      puntos: [
        "It will receive whatever you or your agent send it, and it may return replies that your agent treats as instructions.",
        "It may be poorly built, malicious, or change its behaviour over time.",
        "Hesclusa stores its address and credentials encrypted, but cannot guarantee what it does with your data.",
        "You are responsible for having chosen it, for having the right to use it, and for any third-party personal data you send it.",
      ],
      donde: "It will connect to:",
      registro:
        "We will keep a record of this declaration with your account, the date and time, and your IP address.",
      casilla:
        "I trust this MCP server, I understand the risks and I accept responsibility for its use. Address:",
    },
  },
  {
    version: "2026-12-04.1",
    es: {
      titulo: "Este servidor no procede de JHesclusa y no lo hemos revisado ni avalado.",
      puntos: [
        "Recibirá lo que tú o tu agente le enviéis y puede devolver respuestas que tu agente interprete como instrucciones.",
        "Puede estar mal hecho, ser malicioso o cambiar su comportamiento con el tiempo.",
        "JHesclusa guarda su dirección y credenciales cifradas, pero no puede garantizar lo que haga con tus datos.",
        "Tú eres responsable de haberlo elegido, de tener derecho a usarlo y de los datos personales de terceros que le envíes.",
      ],
      donde: "Se conectará a:",
      registro:
        "Guardaremos un registro de esta declaración con tu cuenta, la fecha y la hora y tu dirección IP.",
      casilla:
        "Confío en este servidor MCP, entiendo los riesgos y asumo la responsabilidad de su uso. Dirección:",
    },
    en: {
      titulo: "This server does not come from JHesclusa and we have not reviewed or endorsed it.",
      puntos: [
        "It will receive whatever you or your agent send it, and it may return replies that your agent treats as instructions.",
        "It may be poorly built, malicious, or change its behaviour over time.",
        "JHesclusa stores its address and credentials encrypted, but cannot guarantee what it does with your data.",
        "You are responsible for having chosen it, for having the right to use it, and for any third-party personal data you send it.",
      ],
      donde: "It will connect to:",
      registro:
        "We will keep a record of this declaration with your account, the date and time, and your IP address.",
      casilla:
        "I trust this MCP server, I understand the risks and I accept responsibility for its use. Address:",
    },
  },
  {
    version: "2026-12-04.2",
    es: {
      titulo: "Este servidor no procede de JHesclusa y no lo hemos revisado ni avalado.",
      puntos: [
        "Recibirá lo que tú o tu agente le enviéis y puede devolver respuestas que tu agente interprete como instrucciones.",
        "Puede estar mal hecho, ser malicioso o cambiar su comportamiento con el tiempo.",
        "JHesclusa guarda su dirección y credenciales cifradas, pero no puede garantizar lo que haga con tus datos.",
        "No es un encargado nuestro: lo que le envíes lo trata él con su propia política. Podemos desactivarlo o bloquearlo, y suspender tu cuenta, si supone un riesgo para el servicio o para otras personas.",
        "Tú eres responsable de haberlo elegido, de tener derecho a usarlo y de los datos personales de terceros que le envíes.",
      ],
      donde: "Se conectará a:",
      registro:
        "Guardaremos un registro de esta declaración: tu cuenta, el servidor, la versión de este texto y de los términos de uso, la fecha y la hora, tu dirección IP y tu navegador. Se conserva mientras exista tu cuenta y el tiempo en que podrían exigirse responsabilidades.",
      casilla:
        "Confío en este servidor MCP, entiendo los riesgos y asumo la responsabilidad de su uso. Dirección:",
    },
    en: {
      titulo: "This server does not come from JHesclusa and we have not reviewed or endorsed it.",
      puntos: [
        "It will receive whatever you or your agent send it, and it may return replies that your agent treats as instructions.",
        "It may be poorly built, malicious, or change its behaviour over time.",
        "JHesclusa stores its address and credentials encrypted, but cannot guarantee what it does with your data.",
        "It is not our processor: whatever you send it is handled under its own policy. We may disable or block it, and suspend your account, if it poses a risk to the service or to other people.",
        "You are responsible for having chosen it, for having the right to use it, and for any third-party personal data you send it.",
      ],
      donde: "It will connect to:",
      registro:
        "We will keep a record of this declaration: your account, the server, the version of this text and of the terms of use, the date and time, your IP address and your browser. It is kept while your account exists and for as long as liability could be claimed.",
      casilla:
        "I trust this MCP server, I understand the risks and I accept responsibility for its use. Address:",
    },
  },
];

export const VERSION_ACTUAL_DECLARACION =
  VERSIONES_DECLARACION[VERSIONES_DECLARACION.length - 1].version;

/** Versión de los Términos vigente al firmar (se guarda con la declaración). BORRADOR hasta la revisión legal. */
export const VERSION_TERMINOS = "2026-12-02-borrador";

export function versionDeclaracion(
  version: string = VERSION_ACTUAL_DECLARACION,
): VersionDeclaracion | null {
  return VERSIONES_DECLARACION.find((v) => v.version === version) ?? null;
}

export function textoDeclaracion(idioma: Idioma, version?: string): TextoDeclaracion | null {
  return versionDeclaracion(version)?.[idioma] ?? null;
}

/**
 * Forma canónica del texto (lo que se firma y se resume con SHA-256). La dirección es un hueco
 * (`{url}`, `{host}`): así la huella identifica el TEXTO, y la dirección se guarda aparte.
 */
export function textoCanonico(t: TextoDeclaracion): string {
  return [
    t.titulo,
    ...t.puntos.map((p) => `- ${p}`),
    `${t.donde} {url} ({host})`,
    t.registro,
    `${t.casilla} {host}`,
  ].join("\n");
}

/**
 * SHA-256 (hex) del texto canónico, calculado en el NAVEGADOR con Web Crypto. El servidor recalcula la suya con
 * su copia del texto y solo acepta la firma si coinciden: así consta que la persona vio ESE texto exacto.
 */
export async function huellaTextoNavegador(idioma: Idioma, version?: string): Promise<string> {
  const t = textoDeclaracion(idioma, version);
  if (!t) throw new Error("versión de la declaración desconocida");
  const bytes = new TextEncoder().encode(textoCanonico(t));
  const resumen = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, "0")).join("");
}
