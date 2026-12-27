/**
 * Content of the PUBLIC SITE: home page, documentation and tutorials. A single source, in Spanish
 * and English. Rules: only what is true TODAY; nothing operational (ports, networks, keys,
 * internal moderation rules); no dates or goals; neither "open source" nor usage figures.
 * Text format: see `TextoRico` (paragraphs with a blank line, "• " lists, `[text](/route)`).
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
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "conectar-claude-code",
      texto: {
        es: "Eliges servidor y agente (Claude Code o Codex) y un asistente crea el token y te da el comando listo; tu agente usa tus servidores a través de JHesclusa. Tus claves de Anthropic u OpenAI nunca pasan por aquí.",
        en: "You pick a server and an agent (Claude Code or Codex) and an assistant creates the token and gives you the command ready to run; your agent uses your servers through JHesclusa. Your Anthropic or OpenAI keys never go through it.",
      },
    },
    {
      titulo: { es: "Revisa lo que propone", en: "Review what it proposes" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "aprobar-publicaciones",
      texto: {
        es: "Cada publicación llega a tu bandeja. Puedes corregirla, aprobarla, rechazarla o devolverla a pendiente.",
        en: "Every post arrives in your inbox. You can edit it, approve it, reject it or send it back to pending.",
      },
    },
    {
      titulo: { es: "Sale cuando tú lo apruebas", en: "It goes out when you approve it" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "aprobar-publicaciones",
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
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "aprobar-publicaciones",
      texto: {
        es: "Una bandeja para revisar, editar y aprobar cada publicación antes de que salga.",
        en: "An inbox to review, edit and approve each post before it goes out.",
      },
    },
    {
      titulo: { es: "Servidores MCP propios y externos", en: "Own and external MCP servers" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "servidores-mcp",
      texto: {
        es: "Conecta los de la plataforma o los tuyos. Los externos se añaden con una declaración de confianza.",
        en: "Connect the platform’s servers or your own. External ones are added with a trust declaration.",
      },
    },
    {
      titulo: { es: "Tokens que controlas", en: "Tokens you control" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "tokens-gateway",
      texto: {
        es: "Un token por agente u ordenador, que se muestra una sola vez y se revoca al instante.",
        en: "One token per agent or computer, shown only once and revoked instantly.",
      },
    },
    {
      titulo: { es: "Historial y papelera", en: "History and trash" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "historial-papelera",
      texto: {
        es: "Consulta lo publicado y recupera lo que enviaste a la papelera por error.",
        en: "See what has been published and recover what you sent to the trash by mistake.",
      },
    },
    {
      titulo: { es: "Seguridad de cuenta", en: "Account security" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "mi-cuenta",
      texto: {
        es: "Contraseña, verificación en dos pasos, sesiones que puedes cerrar, tu perfil con avatar y la actividad reciente de tu cuenta.",
        en: "Password, two-step verification, sessions you can close, your profile with an avatar and your account’s recent activity.",
      },
    },
    {
      titulo: { es: "Español e inglés, claro y oscuro", en: "Spanish and English, light and dark" },
      /** Tutorial under /aprender that the card links to ("More information"). */
      tutorial: "preferencias",
      texto: {
        es: "Con zona horaria y formato de hora a tu gusto, y pensado para teclado y lector de pantalla (WCAG 2.2 AA).",
        en: "With the time zone and time format you prefer, designed for keyboard and screen reader use (WCAG 2.2 AA).",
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
      es: "El contenido de tus publicaciones vive en tus servidores MCP; si usas el servidor multiuso de JHesclusa, se guarda en cola solo hasta que lo apruebas y se borra en plazos acotados.",
      en: "The content of your posts lives on your MCP servers; if you use JHesclusa’s multi-purpose server, it is queued only until you approve it and deleted within limited periods.",
    },
    {
      es: "No pedimos nunca tus credenciales de Anthropic. Las de los servicios que conectes al servidor multiuso (Instagram, Telegram, ntfy, correo…) se guardan cifradas. De los tokens de acceso solo guardamos una huella.",
      en: "We never ask for your Anthropic credentials. Those of the services you connect to the multi-purpose server (Instagram, Telegram, ntfy, email…) are stored encrypted. Of access tokens we keep only a fingerprint.",
    },
    {
      es: "Sin analítica ni publicidad, y lo que guardamos está explicado, dato por dato, en la política de privacidad.",
      en: "No analytics or advertising, and what we store is explained, item by item, in the privacy policy.",
    },
  ],
  serviciosTitulo: { es: "Un panel, muchos servicios", en: "One panel, many services" },
  serviciosTexto: {
    es: "Hoy hay tres disponibles: Instagram, los avisos al móvil por Telegram o ntfy y tus propios servidores MCP, que puedes conectar al panel. El correo electrónico y otros servicios están previstos y se irán sumando; hasta entonces aparecen como «Próximamente».",
    en: "Three are available today: Instagram, phone notices through Telegram or ntfy and your own MCP servers, which you can connect to the panel. Email and other services are planned and will be added over time; until then they appear as “Coming soon”.",
  },
  servicios: [
    { nombre: { es: "Instagram", en: "Instagram" }, pronto: false },
    {
      nombre: { es: "Avisos al móvil", en: "Phone notices" },
      /** Second line of the box (available channels). */
      detalle: { es: "Telegram / ntfy", en: "Telegram / ntfy" },
      pronto: false,
    },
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
  hojaEstados: {
    hoy: { es: "Disponible hoy", en: "Available today" },
    preparacion: { es: "En preparación", en: "In preparation" },
    despues: { es: "Después (ideas)", en: "Later (ideas)" },
  },
  hoja: [
    {
      id: "base",
      estado: "hoy",
      titulo: {
        es: "La base: aprobar antes de publicar",
        en: "The base: approve before publishing",
      },
      items: [
        {
          es: "Bandeja con aprobación humana",
          en: "Inbox with human approval",
        },
        {
          es: "Interfaz en español e inglés, con tema claro y oscuro",
          en: "Spanish and English interface, with light and dark themes",
        },
        {
          es: "Preferencias a tu medida: zona horaria, formato de hora, avisos y servidor favorito",
          en: "Preferences your way: time zone, time format, notices and favourite server",
        },
        {
          es: "Pensada para teclado y lector de pantalla",
          en: "Designed for keyboard and screen reader use",
        },
      ],
    },
    {
      id: "servidores",
      estado: "hoy",
      titulo: { es: "Servidores y agentes", en: "Servers and agents" },
      items: [
        {
          es: "Servidores MCP propios y externos",
          en: "Own and external MCP servers",
        },
        {
          es: "Tokens de acceso revocables",
          en: "Revocable access tokens",
        },
        {
          es: "Asistente «Conecta a tu agente»: Claude Code (Linux, macOS y Windows) y Codex, con token propio por conexión y opción de secretos ocultos",
          en: "“Connect your agent” assistant: Claude Code (Linux, macOS and Windows) and Codex, with its own token per connection and a hidden-secrets option",
        },
        {
          es: "ChatGPT (plan Plus o superior) por OAuth: pantalla de consentimiento por servidor, modo solo lectura y conexiones que puedes revocar y borrar; probado de principio a fin con una cuenta Plus",
          en: "ChatGPT (Plus plan or above) through OAuth: a per-server consent screen, a read-only mode and connections you can revoke and delete; tested end to end with a Plus account",
        },
        {
          es: "Avisos al móvil por Telegram o ntfy",
          en: "Phone notices through Telegram or ntfy",
        },
        {
          es: "Instalable en el móvil como app, desde el navegador (icono propio y pantalla completa)",
          en: "Installable on your phone as an app, from the browser (its own icon and full screen)",
        },
      ],
    },
    {
      id: "publicar",
      estado: "hoy",
      titulo: { es: "Publicar con control", en: "Publish with control" },
      items: [
        {
          es: "Publicación programada en Instagram",
          en: "Scheduled publishing to Instagram",
        },
        {
          es: "Miniatura de cada publicación en la lista, también de los vídeos (primer fotograma)",
          en: "A thumbnail for every post in the list, videos included (first frame)",
        },
        {
          es: "Rechazar con motivos predefinidos (o escribiendo el tuyo): no hace falta teclear lo mismo cada vez",
          en: "Reject with ready-made reasons (or write your own): no need to retype the same thing each time",
        },
        {
          es: "Historial y papelera",
          en: "History and trash",
        },
        {
          es: "Deshacer una aprobación mientras siga en cola",
          en: "Undo an approval while it is still queued",
        },
      ],
    },
    {
      id: "cuenta",
      estado: "hoy",
      titulo: { es: "Tu cuenta, protegida", en: "Your account, protected" },
      items: [
        {
          es: "Contraseña y verificación en dos pasos (con aplicación o con código por correo)",
          en: "Password and two-step verification (with an app or an emailed code)",
        },
        {
          es: "Sesiones abiertas que puedes cerrar",
          en: "Open sessions you can close",
        },
        {
          es: "Aviso si entran desde un navegador nuevo y resumen de la actividad de tu cuenta",
          en: "Notice if someone signs in from a new browser and a summary of your account’s activity",
        },
        {
          es: "Perfil con nombre de usuario y avatar, y cierre de sesión por inactividad opcional",
          en: "Profile with a username and avatar, and optional sign-out after inactivity",
        },
        {
          es: "Contraseña exigente (12 caracteres o más, con mayúscula, minúscula, número y símbolo) con ayuda en pantalla",
          en: "Strong password (12+ characters with uppercase, lowercase, number and symbol) with on-screen help",
        },
        {
          es: "Tokens con caducidad y elección de qué sesiones se cierran al cambiar la contraseña",
          en: "Tokens with an expiry and a choice of which sessions close when you change your password",
        },
        {
          es: "Correo de recuperación y aviso tras muchos intentos fallidos",
          en: "Recovery email and a notice after many failed attempts",
        },
        {
          es: "Idioma de las notificaciones a tu elección",
          en: "Notification language of your choice",
        },
        {
          es: "Descargar tus datos (JSON o CSV) o borrarlos, con los días que quedan de la baja",
          en: "Download your data (JSON or CSV) or delete it, with the days left of the deletion period",
        },
      ],
    },
    {
      id: "respaldo",
      estado: "hoy",
      titulo: { es: "Respaldo y vigilancia", en: "Backup and monitoring" },
      items: [
        {
          es: "Copias de seguridad cifradas, vigiladas desde fuera",
          en: "Encrypted backups, monitored from outside",
        },
        {
          es: "Avisos cuando el servicio deja de responder y cuando un servidor tuyo se cae",
          en: "Alerts when the service stops responding and when one of your servers goes down",
        },
      ],
    },
    {
      id: "invitacion",
      estado: "hoy",
      titulo: { es: "Beta cerrada por invitación", en: "Closed beta by invitation" },
      items: [
        {
          es: "Acceso por invitación (beta cerrada)",
          en: "Invitation-only access (closed beta)",
        },
        {
          es: "Avisos e invitaciones por correo",
          en: "Notices and invitations by email",
        },
        {
          es: "Invitaciones que caducan y administradores delegados con permisos acotados y con caducidad (el titular siempre queda oculto para ellos)",
          en: "Invitations that expire and delegated administrators with limited, expiring permissions (the owner always stays hidden from them)",
        },
      ],
    },
    {
      id: "seguridad",
      estado: "preparacion",
      titulo: { es: "Seguridad de cuenta, a fondo", en: "Account security, in depth" },
      items: [
        {
          es: "Vincular Google, Microsoft o GitHub para entrar (opcional)",
          en: "Link Google, Microsoft or GitHub to sign in (optional)",
        },
        {
          es: "Gestión completa de tu cuenta y tus datos",
          en: "Full management of your account and data",
        },
      ],
    },
    {
      id: "moderacion",
      estado: "preparacion",
      titulo: { es: "Moderación con garantías", en: "Moderation with safeguards" },
      items: [
        {
          es: "Moderación con revisión humana",
          en: "Moderation with human review",
        },
        {
          es: "Explicación de cada medida y declaración de la persona afectada",
          en: "An explanation of every measure and a statement from the person affected",
        },
      ],
    },
    {
      id: "multiuso",
      estado: "preparacion",
      titulo: { es: "Servidor multiuso configurable", en: "Configurable multi-purpose server" },
      items: [
        {
          es: "Consulta a una API y webhook",
          en: "API queries and webhooks",
        },
        {
          es: "Correo saliente siempre con tu aprobación",
          en: "Outgoing email, always with your approval",
        },
      ],
    },
    {
      id: "servicios",
      estado: "despues",
      titulo: { es: "Más servicios", en: "More services" },
      items: [
        {
          es: "Correo electrónico: leer y reenviar con tu aprobación",
          en: "Email: read and forward with your approval",
        },
        {
          es: "Más servicios MCP organizados por tareas",
          en: "More MCP services organised by task",
        },
        {
          es: "Más redes sociales",
          en: "More social networks",
        },
      ],
    },
    {
      id: "agentes",
      estado: "despues",
      titulo: { es: "Más agentes", en: "More agents" },
      items: [
        {
          es: "Conectar otros agentes además de Claude Code, Codex y ChatGPT, uno a uno: el siguiente solo cuando el anterior esté probado (Claude.ai, Claude Desktop, Gemini CLI y Antigravity figuran como «próximamente»)",
          en: "Connect other agents besides Claude Code, Codex and ChatGPT, one at a time: the next only once the previous one is tested (Claude.ai, Claude Desktop, Gemini CLI and Antigravity are listed as “coming soon”)",
        },
        {
          es: "La apertura al público llegará cuando se pueda elegir entre varios agentes",
          en: "Opening to the public will come once you can choose between several agents",
        },
      ],
    },
    {
      id: "comunidad",
      estado: "despues",
      titulo: { es: "Aprender y probar", en: "Learn and try" },
      items: [
        {
          es: "Demo pública con datos de ejemplo",
          en: "Public demo with sample data",
        },
        {
          es: "Más tutoriales y documentación",
          en: "More tutorials and documentation",
        },
        {
          es: "Llaves de acceso (passkeys)",
          en: "Passkeys",
        },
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
  sobre: { es: "Sobre nosotros", en: "About" },
  entrar: { es: "Iniciar sesión", en: "Sign in" },
  irAlPanel: { es: "Ir al panel", en: "Go to the panel" },
  menuUsuario: { es: "Menú de usuario", en: "User menu" },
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
  buscarDocs: { es: "Buscar en la documentación", en: "Search the documentation" },
  sinResultadosDocs: { es: "No hay páginas con esa búsqueda.", en: "No pages match that search." },
  seccionesDocs: { es: "Secciones de la documentación", en: "Documentation sections" },
  anterior: { es: "Anterior", en: "Previous" },
  siguiente: { es: "Siguiente", en: "Next" },
  pasoAPasoDocs: { es: "Hazlo paso a paso", en: "Do it step by step" },
  porQueAsi: { es: "Por qué funciona así", en: "Why it works this way" },
  volverDocs: { es: "← Documentación", en: "← Documentation" },
  volverAprender: { es: "← Aprender", en: "← Learn" },
  irAlPanel: { es: "Ir al panel", en: "Go to the panel" },
  irAlPanelNota: {
    es: "Si todavía no has iniciado sesión, primero te pediremos que entres y después te llevaremos a esa pantalla.",
    en: "If you have not signed in yet, we will ask you to sign in first and then take you to that screen.",
  },
  pasoAPaso: { es: "Paso a paso", en: "Step by step" },
  sigueAprendiendo: { es: "Sigue aprendiendo", en: "Keep learning" },
  verTodos: { es: "Ver todos los tutoriales", en: "See all tutorials" },
  noEncontrada: { es: "No hemos encontrado esa página.", en: "We could not find that page." },
  masDocs: { es: "Más documentación", en: "More documentation" },
  quienDetras: {
    es: "¿Quién está detrás de JHesclusa?",
    en: "Who is behind JHesclusa?",
  },
  sobreNosotros: { es: "Sobre nosotros", en: "About" },
} as const;

/** Address of the real demo; empty while it does not exist. Only the /demo page uses it. */
export const URL_DEMO = process.env.NEXT_PUBLIC_URL_DEMO ?? "";

/**
 * PROTECTION DIAGRAM (informative): the layers that protect the user, ONLY as concepts. RULES (the
 * owner was explicit: give no information to attackers): no providers, no component names, no where or
 * how it is hosted, no how many there are or how they connect. Each element carries its state and only what
 * works and is verified is "today": when another is verified, one word is changed here. A banned-words test covers it.
 */
export type EstadoProteccion = "hoy" | "preparacion";
export const ESQUEMA_PROTECCION = {
  titulo: { es: "Cómo se protege lo que hay detrás", en: "How what sits behind it is protected" },
  enlace: { es: "Cómo se protege lo que hay detrás", en: "How what sits behind it is protected" },
  aviso: {
    es: "Esquema informativo: explica qué protege cada capa, no cómo ni dónde está montado.",
    en: "Informational diagram: it explains what each layer protects, not how or where it is built.",
  },
  leyenda: {
    hoy: { es: "Funciona hoy", en: "Works today" },
    preparacion: { es: "En preparación", en: "In preparation" },
  },
  /** The path of an action, from left to right (each node, a short sentence). */
  cadena: [
    {
      id: "tu",
      titulo: { es: "Tú y tu agente", en: "You and your agent" },
      linea: { es: "Quien usa JHesclusa", en: "Whoever uses JHesclusa" },
      extras: [],
    },
    {
      id: "entrada",
      titulo: { es: "Entrada protegida", en: "Protected entry" },
      linea: {
        es: "Dos pasos, límites de intentos y avisos",
        en: "Two steps, attempt limits and notices",
      },
      extras: [],
    },
    {
      id: "aprobacion",
      titulo: { es: "Tu aprobación", en: "Your approval" },
      linea: { es: "Nada sale sin que lo apruebes", en: "Nothing goes out unless you approve it" },
      extras: [],
    },
    {
      id: "datos",
      titulo: { es: "Servidores y datos", en: "Servers and data" },
      linea: {
        es: "Credenciales cifradas y servidores externos con firma",
        en: "Encrypted credentials and signed external servers",
      },
      extras: [],
    },
  ],
  /** What accompanies the whole path (drawn below, joined with dashed lines). */
  bandas: [
    {
      id: "registro",
      titulo: { es: "Registro de actividad", en: "Activity log" },
      linea: {
        es: "Anota las acciones importantes de tu cuenta",
        en: "Records the important actions on your account",
      },
      extras: [],
    },
    {
      id: "cifrado",
      titulo: { es: "Cifrado", en: "Encryption" },
      linea: {
        es: "Credenciales y copias de seguridad cifradas",
        en: "Credentials and backups are encrypted",
      },
      extras: [],
    },
    {
      id: "guardian",
      titulo: { es: "Guardián externo", en: "External guardian" },
      linea: {
        es: "Vigila desde fuera y avisa si algo falla",
        en: "Watches from outside and alerts us if something fails",
      },
      extras: [],
    },
  ],
} as const;

/** The six sections of the public documentation, in the order they are shown. */
export const SECCIONES_DOCS = [
  { id: "empezar", titulo: { es: "Empezar", en: "Get started" } },
  { id: "cuenta", titulo: { es: "Tu cuenta", en: "Your account" } },
  { id: "servidores", titulo: { es: "Servidores y agentes", en: "Servers and agents" } },
  { id: "publicar", titulo: { es: "Publicar", en: "Publishing" } },
  { id: "seguridad", titulo: { es: "Seguridad y privacidad", en: "Security and privacy" } },
  { id: "referencia", titulo: { es: "Referencia", en: "Reference" } },
] as const satisfies readonly { id: string; titulo: TextoDoble }[];

export type IdSeccionDocs = (typeof SECCIONES_DOCS)[number]["id"];

export interface PaginaDocumentacion {
  slug: string;
  /** Documentation section it belongs to (groups the index and the side menu). */
  seccion: IdSeccionDocs;
  /** Tutorials (Help ids) that explain this page step by step: "Do it step by step" link. */
  recetas?: readonly string[];
  titulo: TextoDoble;
  resumen: TextoDoble;
  /** Puts the protection diagram before the sections (only "Security and privacy"). */
  esquema?: "proteccion";
  /** The sections are shown as collapsible titles (like the frequently asked questions) instead of all the text. */
  desplegable?: boolean;
  secciones: { titulo: TextoDoble; texto: TextoDoble }[];
}

export const DOCUMENTACION: readonly PaginaDocumentacion[] = [
  {
    slug: "que-es",
    seccion: "empezar",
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
        titulo: { es: "Con qué agentes funciona", en: "Which agents it works with" },
        texto: {
          es: "Hoy, la conexión guiada funciona con **Claude Code** (Linux, macOS y Windows) y con **Codex**; **ChatGPT** (desde el plan Plus, por OAuth) ya está activado y probado con una cuenta Plus; el resto de planes de ChatGPT con servidores MCP no se ha probado. JHesclusa usa el estándar MCP, así que otros agentes podrán conectarse, pero se irán añadiendo **poco a poco**: el siguiente cuando el anterior esté probado a fondo (experiencia de uso, seguridad y base legal). No hay fechas. El registro seguirá siendo por invitación.",
          en: "Today, the guided connection works with **Claude Code** (Linux, macOS and Windows) and **Codex**; **ChatGPT** (from the Plus plan, through OAuth) is already switched on and tested with a Plus account; the other ChatGPT plans with MCP servers have not been tested. JHesclusa uses the MCP standard, so other agents will be able to connect, but they will be added **step by step**: the next one once the previous one is thoroughly tested (user experience, security and legal basis). There are no dates. Registration will stay by invitation.",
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
    seccion: "empezar",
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
          es: "Es el principio central: ninguna publicación sale sin tu aprobación expresa. El agente no puede saltársela. Si te vas de vacaciones, la pausa general (en «Preferencias») impide aprobar nada nuevo hasta la fecha que elijas, y si una publicación falla te lo decimos por aviso y, si quieres, por correo.",
          en: "This is the central principle: no post goes out without your express approval. The agent cannot bypass it. If you go on holiday, the general pause (in “Preferences”) stops anything new from being approved until the date you choose, and if a post fails we tell you with a notice and, if you want, by email.",
        },
      },
    ],
  },
  {
    slug: "seguridad-y-privacidad",
    seccion: "seguridad",
    esquema: "proteccion",
    desplegable: true,
    titulo: { es: "Seguridad y privacidad", en: "Security and privacy" },
    resumen: {
      es: "Qué guardamos, qué no, quién puede ver qué y qué medidas aplicamos, explicado sin humo.",
      en: "What we store, what we don’t, who can see what and which measures we apply, plainly explained.",
    },
    secciones: [
      {
        titulo: { es: "Lo que no guardamos", en: "What we do not store" },
        texto: {
          es: "• El contenido de tus publicaciones en tus propios servidores MCP: vive en ellos y el panel solo lo muestra mientras lo revisas. (Con el servidor multiuso de JHesclusa sí se guarda en cola hasta que lo apruebas; ver la política de privacidad.)\n• Tus credenciales de Anthropic (Claude). (Las de los servicios del servidor multiuso, como Instagram o Telegram, sí se guardan, cifradas.)\n• Tu contraseña en claro: solo una huella irreversible.\n• El valor de tus tokens: solo una huella irreversible.\n• Documentos de identidad.\n• Analítica ni publicidad: no hay rastreadores de terceros.",
          en: "• The content of your posts on your own MCP servers: it lives on them and the panel only shows it while you review it. (With JHesclusa’s multi-purpose server it is queued until you approve it; see the privacy policy.)\n• Your Anthropic (Claude) credentials. (Those of the multi-purpose server’s services, such as Instagram or Telegram, are stored, encrypted.)\n• Your password in plain text: only an irreversible fingerprint.\n• The value of your tokens: only an irreversible fingerprint.\n• Identity documents.\n• Analytics or advertising: there are no third-party trackers.",
        },
      },
      {
        titulo: { es: "Tu acceso, paso a paso", en: "Your access, step by step" },
        texto: {
          es: "• Verificación en dos pasos con aplicación autenticadora (con QR y códigos de recuperación que se muestran una sola vez) o, si eres usuario normal, con un código de un solo uso que te llega al correo.\n• Límite de intentos: tras 5 contraseñas incorrectas seguidas la cuenta se bloquea un minuto (después 5, 15 y 60 minutos), la pantalla te enseña una cuenta atrás y el bloqueo es de la cuenta, no del navegador. Si llegas a 10 fallos seguidos, te avisamos por correo.\n• Aviso por correo si alguien entra desde un navegador que no reconocemos.\n• Correo de recuperación opcional, que solo se usa después de confirmarlo con un enlace. Cambiarlo o quitarlo te pide confirmación en pantalla.\n• Puedes ver tus sesiones abiertas y cerrarlas; al cambiar la contraseña se cierran las demás.\n• Un campo de contraseña con «ojito» para comprobar lo que escribes.\n• Las cuentas se crean solo por invitación, y quien declara no ser mayor de 18 años no puede registrarse.",
          en: "• Two-step verification with an authenticator app (with a QR code and recovery codes shown only once) or, if you are a regular user, with a single-use code emailed to you.\n• Attempt limit: after 5 wrong passwords in a row the account is blocked for a minute (then 5, 15 and 60 minutes), the screen shows a countdown and the block applies to the account, not the browser. If you reach 10 failures in a row, we email you.\n• Email notice if someone signs in from a browser we do not recognise.\n• Optional recovery email, used only after you confirm it with a link. Changing or removing it asks you to confirm on screen.\n• You can see your open sessions and close them; changing your password closes the others.\n• A password field with an “eye” button to check what you type.\n• Accounts are created by invitation only, and anyone who declares not to be 18 or older cannot sign up.",
        },
      },
      {
        titulo: { es: "Tus servidores y tu agente", en: "Your servers and your agent" },
        texto: {
          es: "• Las credenciales de tus servidores se guardan cifradas.\n• Cada agente u ordenador usa su propio token, que se muestra una sola vez y se revoca al instante; de él solo guardamos una huella.\n• Puedes elegir qué herramientas de cada servidor puede usar tu agente.\n• Hay un límite de peticiones por token y de la actividad del agente solo guardamos lo mínimo (qué herramienta, cuándo y con qué resultado), nunca los contenidos.\n• Aprobación humana: lo que propone tu agente queda pendiente hasta que lo apruebas; sin tu aprobación no sale nada.",
          en: "• Your servers’ credentials are stored encrypted.\n• Each agent or computer uses its own token, shown only once and revoked instantly; we keep only a fingerprint of it.\n• You choose which tools of each server your agent may use.\n• There is a request limit per token and of your agent’s activity we keep only the minimum (which tool, when and with what result), never the contents.\n• Human approval: what your agent proposes stays pending until you approve it; without your approval nothing goes out.",
        },
      },
      {
        titulo: { es: "Servidores externos", en: "External servers" },
        texto: {
          es: "• Solo se aceptan con direcciones públicas seguras (HTTPS); las direcciones internas o privadas se rechazan.\n• Antes de añadir uno ves un aviso y firmas una declaración de confianza, que queda registrada con un sello que impide alterarla.\n• Si un servidor externo cambia sus herramientas, tienes que volver a confirmarlo.\n• Puedes desconectarlos o borrarlos cuando quieras.",
          en: "• They are only accepted with secure public addresses (HTTPS); internal or private addresses are rejected.\n• Before adding one you see a notice and sign a trust declaration, recorded with a seal that prevents tampering.\n• If an external server changes its tools, you have to confirm it again.\n• You can disconnect or delete them whenever you want.",
        },
      },
      {
        titulo: { es: "Quién puede ver qué", en: "Who can see what" },
        texto: {
          es: "• Las pantallas de administración solo existen para quien tiene permiso: para los demás ni siquiera aparecen.\n• Los administradores delegados necesitan verificación en dos pasos, solo reciben los permisos que se les dan y esos permisos pueden caducar.\n• El titular puede consultar el registro de seguridad de una cuenta (intentos de entrar, cambios…) para atender tus peticiones, resolver dudas o investigar un incidente; cada consulta queda anotada. No ve el contenido de tus publicaciones ni tus credenciales.\n• Tú no recibes ese registro en tu descarga de datos, pero puedes pedirnos información sobre él.\n• Las medidas de moderación se aplican con revisión humana, se te explican y puedes responder con tu versión.",
          en: "• Administration screens only exist for those who have permission: for everyone else they do not even appear.\n• Delegated administrators need two-step verification, only get the permissions they are given, and those permissions can expire.\n• The owner can consult an account’s security log (sign-in attempts, changes…) to handle your requests, resolve questions or investigate an incident; every consultation is recorded. They cannot see the content of your posts or your credentials.\n• You do not receive that log in your data download, but you can ask us for information about it.\n• Moderation measures are applied with human review, are explained to you and you can reply with your side.",
        },
      },
      {
        titulo: { es: "Tus datos, bajo tu control", en: "Your data, under your control" },
        texto: {
          es: "• Puedes descargar tus datos (formato JSON) y ver tus permisos desde «Mi cuenta».\n• Puedes pedir el borrado de tu cuenta: tiene 14 días de gracia en los que puedes cancelarlo.\n• Si pasas 12 meses sin entrar, te avisamos con antelación antes de dar la cuenta de baja.\n• Los registros de seguridad y de actividad se conservan un tiempo limitado; los plazos concretos están en la política de privacidad.\n• Las preferencias de interfaz (tema e idioma) se guardan en tu navegador, no en nuestros servidores.",
          en: "• You can download your data (JSON format) and see your permissions from “My account”.\n• You can ask for your account to be deleted: it has a 14-day grace period in which you can cancel it.\n• If you go 12 months without signing in, we warn you in advance before closing the account.\n• Security and activity logs are kept for a limited time; the specific periods are in the privacy policy.\n• Interface preferences (theme and language) are stored in your browser, not on our servers.",
        },
      },
      {
        titulo: { es: "Cómo protegemos lo que alojamos", en: "How we protect what we host" },
        texto: {
          es: "• Todas las comunicaciones van cifradas.\n• Los servicios que alojamos están aislados y protegidos.\n• Las acciones importantes de tu cuenta quedan anotadas, sin guardar secretos.\n• Hay protección contra formularios falsos enviados desde otras páginas y límites de tamaño y de ritmo en las peticiones.\n• Los formularios de contacto y de denuncias se reciben en un servicio aparte, con reCAPTCHA, límites por dirección y entrega firmada al panel.\n• Los avisos y la vigilancia del servicio nos avisan si algo deja de responder.",
          en: "• All communications are encrypted.\n• The services we host are isolated and protected.\n• Important actions on your account are recorded, without storing secrets.\n• There is protection against forged forms sent from other pages, and limits on request size and rate.\n• The contact and reporting forms are received by a separate service, with reCAPTCHA, per-address limits and signed delivery to the panel.\n• Notices and service monitoring alert us if something stops responding.",
        },
      },
      {
        titulo: { es: "Lo que se está preparando", en: "What is being prepared" },
        texto: {
          es: "El acceso de administración ya está reforzado: solo se entra con una capa de acceso adicional y verificación en dos pasos. Estamos terminando las copias de seguridad cifradas, vigiladas desde fuera, y su ensayo de restauración. Mientras no estén en marcha y comprobadas no las damos por hechas: cuando lo estén, esta página lo dirá.",
          en: "Administration access is already hardened: it requires an additional access layer and two-step verification. We are finishing the encrypted backups, monitored from outside, and their restore test. Until they are running and checked we do not count them as done: when they are, this page will say so.",
        },
      },
      {
        titulo: { es: "Honestidad", en: "Honesty" },
        texto: {
          es: "Ningún sistema es infalible. Si hubiera un incidente que te afectara, lo comunicaríamos como exige la ley. El detalle de los datos, las bases legales y los plazos está en la [política de privacidad](/legal/privacidad) y en la [política de cookies](/legal/cookies). Si ves algo que no te parezca bien, escríbenos desde la página de [contacto](/contact).",
          en: "No system is infallible. If an incident affected you, we would report it as the law requires. The detail of the data, legal bases and periods is in the [privacy policy](/legal/privacidad) and the [cookie policy](/legal/cookies). If you see something that does not seem right, write to us from the [contact](/contact) page.",
        },
      },
    ],
  },
  {
    slug: "servidores-mcp",
    seccion: "servidores",
    recetas: ["servidores-mcp", "conectar-claude-code", "tokens-gateway"],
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
    seccion: "publicar",
    recetas: ["aprobar-publicaciones", "historial-papelera"],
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
    seccion: "cuenta",
    recetas: ["mi-cuenta", "preferencias"],
    titulo: { es: "Tu cuenta y su seguridad", en: "Your account and its security" },
    resumen: {
      es: "Cómo protegemos el acceso y qué puedes hacer tú para reforzarlo.",
      en: "How we protect access and what you can do to strengthen it.",
    },
    secciones: [
      {
        titulo: { es: "Lo que hacemos por defecto", en: "What we do by default" },
        texto: {
          es: "• Tu contraseña se guarda solo como una huella irreversible.\n• Los intentos de entrada están limitados: tras varios fallos seguidos la cuenta se bloquea un rato, la pantalla te dice cuánto falta y, si llegan a 10 fallos seguidos (bloqueo de 5 minutos), te avisamos por correo.\n• Si entras desde un navegador nuevo, te mandamos un aviso para que lo notes si no has sido tú.\n• Puedes ver tus sesiones abiertas y cerrarlas, y consultar la actividad reciente de tu cuenta.",
          en: "• Your password is stored only as an irreversible fingerprint.\n• Sign-in attempts are limited: after several failures in a row the account is blocked for a while, the screen tells you how long is left and, if they reach 10 failures in a row (a 5-minute block), we email you.\n• If you sign in from a new browser, we send you a notice so you can spot it if it was not you.\n• You can see your open sessions and close them, and check your account’s recent activity.",
        },
      },
      {
        titulo: { es: "Lo que puedes hacer tú", en: "What you can do" },
        texto: {
          es: "• Activar la verificación en dos pasos (con aplicación, recomendado, o con un código por correo) y, con la aplicación, guardar los códigos de recuperación.\n• Añadir un correo de recuperación (opcional), confirmado con un enlace.\n• Elegir tu nombre de usuario y tu avatar (tu nombre completo solo lo ve moderación).\n• Elegir qué sesiones se cierran al cambiar la contraseña y, si quieres, cerrar la sesión sola tras un rato sin actividad.\n• Elegir el idioma de las notificaciones.\n• Usar el ojito de los campos de contraseña para comprobar lo que escribes.\nEl paso a paso está en el tutorial [Seguridad de mi cuenta](/aprender/mi-cuenta).",
          en: "• Turn on two-step verification (with an app, recommended, or with a code by email) and, with the app, keep the recovery codes.\n• Add a recovery email (optional), confirmed with a link.\n• Choose your username and avatar (your full name is seen only by moderation).\n• Choose which sessions close when you change your password and, if you want, sign out automatically after a while without activity.\n• Choose the language of notifications.\n• Use the eye icon on password fields to check what you type.\nThe step-by-step is in the tutorial [My account security](/aprender/mi-cuenta).",
        },
      },
    ],
  },
  {
    slug: "copias-y-continuidad",
    seccion: "seguridad",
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
    slug: "aprobar-y-publicar",
    seccion: "publicar",
    recetas: ["aprobar-publicaciones", "historial-papelera"],
    titulo: { es: "Del borrador a la publicación", en: "From draft to post" },
    resumen: {
      es: "El camino que sigue una publicación y por qué nada sale sin tu aprobación.",
      en: "The path a post follows and why nothing goes out without your approval.",
    },
    secciones: [
      {
        titulo: { es: "El camino", en: "The path" },
        texto: {
          es: "Tu agente propone una publicación y llega a la bandeja como «Pendiente de aprobación». Tú la revisas, puedes corregirla y la apruebas o la rechazas. Solo las aprobadas pasan a la cola y se publican a su hora.",
          en: "Your agent proposes a post and it arrives in the inbox as “Pending approval”. You review it, can fix it, and approve or reject it. Only approved ones go to the queue and are published at their time.",
        },
      },
      {
        titulo: {
          es: "Por qué nada sale sin tu aprobación",
          en: "Why nothing goes out without your approval",
        },
        texto: {
          es: "Es una regla del sistema, no una opción del agente: el agente puede proponer, pero la decisión es tuya. Si te equivocas, mientras siga en cola puedes devolverla a pendiente; si la rechazas, el motivo queda para que el agente corrija su propuesta.",
          en: "It is a rule of the system, not an option for the agent: the agent can propose, but the decision is yours. If you make a mistake, while it is still queued you can send it back to pending; if you reject it, the reason is kept so the agent can fix its proposal.",
        },
      },
      {
        titulo: { es: "Si algo falla", en: "If something fails" },
        texto: {
          es: "Las publicaciones que dan error al publicarse quedan recogidas con su motivo, y lo que envías a la papelera se puede restaurar durante un tiempo. Lo que Instagram exige está en [Publicar en Instagram](/docs/instagram).",
          en: "Posts that error when publishing are kept with their reason, and what you send to the trash can be restored for a while. What Instagram requires is in [Publishing on Instagram](/docs/instagram).",
        },
      },
    ],
  },
  {
    slug: "servidor-caido",
    seccion: "servidores",
    recetas: ["servidor-caido"],
    titulo: { es: "Si un servidor deja de responder", en: "If a server stops responding" },
    resumen: {
      es: "Qué muestra el panel, cuándo te avisamos por correo y qué puedes revisar.",
      en: "What the panel shows, when we email you and what you can check.",
    },
    secciones: [
      {
        titulo: { es: "Qué ves en el panel", en: "What you see in the panel" },
        texto: {
          es: "Cuando un servidor no responde, el panel lo marca como «sin respuesta» y, junto a su estado, aparece una columna «Alerta» con un botón amarillo «¿Qué hacer?» solo en la fila de ese servidor. Al pulsarlo se abre el aviso en el buzón de la campana, con todo explicado.",
          en: "When a server does not respond, the panel marks it as “not responding” and, next to its status, an “Alert” column appears with a yellow “What to do?” button only on that server’s row. Pressing it opens the notice in the bell’s inbox, with everything explained.",
        },
      },
      {
        titulo: {
          es: "Menos de 1 hora: no hay de qué preocuparse",
          en: "Under 1 hour: nothing to worry about",
        },
        texto: {
          es: "Un reinicio o un corte breve se arregla solo. Si el servidor vuelve antes de 1 hora, el panel retoma lo que estaba pendiente y se atiende igualmente. En ese caso no te enviamos ningún correo y no hace falta que escribas al soporte.",
          en: "A restart or a brief outage fixes itself. If the server comes back within 1 hour, the panel picks up whatever was pending and it is handled anyway. In that case we do not email you and there is no need to contact support.",
        },
      },
      {
        titulo: { es: "Más de 1 hora: te avisamos", en: "Over 1 hour: we let you know" },
        texto: {
          es: "Pasada 1 hora seguida sin respuesta te enviamos un correo con las acciones que conviene revisar. Es un interruptor de «Ajustes → Preferencias → Avisos» que puedes encender o apagar, y puedes elegir de qué servidores quieres el aviso (por defecto, todos; así no te escribimos por uno que te da igual); el aviso del buzón te recuerda dónde cambiarlo.\n\nLas publicaciones cuya hora pasó hace más de 60 minutos antes de que el servidor vuelva no se publican: cuando vuelva, puedes proponerlas de nuevo.",
          en: "After 1 hour in a row without a response we email you the actions worth checking. It is a switch in “Settings → Preferences → Notices” that you can turn on or off, and you can choose which servers you want the notice for (all by default, so we do not email you about one you do not care about); the notice in the inbox reminds you where to change it.\n\nPosts whose time passed more than 60 minutes before the server comes back are not published: once it is back, you can propose them again.",
        },
      },
      {
        titulo: { es: "Qué conviene revisar", en: "What is worth checking" },
        texto: {
          es: "• Si el servidor es tuyo: que esté encendido y con conexión a internet (por ejemplo, un ordenador que se haya reiniciado o suspendido).\n• Si es de un tercero: si su proveedor ha comunicado alguna incidencia.\n• En el panel: el estado actual del servidor y lo que tienes programado para las próximas horas.\n\nSi es un servidor de la plataforma, lo revisamos nosotros.",
          en: "• If the server is your own: that it is switched on and online (for example, a computer that restarted or went to sleep).\n• If it belongs to a third party: whether its provider has reported an incident.\n• In the panel: the server’s current status and what you have scheduled for the next few hours.\n\nIf it is a platform server, we look into it ourselves.",
        },
      },
      {
        titulo: { es: "Por qué esperamos 1 hora", en: "Why we wait 1 hour" },
        texto: {
          es: "Es el margen con el que el panel todavía publica lo que quedó pendiente. Avisar antes sería avisarte de caídas que se arreglan solas y que no requieren ninguna acción por tu parte.",
          en: "It is the margin within which the panel still publishes whatever was left pending. Warning you sooner would mean warning you about outages that fix themselves and need no action from you.",
        },
      },
    ],
  },
  {
    slug: "agentes-y-tokens",
    seccion: "servidores",
    recetas: ["conectar-claude-code", "tokens-gateway"],
    titulo: { es: "Agentes y tokens de gateway", en: "Agents and gateway tokens" },
    resumen: {
      es: "Cómo se conecta tu agente y qué es la «llave» que usa.",
      en: "How your agent connects and what the “key” it uses is.",
    },
    secciones: [
      {
        titulo: { es: "Cómo se conecta un agente", en: "How an agent connects" },
        texto: {
          es: "Tu agente (Claude Code, Codex…) usa su propia cuenta: JHesclusa nunca te pide ni guarda claves de Anthropic ni de OpenAI. Lo único que le das es un token de gateway, que le permite hablar con tus servidores a través del panel; el asistente «Conecta a tu agente» lo crea solo para el servidor elegido y lo muestra una vez. ChatGPT usa otra vía (OAuth): apruebas el acceso en una pantalla de JHesclusa, eliges si solo puede leer o también proponer, y puedes quitarlo cuando quieras.",
          en: "Your agent (Claude Code, Codex…) uses its own account: JHesclusa never asks for or stores Anthropic or OpenAI keys. The only thing you give it is a gateway token, which lets it talk to your servers through the panel; the “Connect your agent” assistant creates it just for the chosen server and shows it once. ChatGPT uses another route (OAuth): you approve access on a JHesclusa screen, choose whether it can only read or also propose, and can remove it whenever you like.",
        },
      },
      {
        titulo: { es: "El token", en: "The token" },
        texto: {
          es: "Se muestra completo una sola vez y de él solo se guarda una huella, así que si lo pierdes no se recupera: lo revocas y creas otro. Revocar lo desactiva al instante. Conviene un token distinto por cada ordenador o agente.",
          en: "It is shown in full only once and only a fingerprint of it is stored, so if you lose it, it cannot be recovered: you revoke it and create another. Revoking disables it immediately. A different token for each computer or agent is best.",
        },
      },
    ],
  },
  {
    slug: "limites-y-errores",
    seccion: "referencia",
    titulo: { es: "Límites y errores frecuentes", en: "Limits and common errors" },
    resumen: {
      es: "Lo que suele sorprender y qué hacer en cada caso.",
      en: "What tends to surprise people and what to do in each case.",
    },
    desplegable: true,
    secciones: [
      {
        titulo: {
          es: "Mi cuenta se ha bloqueado un rato",
          en: "My account got blocked for a while",
        },
        texto: {
          es: "Tras varios intentos de entrada fallidos seguidos, la cuenta se bloquea temporalmente y la pantalla te dice cuánto falta. Espera a que pase o usa la recuperación. Más en [Tu cuenta y su seguridad](/docs/tu-cuenta).",
          en: "After several failed sign-in attempts in a row, the account is blocked temporarily and the screen tells you how long is left. Wait for it to pass or use recovery. More in [Your account and its security](/docs/tu-cuenta).",
        },
      },
      {
        titulo: { es: "He perdido el token de mi agente", en: "I lost my agent’s token" },
        texto: {
          es: "No se puede recuperar, porque solo se guarda una huella. Revócalo y crea otro. Ver [Agentes y tokens de gateway](/docs/agentes-y-tokens).",
          en: "It cannot be recovered, because only a fingerprint is stored. Revoke it and create another. See [Agents and gateway tokens](/docs/agentes-y-tokens).",
        },
      },
      {
        titulo: {
          es: "El panel no me deja aprobar una publicación",
          en: "The panel won’t let me approve a post",
        },
        texto: {
          es: "Instagram solo acepta contenido que cumple sus requisitos técnicos, y el panel te dice qué falta. Ver [Publicar en Instagram](/docs/instagram).",
          en: "Instagram only accepts content that meets its technical requirements, and the panel tells you what is missing. See [Publishing on Instagram](/docs/instagram).",
        },
      },
      {
        titulo: {
          es: "Una publicación ha dado error al publicarse",
          en: "A post errored when publishing",
        },
        texto: {
          es: "Queda recogida con su motivo. Revisa el motivo, corrige lo que haga falta y vuelve a aprobarla. Ver [Del borrador a la publicación](/docs/aprobar-y-publicar).",
          en: "It is kept with its reason. Check the reason, fix what is needed and approve it again. See [From draft to post](/docs/aprobar-y-publicar).",
        },
      },
    ],
  },
  {
    slug: "glosario",
    seccion: "referencia",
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

/** Identifiers of the Help articles offered as public tutorials. */
export const TUTORIALES_PUBLICOS: readonly string[] = [
  "conectar-claude-code",
  "datos-de-cada-servicio",
  "datos-instagram",
  "datos-telegram",
  "datos-ntfy",
  "datos-correo",
  "datos-webhook",
  "datos-api",
  "tokens-gateway",
  "aprobar-publicaciones",
  "servidores-mcp",
  "servidor-caido",
  "historial-papelera",
  "preferencias",
  "servidor-multiuso",
  "mi-cuenta",
];

export function t2(texto: TextoDoble, idioma: Idioma): string {
  return texto[idioma];
}
