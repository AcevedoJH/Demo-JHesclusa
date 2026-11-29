/**
 * PREGUNTAS FRECUENTES (FAQ), públicas (se ven sin cuenta): pantalla `/faq` y columna izquierda de
 * la página de contacto, por si la respuesta ya está aquí y no hace falta escribir.
 *
 * Reglas:
 *  - Solo lo que cualquiera puede saber antes de tener cuenta (nada de administración).
 *  - Cada respuesta describe cómo está DISEÑADO el servicio (docs 06, 10, 12, 20, 23); si algo de
 *    lo prometido cambia, hay que actualizar esta lista (checklist del doc 25).
 *  - Lo detallado, paso a paso, va en la Ayuda (dentro de la aplicación); aquí, respuestas breves.
 */
export interface PreguntaFrecuente {
  id: string;
  pregunta: { es: string; en: string };
  respuesta: { es: string; en: string };
  /** Enlace opcional a más información. */
  enlace?: { ruta: string; texto: { es: string; en: string } };
}

export const PREGUNTAS_FRECUENTES: readonly PreguntaFrecuente[] = [
  {
    id: "que-es",
    pregunta: { es: "¿Qué es JAHesclusa?", en: "What is JAHesclusa?" },
    respuesta: {
      es: "Un panel para conectar y supervisar tus servidores MCP y para revisar, editar y aprobar lo que tu agente de IA propone publicar en Instagram, antes de que se publique.",
      en: "A panel to connect and supervise your MCP servers and to review, edit and approve what your AI agent proposes to publish on Instagram, before it is published.",
    },
  },
  {
    id: "que-es-mcp",
    pregunta: { es: "¿Qué es un servidor MCP?", en: "What is an MCP server?" },
    respuesta: {
      es: "Un programa que ofrece herramientas a un agente de IA (por ejemplo, Claude Code). JAHesclusa te ayuda a conectarlos y a controlar lo que hacen.",
      en: "A program that offers tools to an AI agent (for example, Claude Code). JAHesclusa helps you connect them and keep control of what they do.",
    },
  },
  {
    id: "registro",
    pregunta: { es: "¿Cómo me registro?", en: "How do I sign up?" },
    respuesta: {
      es: "Por ahora el registro es solo por invitación (beta cerrada): recibes un enlace por correo y un código que te entregan por otro canal. No hay registro abierto.",
      en: "For now registration is by invitation only (closed beta): you receive a link by email and a code handed to you through another channel. There is no open registration.",
    },
  },
  {
    id: "aprobacion",
    pregunta: {
      es: "¿Se publica algo sin que yo lo apruebe?",
      en: "Is anything published without my approval?",
    },
    respuesta: {
      es: "No. Todo lo que propone tu agente queda pendiente de tu aprobación: puedes corregirlo, aprobarlo o rechazarlo. Si te equivocas al aprobar, puedes devolverlo a pendiente mientras siga en cola.",
      en: "No. Everything your agent proposes waits for your approval: you can fix it, approve it or reject it. If you make a mistake approving, you can move it back to pending while it is still queued.",
    },
  },
  {
    id: "claves",
    pregunta: { es: "¿Guardáis mis claves?", en: "Do you store my keys?" },
    respuesta: {
      es: "JAHesclusa nunca pide ni guarda claves de Anthropic: Claude Code usa su propia cuenta. Los tokens y secretos de tus servidores se guardan cifrados y no vuelven a mostrarse; los tokens de gateway se ven una sola vez y solo guardamos una huella.",
      en: "JAHesclusa never asks for or stores Anthropic keys: Claude Code uses its own account. The tokens and secrets of your servers are stored encrypted and are never shown again; gateway tokens are shown only once and we only keep a fingerprint.",
    },
  },
  {
    id: "externos",
    pregunta: {
      es: "¿Puedo conectar servidores de otras personas?",
      en: "Can I connect other people’s servers?",
    },
    respuesta: {
      es: "Sí, como servidores externos. No los hemos revisado ni los avalamos, por eso antes de añadirlos te mostramos un aviso y firmas una declaración de confianza. Solo se admiten direcciones públicas con HTTPS.",
      en: "Yes, as external servers. We have not reviewed them and do not endorse them, so before adding one we show you a notice and you sign a trust declaration. Only public HTTPS addresses are accepted.",
    },
  },
  {
    id: "afiliacion",
    pregunta: {
      es: "¿Está afiliado a Instagram, Meta o Anthropic?",
      en: "Is it affiliated with Instagram, Meta or Anthropic?",
    },
    respuesta: {
      es: "No. JAHesclusa es un proyecto independiente y no está afiliado, patrocinado ni respaldado por ellas.",
      en: "No. JAHesclusa is an independent project and is not affiliated with, sponsored by or endorsed by them.",
    },
  },
  {
    id: "datos",
    pregunta: {
      es: "¿Cómo borro mi cuenta o descargo mis datos?",
      en: "How do I delete my account or download my data?",
    },
    respuesta: {
      es: "Desde «Ajustes → Privacidad y datos», dentro de la aplicación: puedes descargar tus datos en un archivo y darte de baja con 14 días de gracia para arrepentirte.",
      en: "From “Settings → Privacy & data”, inside the application: you can download your data as a file and delete your account with a 14-day grace period in case you change your mind.",
    },
    enlace: {
      ruta: "/legal/privacidad",
      texto: { es: "Política de privacidad", en: "Privacy policy" },
    },
  },
  {
    id: "ilicito",
    pregunta: {
      es: "He visto contenido ilícito, ¿cómo aviso?",
      en: "I saw illegal content, how do I report it?",
    },
    respuesta: {
      es: "Con el formulario de denuncias, que no necesita cuenta. Indica qué contenido es, dónde está y por qué es ilícito; una persona lo revisará sin demora indebida.",
      en: "With the reporting form, which needs no account. Say what the content is, where it is and why it is illegal; a person will review it without undue delay.",
    },
    enlace: {
      ruta: "/legal/denuncias",
      texto: { es: "Ir al formulario de denuncias", en: "Go to the reporting form" },
    },
  },
];
