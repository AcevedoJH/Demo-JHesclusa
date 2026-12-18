/**
 * Content of the public "About us" (`/about`) and "Demo" (`/demo`) pages, in Spanish and English.
 *
 * RULES:
 *  - Nothing only the owner knows is invented here: the story, the goal, the collaborators and their names are
 *    supplied by them. Where missing, the text carries the visible "TODO-TITULAR" marker (seen on the page on purpose, so it
 *    is not published by oversight). When the owner supplies the text, the marker is replaced and removed from `PENDIENTES`.
 *  - "About us" does not repeat the legal notice's data (name, tax ID, address): it links to it. The notice identifies as
 *    owner A NATURAL PERSON; if a collaborator is named, it cannot contradict it nor shift the responsibility for
 *    the service onto them (LSSI-CE, art. 10), and only with their express permission.
 *  - "Demo" promises no dates or specific functions: the home page's roadmap already says they are intentions.
 */
export type TextoDoble = { es: string; en: string };

/** Visible marker for a datum only the owner knows. */
export const MARCADOR_TITULAR = "TODO-TITULAR";

export const SOBRE_NOSOTROS = {
  titulo: { es: "Sobre nosotros", en: "About" },
  intro: {
    es: "Quién hay detrás de JHesclusa, por qué existe y qué pretende (y qué no).",
    en: "Who is behind JHesclusa, why it exists and what it aims to be (and what it does not).",
  },
  /** Introduction card at the top: the SAME data as the legal notice (it comes from configuracion/titular.ts). */
  tarjeta: {
    titulo: { es: "Quién hay detrás", en: "Who is behind it" },
    rol: {
      es: "Titular y responsable del servicio (persona física)",
      en: "Owner of and person responsible for the service (individual)",
    },
    etiquetas: {
      nif: { es: "NIF", en: "Tax ID (NIF)" },
      domicilio: { es: "Domicilio", en: "Address" },
      correo: { es: "Correo de contacto", en: "Contact email" },
      portafolio: { es: "Portafolio web", en: "Personal portfolio" },
    },
    aviso: {
      es: "Estos son los mismos datos que figuran en el [aviso legal](/legal/aviso).",
      en: "These are the same details that appear in the [legal notice](/legal/aviso).",
    },
  },
  // Collaborators: there are none for now (owner's decision); if there were, only with their express permission.
  // The next three sections are written from the story the owner told: do not add
  // facts they have not stated.
  secciones: [
    {
      id: "por-que",
      titulo: { es: "Por qué existe", en: "Why it exists" },
      texto: {
        es: "Quería publicar en Instagram con ayuda de un agente de IA, pero sin perder el control de lo que sale con mi nombre. Un agente puede equivocarse o inventarse algo, y con permiso para publicar nada lo detiene: yo no quería enterarme después, con la publicación ya en la red y, quizá, una sanción encima.\n\nJHesclusa existe para eso: tu agente propone, tú lo ves, lo corriges si hace falta y solo se publica lo que apruebas. Nada sale sin que una persona lo haya revisado.",
        en: "I wanted to publish on Instagram with the help of an AI agent, without losing control over what goes out under my name. An agent can make a mistake or make something up, and if it has permission to publish nothing stops it: I did not want to find out afterwards, with the post already online and, perhaps, a penalty on top.\n\nThat is why JHesclusa exists: your agent proposes, you see it, you fix it if needed, and only what you approve gets published. Nothing goes out unless a person has reviewed it.",
      },
    },
    {
      id: "como-surgio",
      titulo: { es: "Cómo surgió", en: "How it started" },
      texto: {
        es: "Todo empezó con mi sitio de afiliados, [recuperafit.es](https://recuperafit.es), un tema que me apasiona y que me tomo en serio. Abrí una cuenta profesional de Instagram para darlo a conocer con pequeñas publicaciones, pero entre los estudios, el trabajo y otros proyectos no tenía tiempo de hacerlas a mano cada día que tocaba. Así que pensé en lo que hace mucha gente: publicar con IA. Tengo una suscripción de Claude Code y quise intentarlo de forma gratuita.\n\nMonté mi propio servidor MCP, dedicado solo a las publicaciones, y lo conecté con la API de Meta (la cuenta profesional de Instagram tiene que estar enlazada a una página de Facebook, porque Meta lo exige). Después conecté el agente a ese servidor. Funcionaba, pero había un problema. El agente me iba contando lo que preparaba, incluido el texto, y la imagen la aportaba yo desde una ubicación remota con una URL pública, como exige la API de Instagram (Meta). Lo que no veía era cómo iba a quedar de verdad la publicación final, tal como la vería la gente. Y, sobre todo, mi servidor tenía permiso para publicar: entre lo que el agente decidía y lo que salía en la red no había nada. Si un día se equivocaba, alucinaba o publicaba algo que no debía, ya estaría publicado, a mi nombre y con el riesgo de una sanción. Quería no perder el control.\n\nPor eso desarrollé una interfaz sencilla en Next.js: una bandeja de entrada donde el agente solo podía proponer, y donde yo veía la publicación con el aspecto que tendría en Instagram, la corregía si hacía falta y solo entonces la aprobaba. Al principio era solo para mí. Luego fui necesitando más cosas: una cola para programar las publicaciones de todo el mes, ajustes, una papelera cuando falló la primera, la lista de fallidas, un registro de lo ocurrido, un sistema de alertas por correo cuando fallara algo… Cada pieza apareció porque yo mismo la echaba en falta.\n\nLlegó un punto en que me resultó tan útil que quise compartirlo. Por eso creé la portada y los tutoriales: para que quien llegue no tenga que pasar por toda la investigación que yo pasé hasta conseguir que todo se conectara. Con mi experiencia en administración de sistemas, seguridad informática y desarrollo web, lo construí con la seguridad y las buenas prácticas por delante.",
        en: "It all started with my affiliate site, [recuperafit.es](https://recuperafit.es), a subject I am passionate about and take seriously. I opened a professional Instagram account to make it known through small posts, but between studying, work and other projects I did not have time to make them by hand every day they were due. So I thought of what many people do: publish with AI. I have a Claude Code subscription and wanted to try it for free.\n\nI built my own MCP server, dedicated only to publishing, and connected it to Meta’s API (the professional Instagram account has to be linked to a Facebook page, because Meta requires it). Then I connected the agent to that server. It worked, but there was a problem. The agent told me what it was preparing, including the text, and I supplied the image from a remote location with a public URL, as the Instagram (Meta) API requires. What I could not see was how the final post would actually look, as people would see it. And, above all, my server had permission to publish: between what the agent decided and what appeared online there was nothing. If one day it made a mistake, hallucinated or published something it should not, it would already be live, in my name and with the risk of a penalty. I did not want to lose control.\n\nSo I developed a simple interface in Next.js: an inbox where the agent could only propose, and where I saw the post looking the way it would on Instagram, fixed it if needed and only then approved it. At first it was just for me. Then I kept needing more: a queue to schedule the whole month’s posts, settings, a trash can when the first one failed, a list of failed posts, a log of what happened, an email alert system for when something failed… Each piece appeared because I missed it myself.\n\nAt some point it became so useful to me that I wanted to share it. That is why I created the home page and the tutorials: so that anyone arriving does not have to go through all the research I went through to get everything connected. With my experience in systems administration, IT security and web development, I built it with security and good practices first.",
      },
    },
    {
      id: "objetivo",
      titulo: {
        es: "Objetivo y lo que no pretende ser",
        en: "Goal, and what it does not aim to be",
      },
      texto: {
        es: "El objetivo es sencillo: que cualquiera pueda usar un agente de IA para preparar sus publicaciones sin renunciar a la última palabra, y que conectarlo todo no cueste el trabajo que me costó a mí.\n\nNo pretende ser un servicio comercial: es un proyecto personal, gratuito y sin ánimo de lucro. No sustituye tu criterio: no publica nada sin que lo apruebes. Y no está afiliado, patrocinado ni respaldado por Meta, Instagram, Anthropic ni Claude.",
        en: "The goal is simple: that anyone can use an AI agent to prepare their posts without giving up the final say, and that connecting everything does not take the effort it took me.\n\nIt does not aim to be a commercial service: it is a personal, free, non-profit project. It does not replace your judgement: it publishes nothing unless you approve it. And it is not affiliated with, sponsored by or endorsed by Meta, Instagram, Anthropic or Claude.",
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

/** What is still to be supplied or approved by the owner on these two pages (shown in the audit report). */
export const PENDIENTES = ["demo: texto final"] as const;
