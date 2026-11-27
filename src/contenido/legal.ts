/**
 * Contenido de las páginas legales (borrador estructural; doc 10, sección 6).
 * Cada página se compone de secciones con un título, un texto y las normas que cita.
 * Las normas se indican por CLAVE del registro (normas.ts): la pantalla las convierte
 * en enlaces directos al texto oficial.
 * Los datos del titular salen de configuracion/titular.ts, nunca se escriben aquí.
 * Estos textos son un borrador de ejemplo: los redactará y revisará un profesional antes de publicar.
 */
import { TITULAR } from "@/configuracion/titular";
import type { Idioma } from "@/lib/preferencias";
import type { ClaveNorma } from "./normas";

/** Las cuatro páginas legales, con el nombre de su ruta (/legal/<clave>). */
export type ClaveLegal = "aviso" | "privacidad" | "cookies" | "terminos";
export const CLAVES_LEGALES: readonly ClaveLegal[] = ["aviso", "privacidad", "cookies", "terminos"];

export interface SeccionLegal {
  titulo: string;
  texto: string;
  /** Normas citadas en esta sección (se muestran como enlaces). */
  normas: readonly ClaveNorma[];
}

export interface ContenidoLegal {
  titulo: string;
  secciones: readonly SeccionLegal[];
}

/** Devuelve todas las páginas legales en el idioma pedido. */
export function contenidoLegal(idioma: Idioma): Record<ClaveLegal, ContenidoLegal> {
  return idioma === "en" ? EN : ES;
}

const { nombre, municipio, correoContacto } = TITULAR;

const ES: Record<ClaveLegal, ContenidoLegal> = {
  aviso: {
    titulo: "Aviso legal",
    secciones: [
      {
        titulo: "Titular del servicio",
        texto: `${nombre}, persona física. Municipio: ${municipio}. Contacto: ${correoContacto}.`,
        normas: ["lssi"],
      },
      {
        titulo: "Objeto y condiciones de acceso",
        texto:
          "Panel para conectar servidores MCP y revisar, antes de publicar, el contenido que propone un agente de IA. El acceso es solo por invitación.",
        normas: [],
      },
      {
        titulo: "Propiedad intelectual",
        texto:
          "El código y el diseño pertenecen al titular. Las marcas de terceros se usan solo de forma descriptiva y no implican afiliación.",
        normas: ["trlpi"],
      },
    ],
  },
  privacidad: {
    titulo: "Política de privacidad",
    secciones: [
      {
        titulo: "Responsable y contacto",
        texto: `El titular indicado en el aviso legal. Puedes ejercer tus derechos escribiendo a ${correoContacto}.`,
        normas: ["rgpd", "lopdgdd"],
      },
      {
        titulo: "Qué datos tratamos y para qué",
        texto:
          "Cuenta y acceso, seguridad, verificación de edad (fecha de nacimiento declarada), moderación de contenido y declaraciones de confianza. No se guarda el contenido de las publicaciones.",
        normas: ["rgpd"],
      },
      {
        titulo: "Decisiones automatizadas",
        texto:
          "El sistema puede suspender temporalmente una cuenta al detectar contenido no permitido; siempre revisa el caso una persona antes de cualquier bloqueo.",
        normas: ["rgpd"],
      },
      {
        titulo: "Tus derechos y reclamaciones",
        texto:
          "Acceso, rectificación, supresión, limitación, portabilidad y oposición; y derecho a reclamar ante la Agencia Española de Protección de Datos.",
        normas: ["rgpd", "lopdgdd"],
      },
    ],
  },
  cookies: {
    titulo: "Política de cookies",
    secciones: [
      {
        titulo: "Qué usamos",
        texto:
          "Solo una cookie técnica de sesión y preferencias de interfaz (tema e idioma) guardadas en tu navegador. No hay analítica ni publicidad.",
        normas: ["lssi"],
      },
      {
        titulo: "Cómo gestionarlas",
        texto:
          "Desde la configuración de tu navegador. Al ser técnicas, no requieren consentimiento, pero te informamos de ellas.",
        normas: ["lssi", "eprivacy"],
      },
    ],
  },
  terminos: {
    titulo: "Términos de uso",
    secciones: [
      {
        titulo: "Edad mínima y cuenta",
        texto:
          "Solo mayores de 18 años. Declaras tu fecha de nacimiento y que es verdadera; se conserva como constancia de tu declaración.",
        normas: [],
      },
      {
        titulo: "Contenido prohibido y consecuencias",
        texto:
          "Se analiza automáticamente el contenido en tránsito. Si se detecta contenido no permitido, la cuenta se suspende temporalmente hasta una revisión humana; tras el tercer aviso se bloquea.",
        normas: ["lssi", "dsa"],
      },
      {
        titulo: "Servidores MCP externos",
        texto:
          "No los controlamos ni los avalamos. Los añades bajo tu responsabilidad y tras firmar una declaración de confianza.",
        normas: [],
      },
      {
        titulo: "Denuncias y reclamaciones",
        texto:
          "Puedes notificar contenido ilícito y reclamar contra una suspensión por los canales indicados.",
        normas: ["dsa"],
      },
    ],
  },
};

const EN: Record<ClaveLegal, ContenidoLegal> = {
  aviso: {
    titulo: "Legal notice",
    secciones: [
      {
        titulo: "Service owner",
        texto: `${nombre}, natural person. Municipality: ${municipio}. Contact: ${correoContacto}.`,
        normas: ["lssi"],
      },
      {
        titulo: "Purpose and access",
        texto:
          "Panel to connect MCP servers and review, before publishing, content proposed by an AI agent. Access is by invitation only.",
        normas: [],
      },
      {
        titulo: "Intellectual property",
        texto:
          "The code and design belong to the owner. Third-party trademarks are used descriptively only and imply no affiliation.",
        normas: ["trlpi"],
      },
    ],
  },
  privacidad: {
    titulo: "Privacy policy",
    secciones: [
      {
        titulo: "Controller and contact",
        texto: `The owner named in the legal notice. You can exercise your rights by writing to ${correoContacto}.`,
        normas: ["rgpd", "lopdgdd"],
      },
      {
        titulo: "What data we process and why",
        texto:
          "Account and access, security, age verification (declared date of birth), content moderation and trust declarations. The content of posts is not stored.",
        normas: ["rgpd"],
      },
      {
        titulo: "Automated decisions",
        texto:
          "The system may temporarily suspend an account when it detects prohibited content; a person always reviews the case before any block.",
        normas: ["rgpd"],
      },
      {
        titulo: "Your rights and complaints",
        texto:
          "Access, rectification, erasure, restriction, portability and objection; and the right to complain to the Spanish Data Protection Agency.",
        normas: ["rgpd", "lopdgdd"],
      },
    ],
  },
  cookies: {
    titulo: "Cookie policy",
    secciones: [
      {
        titulo: "What we use",
        texto:
          "Only a technical session cookie and interface preferences (theme and language) stored in your browser. There is no analytics or advertising.",
        normas: ["lssi"],
      },
      {
        titulo: "How to manage them",
        texto:
          "From your browser settings. Being technical, they need no consent, but we inform you about them.",
        normas: ["lssi", "eprivacy"],
      },
    ],
  },
  terminos: {
    titulo: "Terms of use",
    secciones: [
      {
        titulo: "Minimum age and account",
        texto:
          "Only people aged 18 or over. You declare your date of birth and that it is true; it is kept as evidence of your declaration.",
        normas: [],
      },
      {
        titulo: "Prohibited content and consequences",
        texto:
          "Content in transit is analysed automatically. If prohibited content is detected, the account is temporarily suspended pending human review; after the third notice it is blocked.",
        normas: ["lssi", "dsa"],
      },
      {
        titulo: "External MCP servers",
        texto:
          "We neither control nor endorse them. You add them at your own responsibility and after signing a trust declaration.",
        normas: [],
      },
      {
        titulo: "Reports and complaints",
        texto:
          "You can report illegal content and complain against a suspension through the channels indicated.",
        normas: ["dsa"],
      },
    ],
  },
};
