/**
 * Contenido de las páginas públicas «Sobre nosotros» (`/about`) y «Demo» (`/demo`), en español e inglés.
 *
 * REGLAS (informe de auditoría, bloques A4 y B3):
 *  - Nada de lo que solo conoce el titular se inventa aquí: la historia, el objetivo, los colaboradores y sus nombres los
 *    aporta él. Donde falta, el texto lleva el marcador visible «TODO-TITULAR» (se ve en la página a propósito, para que
 *    no se publique por descuido). Cuando el titular aporte el texto, se sustituye el marcador y se borra de `PENDIENTES`.
 *  - «Sobre nosotros» no repite los datos del aviso legal (nombre, NIF, domicilio): enlaza a él. El aviso identifica como
 *    titular a UNA PERSONA FÍSICA; si se nombra a un colaborador, no puede contradecirlo ni trasladarle la responsabilidad
 *    del servicio (LSSI-CE, art. 10), y solo con su permiso expreso.
 *  - «Demo» no promete fechas ni funciones concretas: la hoja de ruta de la portada ya dice que son intenciones.
 */
export type TextoDoble = { es: string; en: string };

/** Marcador visible de un dato que solo conoce el titular. */
export const MARCADOR_TITULAR = "TODO-TITULAR";

export const SOBRE_NOSOTROS = {
  titulo: { es: "Sobre nosotros", en: "About" },
  intro: {
    es: "Quién hay detrás de JHesclusa, por qué existe y qué pretende (y qué no).",
    en: "Who is behind JHesclusa, why it exists and what it aims to be (and what it does not).",
  },
  secciones: [
    {
      id: "por-que",
      titulo: { es: "Por qué existe", en: "Why it exists" },
      texto: {
        es:
          "JHesclusa es un panel para conectar un agente de IA con tus herramientas mediante servidores MCP, con aprobación humana antes de que se publique o se envíe nada.\n\n" +
          MARCADOR_TITULAR +
          ": explica con tus palabras por qué existe.",
        en:
          "JHesclusa is a panel that connects an AI agent to your tools through MCP servers, with human approval before anything is published or sent.\n\n" +
          MARCADOR_TITULAR +
          ": explain in your own words why it exists.",
      },
    },
    {
      id: "como-surgio",
      titulo: { es: "Cómo surgió", en: "How it started" },
      texto: {
        es: MARCADOR_TITULAR + ": cuenta cómo surgió el proyecto.",
        en: MARCADOR_TITULAR + ": tell how the project started.",
      },
    },
    {
      id: "objetivo",
      titulo: {
        es: "Objetivo y lo que no pretende ser",
        en: "Goal, and what it does not aim to be",
      },
      texto: {
        es:
          "Es un proyecto personal, gratuito y sin ánimo de lucro. No está afiliado a Meta, Instagram, Anthropic ni Claude, y no publica nada sin que una persona lo apruebe.\n\n" +
          MARCADOR_TITULAR +
          ": confirma o ajusta el objetivo y lo que el proyecto no pretende ser.",
        en:
          "It is a personal, free, non-profit project. It is not affiliated with Meta, Instagram, Anthropic or Claude, and it publishes nothing unless a person approves it.\n\n" +
          MARCADOR_TITULAR +
          ": confirm or adjust the goal and what the project does not aim to be.",
      },
    },
    {
      id: "quien",
      titulo: { es: "Quién hay detrás", en: "Who is behind it" },
      texto: {
        es:
          "JHesclusa es obra de una persona física, que es la titular del servicio y responsable de él. Sus datos de identificación están en el [aviso legal](/legal/aviso).\n\n" +
          MARCADOR_TITULAR +
          ": una presentación breve, sin repetir los datos del aviso legal.",
        en:
          "JHesclusa is the work of an individual, who is the owner of the service and responsible for it. Their identification details are in the [legal notice](/legal/aviso).\n\n" +
          MARCADOR_TITULAR +
          ": a short introduction, without repeating the details in the legal notice.",
      },
    },
    {
      id: "colaboradores",
      titulo: { es: "Colaboradores", en: "Collaborators" },
      texto: {
        es:
          MARCADOR_TITULAR +
          ": solo se nombrará a quien haya dado su permiso. Un colaborador no cambia quién es el titular ni quién responde del servicio (ver el [aviso legal](/legal/aviso)).",
        en:
          MARCADOR_TITULAR +
          ": only people who have given their permission will be named. A collaborator does not change who owns the service or who is responsible for it (see the [legal notice](/legal/aviso)).",
      },
    },
    {
      id: "contacto",
      titulo: { es: "Contacto", en: "Contact" },
      texto: {
        es: "Para cualquier duda o sugerencia, usa el [formulario de contacto](/contact). Si tienes una pregunta rápida, mira antes las [preguntas frecuentes](/faq).",
        en: "For any question or suggestion, use the [contact form](/contact). For a quick question, check the [frequently asked questions](/faq) first.",
      },
    },
  ],
} as const;

export const DEMO = {
  titulo: { es: "Demo en desarrollo", en: "Demo in development" },
  intro: {
    es: "La demo está en desarrollo y estará disponible próximamente.",
    en: "The demo is in development and will be available soon.",
  },
  seccionTitulo: { es: "Qué encontrarás aquí", en: "What you will find here" },
  texto: {
    es: "Un espejo de la aplicación para que cualquiera pueda probar el panel y ver cómo es por dentro sin iniciar sesión. Al principio del lanzamiento será una demo; en el futuro, una cuenta limitada.\n\nNo hay fechas ni funciones comprometidas: como en la hoja de ruta de la portada, lo que aquí se cuenta son intenciones, no promesas.\n\nEsta página no te pide ningún dato.",
    en: "A mirror of the application so anyone can try the panel and see what it is like inside without signing in. At the start of the launch it will be a demo; in the future, a limited account.\n\nNo dates or features are committed: as in the roadmap on the home page, what is described here is an intention, not a promise.\n\nThis page does not ask you for any data.",
  },
  mientras: { es: "Mientras tanto", en: "Meanwhile" },
  enlaces: {
    como: { es: "Cómo funciona", en: "How it works" },
    docs: { es: "Documentación", en: "Documentation" },
    portada: { es: "Volver a la portada", en: "Back to the home page" },
    abrir: { es: "Abrir la demo", en: "Open the demo" },
  },
} as const;

/** Lo que falta por aportar o aprobar por el titular en estas dos páginas (se ve en el informe de auditoría). */
export const PENDIENTES = ["sobre-nosotros: texto completo", "demo: texto final"] as const;
