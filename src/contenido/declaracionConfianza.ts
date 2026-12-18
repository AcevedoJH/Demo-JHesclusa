/**
 * Text of the TRUST DECLARATION for adding an external MCP server.
 *
 * RULES (it is an APPEND-ONLY repository of texts):
 *  - Each version is a FROZEN literal: an already published version is never edited. To change a
 *    word a new version is ADDED at the end of `VERSIONES_DECLARACION`. This way the exact text each
 *    person accepted can always be shown.
 *  - The interface and the server read from HERE (a single copy). The server stores the version and the SHA-256
 *    fingerprint (`src/servidor/confianza/texto.ts`); the `declaracionTexto.test.ts` test pins the fingerprints
 *    of the already published versions and fails if someone edits one instead of adding another.
 *  - DRAFT pending professional review: legal texts are reviewed by a lawyer before
 *    inviting anybody.
 */
import type { Idioma } from "@/lib/preferencias";

export interface TextoDeclaracion {
  titulo: string;
  /** What may happen and what the person assumes. */
  puntos: readonly string[];
  /** Introduces the address it will connect to. */
  donde: string;
  /** Record: what is stored. */
  registro: string;
  /** Text of the checkbox; it ends in ":" and is followed by the domain. */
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

/** Version of the Terms in force when signing (stored with the declaration). DRAFT until the legal review. */
export const VERSION_TERMINOS = "2026-12-16-borrador";

export function versionDeclaracion(
  version: string = VERSION_ACTUAL_DECLARACION,
): VersionDeclaracion | null {
  return VERSIONES_DECLARACION.find((v) => v.version === version) ?? null;
}

export function textoDeclaracion(idioma: Idioma, version?: string): TextoDeclaracion | null {
  return versionDeclaracion(version)?.[idioma] ?? null;
}

/**
 * Canonical form of the text (what is signed and summarised with SHA-256). The address is a placeholder
 * (`{url}`, `{host}`): so the fingerprint identifies the TEXT, and the address is stored separately.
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
 * SHA-256 (hex) of the canonical text, computed in the BROWSER with Web Crypto. The server recomputes its own with
 * its copy of the text and only accepts the signature if they match: so it is on record that the person saw THAT exact text.
 */
export async function huellaTextoNavegador(idioma: Idioma, version?: string): Promise<string> {
  const t = textoDeclaracion(idioma, version);
  if (!t) throw new Error("versión de la declaración desconocida");
  const bytes = new TextEncoder().encode(textoCanonico(t));
  const resumen = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, "0")).join("");
}
