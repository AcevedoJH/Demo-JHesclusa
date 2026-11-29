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
        titulo: "Entrar con Google, Microsoft o GitHub",
        texto:
          "Puedes iniciar sesión con tu cuenta de Google, Microsoft o GitHub, siempre que tengas una invitación (el registro sigue siendo solo por invitación y el correo de esa cuenta debe ser el de la invitación). Al elegir un proveedor, este te identifica y nos comunica únicamente tu identificador de usuario en ese proveedor, tu nombre y tu correo verificado: no recibimos tu contraseña, no accedemos a tus contactos, archivos ni repositorios y no conservamos los permisos que el proveedor nos entrega tras el acceso. Usamos esos datos solo para crear y gestionar tu cuenta y para la seguridad del servicio. Base jurídica: ejecución del servicio que solicitas (RGPD, art. 6.1.b) e interés legítimo en la seguridad (art. 6.1.f). El proveedor es un responsable independiente del tratamiento de tu cuenta con él y puede tratar datos fuera de la UE conforme a sus propias condiciones y política de privacidad, que no controlamos. Si prefieres no usar un proveedor, puedes entrar con correo, contraseña y verificación en dos pasos.",
        normas: ["rgpd"],
      },
      {
        titulo: "Formulario de contacto y protección frente al abuso (reCAPTCHA)",
        texto:
          "Si nos escribes, tratamos tu correo, el asunto y el mensaje solo para responderte. Para protegernos del spam y del abuso, el formulario usa reCAPTCHA, un servicio de Google que analiza señales del dispositivo y de la navegación para distinguir personas de robots. Nosotros somos los responsables de ese tratamiento y Google actúa como encargado, con la finalidad de seguridad y prevención del fraude y del abuso. Base: interés legítimo en la seguridad del servicio (RGPD, art. 6.1.f).",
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
          "Una cookie técnica de sesión y preferencias de interfaz (tema e idioma) guardadas en tu navegador. No hay analítica ni publicidad.",
        normas: ["lssi"],
      },
      {
        titulo: "reCAPTCHA (solo en el formulario de contacto)",
        texto:
          "Solo en la página de contacto se carga reCAPTCHA (Google), que establece la cookie técnica _GRECAPTCHA para su análisis de riesgo, con finalidad de seguridad y prevención del abuso; Google la describe como necesaria. Su carga puede usar el dominio www.google.com. Puedes borrarla desde tu navegador.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Entrar con un proveedor (Google, Microsoft o GitHub)",
        texto:
          "Al pulsar el botón de un proveedor sales un momento a su página para identificarte. Las cookies que use esa página las establece el proveedor, no nosotros, y se rigen por su política de cookies. En JAHesclusa solo guardamos nuestra cookie técnica de sesión.",
        normas: ["lssi", "eprivacy"],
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
        titulo: "Acceso con la cuenta de un proveedor",
        texto:
          "Si entras con Google, Microsoft o GitHub, sigues sujeto a estos términos y también a las condiciones de ese proveedor, de las que no somos responsables. Eres responsable de proteger tu cuenta del proveedor (por ejemplo, con su verificación en dos pasos): quien acceda a ella podría entrar en tu cuenta aquí. Con este método se siguen exigiendo la invitación y la edad mínima de 18 años.",
        normas: [],
      },
      {
        titulo: "Formularios públicos",
        texto:
          "El formulario de contacto y el de denuncias están protegidos contra el spam (incluido reCAPTCHA en el de contacto). Al usarlos aceptas el tratamiento descrito en la política de privacidad y te comprometes a no enviar contraseñas, tokens ni avisos de mala fe.",
        normas: [],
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
        titulo: "Signing in with Google, Microsoft or GitHub",
        texto:
          "You can sign in with your Google, Microsoft or GitHub account, as long as you have an invitation (registration is still by invitation only and the account’s email must be the one on the invitation). When you choose a provider, it identifies you and sends us only your user identifier at that provider, your name and your verified email: we do not receive your password, we do not access your contacts, files or repositories, and we do not keep the permissions the provider hands us after sign-in. We use that data only to create and manage your account and for the security of the service. Legal basis: performance of the service you request (GDPR, art. 6.1.b) and legitimate interest in security (art. 6.1.f). The provider is an independent controller of the processing of your account with it and may process data outside the EU under its own terms and privacy policy, which we do not control. If you prefer not to use a provider, you can sign in with email, password and two-step verification.",
        normas: ["rgpd"],
      },
      {
        titulo: "Contact form and abuse protection (reCAPTCHA)",
        texto:
          "If you write to us, we process your email, the subject and the message only to reply to you. To protect ourselves from spam and abuse, the form uses reCAPTCHA, a Google service that analyses device and browsing signals to tell people from bots. We are the controller of that processing and Google acts as processor, for the purpose of security and fraud and abuse prevention. Basis: legitimate interest in the security of the service (GDPR, art. 6(1)(f)).",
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
          "A technical session cookie and interface preferences (theme and language) stored in your browser. There is no analytics or advertising.",
        normas: ["lssi"],
      },
      {
        titulo: "reCAPTCHA (contact form only)",
        texto:
          "Only on the contact page, reCAPTCHA (Google) is loaded; it sets the technical cookie _GRECAPTCHA for its risk analysis, for security and abuse-prevention purposes; Google describes it as necessary. Loading it may use the www.google.com domain. You can delete it from your browser.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Signing in with a provider (Google, Microsoft or GitHub)",
        texto:
          "When you press a provider’s button you briefly leave for its page to identify yourself. Any cookies that page uses are set by the provider, not by us, and follow its cookie policy. On JAHesclusa we only keep our own technical session cookie.",
        normas: ["lssi", "eprivacy"],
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
        titulo: "Signing in with a provider’s account",
        texto:
          "If you sign in with Google, Microsoft or GitHub, you remain subject to these terms and also to that provider’s conditions, for which we are not responsible. You are responsible for protecting your provider account (for example, with its two-step verification): whoever gets into it could get into your account here. With this method the invitation and the minimum age of 18 are still required.",
        normas: [],
      },
      {
        titulo: "Public forms",
        texto:
          "The contact form and the reporting form are protected against spam (including reCAPTCHA on the contact form). By using them you accept the processing described in the privacy policy and agree not to send passwords, tokens or bad-faith reports.",
        normas: [],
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
