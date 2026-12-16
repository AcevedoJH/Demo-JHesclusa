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
    pregunta: { es: "¿Qué es JHesclusa?", en: "What is JHesclusa?" },
    respuesta: {
      es: "Un panel para conectar y supervisar tus servidores MCP y para revisar, editar y aprobar lo que tu agente de IA propone publicar en Instagram, antes de que se publique.",
      en: "A panel to connect and supervise your MCP servers and to review, edit and approve what your AI agent proposes to publish on Instagram, before it is published.",
    },
  },
  {
    id: "que-es-mcp",
    pregunta: { es: "¿Qué es un servidor MCP?", en: "What is an MCP server?" },
    respuesta: {
      es: "Un programa que ofrece herramientas a un agente de IA (por ejemplo, Claude Code). JHesclusa te ayuda a conectarlos y a controlar lo que hacen.",
      en: "A program that offers tools to an AI agent (for example, Claude Code). JHesclusa helps you connect them and keep control of what they do.",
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
    id: "servidor-caido",
    pregunta: {
      es: "Mi servidor aparece sin respuesta o una publicación no ha salido, ¿qué hago?",
      en: "My server shows as not responding or a post did not go out, what do I do?",
    },
    respuesta: {
      es: "Si lleva menos de 1 hora sin responder, no hay de qué preocuparse: suele ser un reinicio o un corte pasajero y, cuando vuelve, el panel retoma lo que estaba pendiente, así que no hace falta que nos escribas. Si pasa de 1 hora, te enviamos un correo con las acciones que conviene revisar (si tienes activado ese aviso en Preferencias → Avisos). Las publicaciones cuya hora pasó hace más de 60 minutos antes de que vuelva no salen y tendrás que proponerlas de nuevo. Lo primero: comprueba que el servidor está encendido y con conexión.",
      en: "If it has not responded for less than 1 hour, there is nothing to worry about: it is usually a restart or a brief outage and, when it comes back, the panel picks up whatever was pending, so there is no need to write to us. If it goes past 1 hour, we email you the actions worth checking (if you have that notice turned on in Preferences → Notices). Posts whose time passed more than 60 minutes before it comes back do not go out and you will have to propose them again. First thing: check that the server is switched on and online.",
    },
    enlace: {
      ruta: "/docs/servidor-caido",
      texto: {
        es: "Qué pasa si un servidor deja de responder",
        en: "What happens if a server stops responding",
      },
    },
  },
  {
    id: "claves",
    pregunta: { es: "¿Guarda JHesclusa mis claves?", en: "Do you store my keys?" },
    respuesta: {
      es: "JHesclusa nunca pide ni guarda claves de Anthropic: Claude Code usa su propia cuenta. Los tokens y secretos de tus servidores se guardan cifrados y no vuelven a mostrarse; los tokens de gateway se ven una sola vez y solo guardamos una huella.",
      en: "JHesclusa never asks for or stores Anthropic keys: Claude Code uses its own account. The tokens and secrets of your servers are stored encrypted and are never shown again; gateway tokens are shown only once and we only keep a fingerprint.",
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
      es: "No. JHesclusa es un proyecto independiente y no está afiliado, patrocinado ni respaldado por ellas.",
      en: "No. JHesclusa is an independent project and is not affiliated with, sponsored by or endorsed by them.",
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
  {
    id: "gratis",
    pregunta: {
      es: "¿Cuesta algo? ¿Quién está detrás?",
      en: "Does it cost anything? Who is behind it?",
    },
    respuesta: {
      es: "No cuesta nada ni hay planes de pago. Es un proyecto personal, sin ánimo de lucro, de una persona física (sus datos están en el aviso legal) y se sigue desarrollando.",
      en: "It costs nothing and there are no paid plans. It is a personal, non-profit project run by an individual (their details are in the legal notice) and it continues to be developed.",
    },
    enlace: {
      ruta: "/about",
      texto: { es: "Sobre nosotros", en: "About" },
    },
  },
  {
    id: "edad",
    pregunta: {
      es: "¿Puedo usarlo si soy menor de 18 años?",
      en: "Can I use it if I am under 18?",
    },
    respuesta: {
      es: "No. JHesclusa es solo para mayores de 18 años: al registrarte declaras tu fecha de nacimiento. Si descubrimos que una cuenta es de una persona menor, se da de baja y se borran sus datos.",
      en: "No. JHesclusa is only for people aged 18 or over: when you register you state your date of birth. If we find that an account belongs to a minor, it is closed and its data is deleted.",
    },
    enlace: {
      ruta: "/legal/terminos",
      texto: { es: "Términos de uso", en: "Terms of use" },
    },
  },
  {
    id: "aprobar-instagram",
    pregunta: {
      es: "¿Por qué el panel no me deja aprobar una publicación?",
      en: "Why won’t the panel let me approve a post?",
    },
    respuesta: {
      es: "Porque Instagram solo publica lo que cumple sus requisitos técnicos (formato, tamaño, duración, dirección de los archivos, límites de texto). El panel te dice qué falta para no enviar algo que Instagram rechazaría. El detalle está en los términos de uso.",
      en: "Because Instagram only publishes what meets its technical requirements (format, size, length, file address, text limits). The panel tells you what is missing so as not to send something Instagram would reject. The detail is in the terms of use.",
    },
    enlace: {
      ruta: "/legal/terminos",
      texto: { es: "Términos de uso", en: "Terms of use" },
    },
  },
  {
    id: "suspension",
    pregunta: {
      es: "¿Por qué pueden suspender mi cuenta y cómo reclamo?",
      en: "Why could my account be suspended and how do I complain?",
    },
    respuesta: {
      es: "Si el sistema detecta contenido que no está permitido, bloquea ese contenido y suspende la cuenta de forma temporal hasta que una persona revise el caso. Siempre te decimos qué ha pasado y puedes dar tu versión y reclamar, incluso con la cuenta suspendida: la pantalla de suspensión tiene un cuadro de texto que revisa una persona, y también puedes escribir al correo de contacto. Nada se bloquea de forma definitiva sin revisión humana.",
      en: "If the system detects content that is not allowed, it blocks that content and temporarily suspends the account until a person reviews the case. We always tell you what happened and you can give your side and complain, even with the account suspended: the suspension screen has a text box that a person reviews, and you can also write to the contact email. Nothing is permanently blocked without a human review.",
    },
    enlace: {
      ruta: "/legal/terminos",
      texto: { es: "Términos de uso", en: "Terms of use" },
    },
  },
  {
    id: "cookies",
    pregunta: {
      es: "¿Usa JHesclusa cookies de seguimiento o publicidad?",
      en: "Do you use tracking or advertising cookies?",
    },
    respuesta: {
      es: "No. Solo usamos cookies y almacenamiento técnicos (sesión, seguridad y tus preferencias), por eso no hay un banner de aceptación. En los formularios de contacto y de denuncias se usa reCAPTCHA para evitar el spam.",
      en: "No. We only use technical cookies and storage (session, security and your preferences), which is why there is no acceptance banner. The contact and reporting forms use reCAPTCHA to prevent spam.",
    },
    enlace: {
      ruta: "/legal/cookies",
      texto: { es: "Política de cookies", en: "Cookie policy" },
    },
  },
  {
    id: "accesibilidad",
    pregunta: {
      es: "¿Es accesible?",
      en: "Is it accessible?",
    },
    respuesta: {
      es: "Nuestro objetivo es cumplir WCAG 2.2 nivel AA: se usa con teclado, respeta el contraste y la preferencia de reducir movimiento, y tiene tema claro y oscuro. Si encuentras una barrera, cuéntanoslo.",
      en: "Our goal is to meet WCAG 2.2 level AA: it works with the keyboard, respects contrast and the reduced-motion preference, and has light and dark themes. If you find a barrier, tell us.",
    },
    enlace: {
      ruta: "/legal/accesibilidad",
      texto: { es: "Declaración de accesibilidad", en: "Accessibility statement" },
    },
  },
];
