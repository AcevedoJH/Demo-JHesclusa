/**
 * Contenido del SITIO PÚBLICO (doc 35): portada, documentación y tutoriales. Una sola fuente, en español
 * e inglés. Reglas (doc 35 §5 y §8): solo lo que es cierto HOY; nada operativo (puertos, redes, claves,
 * reglas internas de moderación); sin fechas ni metas; ni «open source» ni cifras de uso.
 * Formato de los textos: ver `TextoRico` (párrafos con línea en blanco, «• » listas, `[texto](/ruta)`).
 */
import type { Idioma } from "@/lib/preferencias";

export interface TextoDoble {
  es: string;
  en: string;
}

export const ETIQUETAS_PORTADA = {
  titulo: { es: "Tu agente propone. Tú decides.", en: "Your agent proposes. You decide." },
  subtitulo: {
    es: "JHesclusa es un panel para conectar a tu agente de inteligencia artificial con tus herramientas mediante servidores MCP, con aprobación humana antes de que se publique o se envíe nada.",
    en: "JHesclusa is a panel that connects your AI agent to your tools through MCP servers, with human approval before anything is published or sent.",
  },
  estado: {
    es: "Beta cerrada, por invitación · Gratis · Solo mayores de 18 años",
    en: "Closed beta, by invitation · Free · Adults (18+) only",
  },
  pasosTitulo: { es: "Cómo funciona", en: "How it works" },
  pasos: [
    {
      titulo: { es: "Conecta a tu agente", en: "Connect your agent" },
      texto: {
        es: "Creas un token de acceso y tu agente (por ejemplo, Claude Code) usa tus servidores a través de JHesclusa. Tus claves de Anthropic nunca pasan por aquí.",
        en: "You create an access token and your agent (for example, Claude Code) uses your servers through JHesclusa. Your Anthropic keys never go through it.",
      },
    },
    {
      titulo: { es: "Revisa lo que propone", en: "Review what it proposes" },
      texto: {
        es: "Cada publicación llega a tu bandeja. Puedes corregirla, aprobarla, rechazarla o devolverla a pendiente.",
        en: "Every post arrives in your inbox. You can edit it, approve it, reject it or send it back to pending.",
      },
    },
    {
      titulo: { es: "Sale cuando tú lo apruebas", en: "It goes out when you approve it" },
      texto: {
        es: "Solo lo que apruebas se programa y se envía: hoy, a Instagram; después, a más servicios. Sin tu aprobación, no sale nada.",
        en: "Only what you approve is scheduled and sent: today, to Instagram; later, to more services. Without your approval, nothing goes out.",
      },
    },
  ],
  funcionesTitulo: { es: "Qué incluye", en: "What it includes" },
  funciones: [
    {
      titulo: { es: "Aprobación humana", en: "Human approval" },
      texto: {
        es: "Una bandeja para revisar, editar y aprobar cada publicación antes de que salga.",
        en: "An inbox to review, edit and approve each post before it goes out.",
      },
    },
    {
      titulo: { es: "Servidores MCP propios y externos", en: "Own and external MCP servers" },
      texto: {
        es: "Conecta los de la plataforma o los tuyos. Los externos se añaden con una declaración de confianza.",
        en: "Connect the platform’s servers or your own. External ones are added with a trust declaration.",
      },
    },
    {
      titulo: { es: "Tokens que controlas", en: "Tokens you control" },
      texto: {
        es: "Un token por agente u ordenador, que se muestra una sola vez y se revoca al instante.",
        en: "One token per agent or computer, shown only once and revoked instantly.",
      },
    },
    {
      titulo: { es: "Historial y papelera", en: "History and trash" },
      texto: {
        es: "Consulta lo publicado y recupera lo que enviaste a la papelera por error.",
        en: "See what has been published and recover what you sent to the trash by mistake.",
      },
    },
    {
      titulo: { es: "Seguridad de cuenta", en: "Account security" },
      texto: {
        es: "Contraseña, verificación en dos pasos y sesiones que puedes cerrar desde tu cuenta.",
        en: "Password, two-step verification and sessions you can close from your account.",
      },
    },
    {
      titulo: { es: "Español e inglés, claro y oscuro", en: "Spanish and English, light and dark" },
      texto: {
        es: "Pensado para usarse con teclado y lector de pantalla (WCAG 2.2 AA).",
        en: "Designed to work with a keyboard and a screen reader (WCAG 2.2 AA).",
      },
    },
  ],
  confianzaTitulo: { es: "Principios", en: "Principles" },
  confianza: [
    {
      es: "Nada se publica sin que lo apruebes.",
      en: "Nothing is published unless you approve it.",
    },
    {
      es: "No guardamos el contenido de tus publicaciones: vive en tu servidor MCP.",
      en: "We do not store the content of your posts: it lives on your MCP server.",
    },
    {
      es: "No pedimos tus credenciales de Instagram ni de Anthropic. De los tokens solo guardamos una huella.",
      en: "We do not ask for your Instagram or Anthropic credentials. Of tokens we keep only a fingerprint.",
    },
    {
      es: "Sin analítica ni publicidad, y lo que guardamos está explicado, dato por dato, en la política de privacidad.",
      en: "No analytics or advertising, and what we store is explained, item by item, in the privacy policy.",
    },
  ],
  serviciosTitulo: { es: "Un panel, muchos servicios", en: "One panel, many services" },
  serviciosTexto: {
    es: "Hoy el servicio disponible es Instagram, y puedes conectar tus propios servidores MCP. El correo electrónico y otros servicios están previstos y se irán sumando; hasta entonces aparecen como «Próximamente».",
    en: "Today the available service is Instagram, and you can connect your own MCP servers. Email and other services are planned and will be added over time; until then they appear as “Coming soon”.",
  },
  servicios: [
    { nombre: { es: "Instagram", en: "Instagram" }, pronto: false },
    { nombre: { es: "Correo electrónico", en: "Email" }, pronto: true },
    { nombre: { es: "Más servicios", en: "More services" }, pronto: true },
  ],
  hojaTitulo: { es: "Hoja de ruta", en: "Roadmap" },
  hojaIntro: {
    es: "Lo que ya funciona, lo que se está preparando y lo que viene después. Sin fechas: se avanza con calma y bien hecho.",
    en: "What already works, what is being prepared and what comes next. No dates: we move calmly and do it properly.",
  },
  hojaNota: {
    es: "Es una guía de intenciones, no una promesa de funciones ni de plazos.",
    en: "It is a statement of intent, not a promise of features or deadlines.",
  },
  hoja: [
    {
      id: "hoy",
      titulo: { es: "Disponible hoy", en: "Available today" },
      items: [
        { es: "Bandeja con aprobación humana", en: "Inbox with human approval" },
        { es: "Publicación programada en Instagram", en: "Scheduled publishing to Instagram" },
        { es: "Servidores MCP propios y externos", en: "Own and external MCP servers" },
        { es: "Tokens de acceso revocables", en: "Revocable access tokens" },
        { es: "Cuenta con verificación en dos pasos", en: "Account with two-step verification" },
        { es: "Historial y papelera", en: "History and trash" },
      ],
    },
    {
      id: "preparacion",
      titulo: { es: "En preparación", en: "In preparation" },
      items: [
        { es: "Acceso por invitación (beta cerrada)", en: "Invitation-only access (closed beta)" },
        { es: "Avisos e invitaciones por correo", en: "Notices and invitations by email" },
        { es: "Moderación con revisión humana", en: "Moderation with human review" },
        {
          es: "Inicio de sesión con Google, Microsoft o GitHub",
          en: "Sign-in with Google, Microsoft or GitHub",
        },
        {
          es: "Gestión completa de tu cuenta y tus datos",
          en: "Full management of your account and data",
        },
        {
          es: "Correo de recuperación y avisos de seguridad (navegador nuevo, intentos fallidos)",
          en: "Recovery email and security notices (new browser, failed attempts)",
        },
        {
          es: "Copias de seguridad cifradas, vigiladas desde fuera",
          en: "Encrypted backups, monitored from outside",
        },
        {
          es: "Idioma de las notificaciones a tu elección",
          en: "Notification language of your choice",
        },
      ],
    },
    {
      id: "despues",
      titulo: { es: "Después (ideas)", en: "Later (ideas)" },
      items: [
        {
          es: "Correo electrónico: leer y reenviar con tu aprobación",
          en: "Email: read and forward with your approval",
        },
        {
          es: "Más servicios MCP organizados por tareas",
          en: "More MCP services organised by task",
        },
        { es: "Demo pública con datos de ejemplo", en: "Public demo with sample data" },
        { es: "Más tutoriales y documentación", en: "More tutorials and documentation" },
        { es: "Llaves de acceso (passkeys)", en: "Passkeys" },
      ],
    },
  ],
  finTitulo: { es: "¿Listo para probarlo?", en: "Ready to try it?" },
  finTexto: {
    es: "El registro es por invitación. Si ya tienes cuenta, entra; si no, mira primero la documentación.",
    en: "Registration is by invitation. If you already have an account, sign in; if not, read the documentation first.",
  },
} as const;

export const ETIQUETAS_CABECERA = {
  navegacion: { es: "Navegación principal", en: "Main navigation" },
  producto: { es: "Cómo funciona", en: "How it works" },
  hoja: { es: "Hoja de ruta", en: "Roadmap" },
  documentacion: { es: "Documentación", en: "Documentation" },
  aprender: { es: "Aprender", en: "Learn" },
  demo: { es: "Demo", en: "Demo" },
  demoPronto: { es: "Próximamente", en: "Coming soon" },
  entrar: { es: "Iniciar sesión", en: "Sign in" },
  irAlPanel: { es: "Ir al panel", en: "Go to the panel" },
  abrirMenu: { es: "Menú", en: "Menu" },
  cerrarMenu: { es: "Cerrar", en: "Close" },
  irAContenido: { es: "Saltar al contenido", en: "Skip to content" },
  volverInicio: { es: "Ir a la portada", en: "Go to the home page" },
} as const;

export const ETIQUETAS_SECCIONES = {
  docsTitulo: { es: "Documentación", en: "Documentation" },
  docsIntro: {
    es: "Cómo funciona JHesclusa, qué guarda y qué no, y cómo se usa. Escrita para personas, sin jerga innecesaria.",
    en: "How JHesclusa works, what it stores and what it doesn’t, and how it is used. Written for people, without unnecessary jargon.",
  },
  aprenderTitulo: { es: "Aprender", en: "Learn" },
  aprenderIntro: {
    es: "Tutoriales paso a paso. Empiezan por lo que existe hoy y crecerán con el proyecto.",
    en: "Step-by-step tutorials. They start with what exists today and will grow with the project.",
  },
  requiereCuenta: {
    es: "Algunos pasos se hacen dentro de la aplicación y requieren una cuenta.",
    en: "Some steps are done inside the application and need an account.",
  },
  volverDocs: { es: "← Documentación", en: "← Documentation" },
  volverAprender: { es: "← Aprender", en: "← Learn" },
  noEncontrada: { es: "No hemos encontrado esa página.", en: "We could not find that page." },
} as const;

/** Texto del botón de «Demo» mientras no exista la dirección (doc 29 y 35 §4). */
export const URL_DEMO = process.env.NEXT_PUBLIC_URL_DEMO ?? "";

export interface PaginaDocumentacion {
  slug: string;
  titulo: TextoDoble;
  resumen: TextoDoble;
  secciones: { titulo: TextoDoble; texto: TextoDoble }[];
}

export const DOCUMENTACION: readonly PaginaDocumentacion[] = [
  {
    slug: "que-es",
    titulo: { es: "Qué es JHesclusa", en: "What JHesclusa is" },
    resumen: {
      es: "El proyecto, para quién es y en qué punto está.",
      en: "The project, who it is for and where it stands.",
    },
    secciones: [
      {
        titulo: { es: "El proyecto", en: "The project" },
        texto: {
          es: "JHesclusa es un panel con una pasarela de servidores MCP (Model Context Protocol). Sirve para que un agente de inteligencia artificial, como Claude Code, prepare publicaciones de Instagram y otras tareas, y para que tú las revises y apruebes antes de que salgan.\n\nNació para uso propio de su autor y se está construyendo como un proyecto cuidado: documentado, probado y con una base legal explicada en sus [páginas legales](/legal/aviso).",
          en: "JHesclusa is a panel with a gateway for MCP (Model Context Protocol) servers. It lets an artificial intelligence agent, such as Claude Code, prepare Instagram posts and other tasks, and lets you review and approve them before they go out.\n\nIt began for its author’s own use and is being built as a careful project: documented, tested and with a legal basis explained in its [legal pages](/legal/aviso).",
        },
      },
      {
        titulo: { es: "Para quién es", en: "Who it is for" },
        texto: {
          es: "Para personas mayores de 18 años que usan un agente de IA y quieren mantener el control de lo que se publica en su nombre. El acceso es solo por invitación y el servicio es gratuito.",
          en: "For people aged 18 or over who use an AI agent and want to stay in control of what is published in their name. Access is by invitation only and the service is free.",
        },
      },
      {
        titulo: { es: "Dónde está hoy", en: "Where it stands today" },
        texto: {
          es: "Hoy hay un panel funcional para su autor y se está preparando la apertura gradual a personas invitadas. Lo que aún no está construido se marca como «en preparación» y no se promete ninguna fecha.",
          en: "Today there is a working panel for its author, and the gradual opening to invited people is being prepared. Whatever is not yet built is marked “in preparation” and no date is promised.",
        },
      },
    ],
  },
  {
    slug: "como-funciona",
    titulo: { es: "Cómo funciona", en: "How it works" },
    resumen: {
      es: "El recorrido de una publicación, de la propuesta a Instagram.",
      en: "The path of a post, from proposal to Instagram.",
    },
    secciones: [
      {
        titulo: { es: "Las piezas", en: "The pieces" },
        texto: {
          es: "• Tu agente de IA: propone publicaciones y usa herramientas.\n• JHesclusa: el panel donde revisas y aprobas, y la pasarela que reparte las llamadas a tus servidores.\n• Servidores MCP: ofrecen las herramientas (por ejemplo, publicar en Instagram). Pueden ser de la plataforma o externos.\n• Instagram: recibe lo que apruebas, a la hora programada.",
          en: "• Your AI agent: proposes posts and uses tools.\n• JHesclusa: the panel where you review and approve, and the gateway that routes calls to your servers.\n• MCP servers: provide the tools (for example, publishing to Instagram). They can be the platform’s or external.\n• Instagram: receives what you approve, at the scheduled time.",
        },
      },
      {
        titulo: { es: "El recorrido", en: "The path" },
        texto: {
          es: "1. El agente propone una publicación y queda pendiente en tu bandeja.\n2. Tú la revisas: puedes corregir el texto, aprobarla, rechazarla o devolverla a pendiente.\n3. Si la apruebas, se programa y se envía a Instagram a su hora.\n4. Lo publicado queda en el historial; lo que envías a la papelera se puede recuperar durante un tiempo.",
          en: "1. The agent proposes a post and it waits in your inbox.\n2. You review it: you can edit the text, approve it, reject it or send it back to pending.\n3. If you approve it, it is scheduled and sent to Instagram at its time.\n4. What is published stays in the history; what you send to the trash can be recovered for a while.",
        },
      },
      {
        titulo: { es: "Aprobación humana", en: "Human approval" },
        texto: {
          es: "Es el principio central: ninguna publicación sale sin tu aprobación expresa. El agente no puede saltársela.",
          en: "This is the central principle: no post goes out without your express approval. The agent cannot bypass it.",
        },
      },
    ],
  },
  {
    slug: "seguridad-y-privacidad",
    titulo: { es: "Seguridad y privacidad", en: "Security and privacy" },
    resumen: {
      es: "Qué guardamos, qué no y qué medidas aplicamos, explicado sin humo.",
      en: "What we store, what we don’t and which measures we apply, plainly explained.",
    },
    secciones: [
      {
        titulo: { es: "Lo que no guardamos", en: "What we do not store" },
        texto: {
          es: "• El contenido de tus publicaciones: vive en tu servidor MCP; el panel solo lo muestra mientras lo revisas.\n• Tus credenciales de Instagram o Meta y de Anthropic (Claude).\n• El valor de tus tokens: solo una huella irreversible.\n• Documentos de identidad.",
          en: "• The content of your posts: it lives on your MCP server; the panel only shows it while you review it.\n• Your Instagram or Meta and Anthropic (Claude) credentials.\n• The value of your tokens: only an irreversible fingerprint.\n• Identity documents.",
        },
      },
      {
        titulo: { es: "Medidas", en: "Measures" },
        texto: {
          es: "• Las credenciales de tus servidores se guardan cifradas y las contraseñas, como huellas irreversibles.\n• Verificación en dos pasos y límites de intentos.\n• Los servidores externos solo se aceptan con direcciones públicas seguras (HTTPS), tras una declaración de confianza que queda registrada.\n• Los servicios que alojamos funcionan en redes separadas y filtradas.\n• Registro de las acciones importantes de tu cuenta.",
          en: "• Your servers’ credentials are stored encrypted and passwords as irreversible fingerprints.\n• Two-step verification and attempt limits.\n• External servers are only accepted with secure public addresses (HTTPS), after a trust declaration that is recorded.\n• The services we host run on separate, filtered networks.\n• A record of the important actions on your account.",
        },
      },
      {
        titulo: { es: "Honestidad", en: "Honesty" },
        texto: {
          es: "Ningún sistema es infalible. Si hubiera un incidente que te afectara, lo comunicaríamos como exige la ley. El detalle de los datos, las bases legales y los plazos está en la [política de privacidad](/legal/privacidad) y en la [política de cookies](/legal/cookies).",
          en: "No system is infallible. If an incident affected you, we would report it as the law requires. The detail of the data, legal bases and periods is in the [privacy policy](/legal/privacidad) and the [cookie policy](/legal/cookies).",
        },
      },
    ],
  },
  {
    slug: "servidores-mcp",
    titulo: { es: "Servidores MCP", en: "MCP servers" },
    resumen: {
      es: "Los de la plataforma, los externos y la declaración de confianza.",
      en: "The platform’s, external ones and the trust declaration.",
    },
    secciones: [
      {
        titulo: { es: "Qué es un servidor MCP", en: "What an MCP server is" },
        texto: {
          es: "Un programa que ofrece herramientas a un agente de IA. JHesclusa te ayuda a conectarlos, a decidir cuáles usa tu agente y a controlar lo que hacen.",
          en: "A program that offers tools to an AI agent. JHesclusa helps you connect them, decide which ones your agent uses and control what they do.",
        },
      },
      {
        titulo: { es: "De la plataforma y externos", en: "The platform’s and external" },
        texto: {
          es: "Los de la plataforma los opera el titular. Los externos son de otras personas o empresas: no los hemos revisado ni los avalamos, así que antes de añadirlos ves un aviso y firmas una declaración de confianza, que queda registrada. Puedes revocarlos cuando quieras.",
          en: "The platform’s are operated by the owner. External ones belong to other people or companies: we have not reviewed or endorsed them, so before adding one you see a notice and sign a trust declaration, which is recorded. You can revoke them whenever you want.",
        },
      },
      {
        titulo: { es: "Condiciones", en: "Conditions" },
        texto: {
          es: "Lo que envías a un servidor externo lo trata él con su propia política. Las condiciones están en los [términos de uso](/legal/terminos).",
          en: "What you send to an external server is handled by it under its own policy. The conditions are in the [terms of use](/legal/terminos).",
        },
      },
    ],
  },
  {
    slug: "instagram",
    titulo: { es: "Publicar en Instagram", en: "Publishing on Instagram" },
    resumen: {
      es: "Qué debe cumplir una publicación para que Instagram la acepte.",
      en: "What a post must meet for Instagram to accept it.",
    },
    secciones: [
      {
        titulo: { es: "Por qué hay requisitos", en: "Why there are requirements" },
        texto: {
          es: "Instagram solo publica lo que cumple sus requisitos técnicos. Por eso el panel no te deja aprobar contenido que Instagram rechazaría y te dice qué falta.",
          en: "Instagram only publishes what meets its technical requirements. That is why the panel does not let you approve content Instagram would reject and tells you what is missing.",
        },
      },
      {
        titulo: { es: "Los requisitos", en: "The requirements" },
        texto: {
          es: "Los formatos, tamaños, duraciones, límites de texto y la forma de alojar los archivos están resumidos en el apartado «Requisitos del contenido para Instagram» de los [términos de uso](/legal/terminos). Se revisan contra la documentación de Meta y pueden cambiar.",
          en: "The formats, sizes, lengths, text limits and how to host files are summarised in the “Content requirements for Instagram” section of the [terms of use](/legal/terminos). They are checked against Meta’s documentation and may change.",
        },
      },
    ],
  },
  {
    slug: "tu-cuenta",
    titulo: { es: "Tu cuenta y su seguridad", en: "Your account and its security" },
    resumen: {
      es: "Cómo protegemos el acceso y qué puedes hacer tú para reforzarlo.",
      en: "How we protect access and what you can do to strengthen it.",
    },
    secciones: [
      {
        titulo: { es: "Lo que hacemos por defecto", en: "What we do by default" },
        texto: {
          es: "• Tu contraseña se guarda solo como una huella irreversible.\n• Los intentos de entrada están limitados: tras varios fallos seguidos la cuenta se bloquea un rato, la pantalla te dice cuánto falta y te avisamos por correo.\n• Si entras desde un navegador nuevo, te mandamos un aviso para que lo notes si no has sido tú.\n• Puedes ver tus sesiones abiertas y cerrarlas.",
          en: "• Your password is stored only as an irreversible fingerprint.\n• Sign-in attempts are limited: after several failures in a row the account is blocked for a while, the screen tells you how long is left and we email you.\n• If you sign in from a new browser, we send you a notice so you can spot it if it was not you.\n• You can see your open sessions and close them.",
        },
      },
      {
        titulo: { es: "Lo que puedes hacer tú", en: "What you can do" },
        texto: {
          es: "• Activar la verificación en dos pasos y guardar los códigos de recuperación.\n• Añadir un correo de recuperación (opcional), confirmado con un enlace.\n• Elegir el idioma de las notificaciones.\n• Usar el ojito de los campos de contraseña para comprobar lo que escribes.\nEl paso a paso está en el tutorial [Seguridad de mi cuenta](/aprender/mi-cuenta).",
          en: "• Turn on two-step verification and keep the recovery codes.\n• Add a recovery email (optional), confirmed with a link.\n• Choose the language of notifications.\n• Use the eye icon on password fields to check what you type.\nThe step-by-step is in the tutorial [My account security](/aprender/mi-cuenta).",
        },
      },
    ],
  },
  {
    slug: "copias-y-continuidad",
    titulo: { es: "Copias de seguridad y continuidad", en: "Backups and continuity" },
    resumen: {
      es: "Cómo se protegen los datos ante un fallo y qué pasa cuando borras tu cuenta.",
      en: "How data is protected against a failure and what happens when you delete your account.",
    },
    secciones: [
      {
        titulo: { es: "Copias cifradas", en: "Encrypted backups" },
        texto: {
          es: "Se hace una copia diaria de la base de datos, cifrada antes de salir del servidor, de modo que quien la tenga no puede leerla sin la clave, que no está en el servidor. Las copias se guardan fuera de casa y se renuevan solas: las diarias unos días, las semanales y mensuales algo más.",
          en: "A daily copy of the database is made, encrypted before it leaves the server, so whoever holds it cannot read it without the key, which is not on the server. Copies are kept off-site and renew themselves: daily ones for a few days, weekly and monthly ones a bit longer.",
        },
      },
      {
        titulo: { es: "Vigilancia", en: "Monitoring" },
        texto: {
          es: "Un vigilante independiente comprueba que el servidor da señales de vida y que las copias se hacen; si deja de ser así, avisa al titular.",
          en: "An independent watchdog checks that the server gives signs of life and that backups are made; if not, it alerts the owner.",
        },
      },
      {
        titulo: { es: "Si borras tu cuenta", en: "If you delete your account" },
        texto: {
          es: "Tus datos se eliminan del sistema al terminar el plazo de gracia. Las copias antiguas pueden contenerlos hasta que caduquen y se renuevan solas; los plazos exactos están en la política de privacidad. Más detalle en la [política de privacidad](/legal/privacidad).",
          en: "Your data is removed from the system when the grace period ends. Older backups may contain it until they expire and renew themselves; the exact periods are in the privacy policy. More detail in the [privacy policy](/legal/privacidad).",
        },
      },
    ],
  },
  {
    slug: "glosario",
    titulo: { es: "Glosario", en: "Glossary" },
    resumen: {
      es: "Las palabras que se usan en el proyecto.",
      en: "The words used in the project.",
    },
    secciones: [
      {
        titulo: { es: "Términos", en: "Terms" },
        texto: {
          es: "• Agente de IA: programa que usa un modelo de lenguaje para hacer tareas, como Claude Code.\n• MCP (Model Context Protocol): estándar para que un agente use herramientas externas.\n• Servidor MCP: programa que ofrece esas herramientas.\n• Pasarela (gateway): el punto por el que tu agente llega a tus servidores a través de JHesclusa.\n• Token de gateway: clave que permite a tu agente usar la pasarela; se muestra una vez y se puede revocar.\n• Bandeja: lista de publicaciones pendientes de tu aprobación.\n• Declaración de confianza: aceptación registrada que firmas para añadir un servidor externo.",
          en: "• AI agent: a program that uses a language model to carry out tasks, such as Claude Code.\n• MCP (Model Context Protocol): a standard for an agent to use external tools.\n• MCP server: a program that offers those tools.\n• Gateway: the point through which your agent reaches your servers via JHesclusa.\n• Gateway token: a key that lets your agent use the gateway; it is shown once and can be revoked.\n• Inbox: the list of posts awaiting your approval.\n• Trust declaration: the recorded acceptance you sign to add an external server.",
        },
      },
    ],
  },
];

/** Identificadores de los artículos de la Ayuda que se ofrecen como tutoriales públicos (doc 35 §6). */
export const TUTORIALES_PUBLICOS: readonly string[] = [
  "conectar-claude-code",
  "tokens-gateway",
  "aprobar-publicaciones",
  "servidores-mcp",
  "servidor-multiuso",
  "mi-cuenta",
];

export function t2(texto: TextoDoble, idioma: Idioma): string {
  return texto[idioma];
}
