/**
 * Articles of the application's HELP ("Help" screen, with search).
 *
 * Rules for writing them (to avoid redundancy):
 *  - A single source of truth: what a screen already explains well enough (e.g. the "Back to
 *    pending" button) is not repeated in a notice on that screen; help explains the "why" and the
 *    "how to do it step by step". If a screen needs a hint, it links here.
 *  - The "Connect Claude Code" command lives ONLY in "Tokens and connection" (it is what gets copied); here
 *    it is explained how the token works and how it is managed.
 *  - Administration articles carry `requiere`: whoever lacks the permission does NOT see them (nor
 *    knows they exist), just like the menu.
 *  - Each article has `palabras` (in both languages) so search finds it with other
 *    words: "claude", "token", "password"…
 */
import type { Requisito } from "@/lib/permisos";

export interface TextoDoble {
  es: string;
  en: string;
}

export interface ArticuloAyuda {
  id: string;
  titulo: TextoDoble;
  /** Short phrase that appears under the title in the list. */
  resumen: TextoDoble;
  /** Paragraphs of the article (each element is a paragraph). */
  cuerpo: { es: string[]; en: string[] };
  /** Extra keywords for search (searched in Spanish and English). */
  palabras: string;
  /** Link to the screen it talks about. */
  enlace?: { ruta: string; texto: TextoDoble };
  /** If it is administration, what is needed to see it. */
  requiere?: Requisito;
}

export const ARTICULOS_AYUDA: readonly ArticuloAyuda[] = [
  {
    id: "conectar-claude-code",
    titulo: {
      es: "Conectar tu agente (Claude Code y Codex)",
      en: "Connect your agent (Claude Code and Codex)",
    },
    resumen: {
      es: "Cómo conectar tu agente para que use tus servidores a través de JHesclusa, paso a paso.",
      en: "How to connect your agent so it uses your servers through JHesclusa, step by step.",
    },
    cuerpo: {
      es: [
        "Tu agente se conecta a JHesclusa con SU PROPIA cuenta (Claude Code con la de Anthropic, Codex con la de OpenAI): JHesclusa nunca te pide ni guarda esas credenciales. Lo único que le das es un token de gateway, que le permite hablar con tus servidores a través del panel.",
        "1) En «Ajustes → Tokens y conexión», en la tarjeta «Conecta a tu agente», elige el servidor al que quieres conectarlo y tu agente (Claude Code o Codex; ChatGPT aparece cuando esa vía está activada para ti; el resto figura como «Disponible próximamente»). 2) Para Claude Code o Codex, elige tu sistema operativo (Linux, macOS, Windows con PowerShell, o Windows con Git Bash/WSL) y el tipo de comando: «Sencillo» o «Con secretos ocultos» (la terminal te pide el token y no se ve en pantalla ni queda en el historial). 3) Pulsa «Crear token y generar mi comando»: se crea un token solo para ese servidor y se muestra UNA vez, con los comandos ya rellenos. 4) Copia el comando y ejecútalo en tu terminal; en Claude Code escribe /mcp para comprobar que aparece conectado.",
        "La ventana de conexión detecta cuándo tu agente se conecta por primera vez y te muestra «¡Conectado!». Mientras no lo haga puedes pulsar «Cancelar» (revoca el token que acabas de crear) y, si finalizas antes de conectar, te pedimos confirmación. Por seguridad, el token desaparece de la vista a los 10 minutos y no se puede volver a ver.",
        "Codex es especial: no recibe el token escrito en el comando, sino en una variable de la terminal (JHESCLUSA_TOKEN); el asistente te da los pasos. Si Codex ya estaba abierto, ciérralo y ábrelo de nuevo desde la terminal donde pusiste la variable.",
        "JHesclusa solo guarda una huella del token (nunca el token entero): si lo pierdes, no se puede recuperar; revócalo y crea otro. Si sospechas que alguien lo tiene, revócalo en «Ajustes → Tokens y conexión»: deja de valer al instante. Usa un token distinto por cada ordenador o agente.",
        "ChatGPT usa otra vía (OAuth): en lugar de un token pegas la dirección de tu servidor en ChatGPT (web) y apruebas el acceso en una pantalla de JHesclusa, donde ves las herramientas de ESE servidor y eliges si solo puede leer o también proponer; «No permitir» te devuelve a ChatGPT con un aviso de acceso denegado. Hace falta un plan de ChatGPT que permita servidores MCP (Free y Go no; desde Plus, según OpenAI). Está activado y probado con una cuenta Plus. Las conexiones aparecen en «Conexiones de agentes»: puedes revocarlas y, ya revocadas, borrarlas de la lista; volver a conectar la misma aplicación siempre es posible.",
        "Consejo: ¿vas a usar Instagram, avisos al móvil, correo u otros servicios? Antes de conectarlos, mira [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "Your agent connects to JHesclusa with ITS OWN account (Claude Code with Anthropic’s, Codex with OpenAI’s): JHesclusa never asks for or stores those credentials. The only thing you give it is a gateway token, which lets it talk to your servers through the panel.",
        "1) In “Settings → Tokens & connection”, on the “Connect your agent” card, choose the server you want to connect it to and your agent (Claude Code or Codex; ChatGPT appears when that route is enabled for you; the rest are listed as “Coming soon”). 2) For Claude Code or Codex, pick your operating system (Linux, macOS, Windows with PowerShell, or Windows with Git Bash/WSL) and the command type: “Simple” or “With hidden secrets” (the terminal asks for the token and it is not shown on screen or kept in the history). 3) Press “Create token and generate my command”: a token is created just for that server and shown ONCE, with the commands already filled in. 4) Copy the command and run it in your terminal; in Claude Code type /mcp to check it shows as connected.",
        "The connection window detects when your agent connects for the first time and shows “Connected!”. Until then you can press “Cancel” (it revokes the token you just created) and, if you finish before connecting, we ask you to confirm. For safety, the token disappears from view after 10 minutes and cannot be shown again.",
        "Codex is special: it does not get the token written in the command but in a terminal variable (JHESCLUSA_TOKEN); the assistant gives you the steps. If Codex was already open, close it and open it again from the terminal where you set the variable.",
        "JHesclusa only stores a fingerprint of the token (never the whole token): if you lose it, it cannot be recovered; revoke it and create another one. If you suspect someone has it, revoke it in “Settings → Tokens & connection”: it stops working immediately. Use a different token for each computer or agent.",
        "ChatGPT uses another route (OAuth): instead of a token you paste your server’s address into ChatGPT (web) and approve access on a JHesclusa screen, where you see the tools of THAT server and choose whether it can only read or also propose; “Don’t allow” takes you back to ChatGPT with an access-denied notice. You need a ChatGPT plan that allows MCP servers (not Free or Go; from Plus up, according to OpenAI). It is switched on and tested with a Plus account. Connections appear under “Agent connections”: you can revoke them and, once revoked, delete them from the list; reconnecting the same app is always possible.",
        "Tip: will you use Instagram, phone notices, email or other services? Before connecting them, see [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "claude code codex chatgpt openai terminal comando mcp agente conectar conexión anthropic clave command connect agent oauth cancelar token",
    enlace: {
      ruta: "/settings/tokens",
      texto: { es: "Ir a «Tokens y conexión»", en: "Go to “Tokens & connection”" },
    },
  },
  {
    id: "tokens-gateway",
    titulo: { es: "Tokens de gateway", en: "Gateway tokens" },
    resumen: {
      es: "Qué son, por qué se ven una sola vez y cómo revocarlos.",
      en: "What they are, why they are shown only once and how to revoke them.",
    },
    cuerpo: {
      es: [
        "Un token de gateway es la «llave» que usa tu agente para entrar en tus servidores a través de JHesclusa. Trátalo como una contraseña: no lo compartas ni lo pegues en sitios públicos.",
        "Al crearlo se muestra completo una sola vez. Después solo verás su nombre, su alcance, cuándo se usó por última vez y su estado. Si lo pierdes, revócalo y crea otro.",
        "Revocar un token lo desactiva al instante; el agente que lo usaba dejará de poder conectarse hasta que le des uno nuevo.",
      ],
      en: [
        "A gateway token is the “key” your agent uses to get into your servers through JHesclusa. Treat it like a password: do not share it or paste it in public places.",
        "When you create it, it is shown in full only once. Afterwards you only see its name, scope, last use and status. If you lose it, revoke it and create another one.",
        "Revoking a token disables it immediately; the agent using it will not be able to connect until you give it a new one.",
      ],
    },
    palabras: "token clave llave secreto revocar crear gateway acceso secret key revoke create",
    enlace: {
      ruta: "/settings/tokens",
      texto: { es: "Ir a «Tokens y conexión»", en: "Go to “Tokens & connection”" },
    },
  },
  {
    id: "aprobar-publicaciones",
    titulo: { es: "Aprobar o rechazar publicaciones", en: "Approve or reject posts" },
    resumen: {
      es: "Nada se publica en Instagram sin que tú lo apruebes.",
      en: "Nothing is published on Instagram unless you approve it.",
    },
    cuerpo: {
      es: [
        "Lo que propone tu agente llega a la bandeja como «Pendiente de aprobación». Puedes corregir el texto, el texto alternativo y la fecha, y ver cómo quedará la publicación.",
        "«Aprobar» la pasa a la cola: se publicará a su hora. «Aprobar y publicar ya» la publica en el siguiente ciclo (unos 15 segundos). Si ya está en la cola y no quieres esperar, «Publicar ya» la publica igual (pide confirmación). «Rechazar» pide un motivo, que tu agente podrá leer para corregir su propuesta. En «Rechazadas» (también las que caducaron sin aprobarse) puedes reprogramarlas con una fecha nueva en un solo paso. «Fallidas» recoge las que dieron error al publicarse: comprueba en Instagram que no salieron y usa «Reintentar» para devolverlas a «Pendientes».",
        "Si otra persona o el agente cambia la publicación mientras la editas, el panel te avisa sin borrar lo que has escrito.",
        "¿Te has equivocado al aprobar? Mientras siga en cola puedes devolverla a «Pendiente de aprobación» con el botón de la propia publicación. Cuando ya se está publicando, no se puede deshacer.",
      ],
      en: [
        "What your agent proposes arrives in the inbox as “Pending approval”. You can fix the text, the alt text and the date, and see how the post will look.",
        "“Approve” puts it in the queue: it will be published at its time. “Approve and publish now” publishes it in the next cycle (about 15 seconds). “Reject” asks for a reason, which your agent can read to fix its proposal.",
        "If someone else or the agent changes the post while you are editing it, the panel warns you without deleting what you typed.",
        "Made a mistake approving? While it is still queued you can move it back to “Pending approval” with the button on the post itself. Once it is being published, it cannot be undone.",
      ],
    },
    palabras:
      "bandeja inbox aprobar rechazar publicar cola pendiente deshacer volver instagram editar fecha approve reject queue undo",
    enlace: { ruta: "/inbox", texto: { es: "Ir a la bandeja", en: "Go to the inbox" } },
  },
  {
    id: "historial-papelera",
    titulo: { es: "Historial y papelera", en: "History and trash" },
    resumen: {
      es: "Consulta lo publicado y recupera lo que enviaste a la papelera por error.",
      en: "See what has been published and recover what you sent to the trash by mistake.",
    },
    cuerpo: {
      es: [
        "El «Historial» muestra todas tus publicaciones con su estado, su fecha y, si hace falta, el motivo (por ejemplo, por qué se rechazó una o qué error dio al publicarse). Puedes filtrarlas por servidor.",
        "1) En la bandeja, abre una publicación y pulsa «Enviar a la papelera»: sale de la bandeja y no se publicará. 2) Abre la pestaña «Papelera» de la bandeja para verla. 3) Pulsa «Restaurar» y vuelve como «Pendiente de aprobación»: tendrás que aprobarla otra vez.",
        "La papelera no guarda las cosas para siempre: lo que lleve más tiempo del que elijas se elimina de forma automática (por defecto, 30 días). Lo cambias en «Ajustes → Preferencias».",
        "Eliminar para siempre y vaciar la papelera no se pueden deshacer, así que siempre piden confirmación.",
      ],
      en: [
        "“History” shows all your posts with their status, date and, when needed, the reason (for example, why one was rejected or what error it gave when publishing). You can filter them by server.",
        "1) In the inbox, open a post and press “Send to trash”: it leaves the inbox and will not be published. 2) Open the inbox’s “Trash” tab to see it. 3) Press “Restore” and it comes back as “Pending approval”: you will have to approve it again.",
        "The trash does not keep things forever: whatever has been there longer than the period you choose is deleted automatically (30 days by default). You change it in “Settings → Preferences”.",
        "Deleting forever and emptying the trash cannot be undone, so they always ask for confirmation.",
      ],
    },
    palabras:
      "historial papelera restaurar recuperar eliminar borrar publicaciones estado history trash restore recover delete",
    enlace: { ruta: "/history", texto: { es: "Ir al historial", en: "Go to history" } },
  },
  {
    id: "preferencias",
    titulo: { es: "Idioma, tema y preferencias", en: "Language, theme and preferences" },
    resumen: {
      es: "Idioma, tema, accesibilidad, zona horaria, avisos, pausa general, bandeja y tokens por defecto.",
      en: "Language, theme, accessibility, time zone, notices, general pause, inbox and token defaults.",
    },
    cuerpo: {
      es: [
        "JHesclusa está en español e inglés y tiene tema claro y oscuro (o el del sistema). Puedes cambiarlos cuando quieras desde la cabecera o desde «Ajustes → Preferencias»; se acuerda de tu elección en ese navegador.",
        "En «Ajustes → Preferencias» también eliges el idioma de los correos que te enviamos (recuperar la contraseña, avisos de seguridad…), cuándo quieres que te pida confirmación antes de ciertas acciones y cuántos días se conservan las publicaciones en la papelera.",
        "Más preferencias, cada una en su tarjeta: la zona horaria y el formato de hora (24 h o 12 h) con los que ves las fechas; qué avisos del buzón quieres recibir y si quieres un correo cuando un servidor tuyo se cae o cuando falla una publicación; la pausa general («modo vacaciones»), que impide aprobar nada nuevo hasta la fecha que pongas; el cierre de sesión por inactividad (nunca, 15 minutos, 1 hora u 8 horas); la bandeja de aprobación (orden, pestaña con la que se abre y servidor favorito); los valores por defecto de caducidad al crear tokens; y el aspecto y la accesibilidad (menos animaciones, contraste alto, texto grande, densidad). El aspecto elegido te sigue a cualquier dispositivo.",
        "La aplicación está pensada para usarse con teclado y lector de pantalla (pauta WCAG 2.2 AA).",
      ],
      en: [
        "JHesclusa is available in Spanish and English and has light and dark themes (or your system’s). You can change them whenever you like from the header or from “Settings → Preferences”; your choice is remembered in that browser.",
        "In “Settings → Preferences” you also choose the language of the emails we send you (password recovery, security notices…), when you want to be asked for confirmation before certain actions, and how many days posts are kept in the trash.",
        "More preferences, each in its own card: the time zone and time format (24 h or 12 h) you see dates in; which inbox notices you want and whether you want an email when one of your servers goes down or a post fails; the general pause (“holiday mode”), which stops anything new from being approved until the date you set; sign-out after inactivity (never, 15 minutes, 1 hour or 8 hours); the approval inbox (order, the tab it opens on and a favourite server); the default expiry when creating tokens; and appearance and accessibility (less motion, high contrast, large text, density). The appearance you choose follows you to any device.",
        "The application is designed to work with a keyboard and a screen reader (WCAG 2.2 AA).",
      ],
    },
    palabras:
      "idioma tema oscuro claro preferencias ajustes accesibilidad teclado lector pantalla confirmaciones language theme dark light preferences settings accessibility keyboard screen reader",
    enlace: {
      ruta: "/settings/preferences",
      texto: { es: "Ir a «Preferencias»", en: "Go to “Preferences”" },
    },
  },
  {
    id: "servidor-caido",
    titulo: { es: "Si un servidor no responde", en: "If a server does not respond" },
    resumen: {
      es: "Qué muestra el panel, cuándo te avisamos por correo y qué puedes revisar.",
      en: "What the panel shows, when we email you and what you can check.",
    },
    cuerpo: {
      es: [
        "Cuando un servidor no responde, el panel lo marca como «sin respuesta» y aparece una columna «Alerta» con un botón amarillo «¿Qué hacer?» en su fila; al pulsarlo se abre el buzón de avisos (la campana), donde está todo explicado.",
        "Si vuelve antes de 1 hora, no hay de qué preocuparse: el panel retoma lo que estaba pendiente y se atiende igualmente. No recibes correo ni hace falta que escribas al soporte.",
        "Si pasa de 1 hora, te enviamos un correo con las acciones que conviene revisar, siempre que tengas activado ese aviso en «Ajustes → Preferencias → Avisos». Las publicaciones cuya hora pasó hace más de 60 minutos antes de que vuelva no salen: podrás proponerlas de nuevo.",
        "Qué revisar: que el servidor esté encendido y con conexión a internet (si es tuyo), si su proveedor tiene alguna incidencia (si es de un tercero) y, en el panel, su estado y lo que tienes programado. Los servidores de la plataforma los revisamos nosotros.",
      ],
      en: [
        "When a server does not respond, the panel marks it as “not responding” and an “Alert” column appears with a yellow “What to do?” button on its row; pressing it opens the notices inbox (the bell), where everything is explained.",
        "If it comes back within 1 hour, there is nothing to worry about: the panel picks up whatever was pending and it is handled anyway. You get no email and there is no need to contact support.",
        "If it goes past 1 hour, we email you the actions worth checking, as long as you have that notice turned on in “Settings → Preferences → Notices”. Posts whose time passed more than 60 minutes before it comes back do not go out: you will be able to propose them again.",
        "What to check: that the server is switched on and online (if it is yours), whether its provider reports an incident (if it belongs to a third party) and, in the panel, its status and what you have scheduled. Platform servers are looked into by us.",
      ],
    },
    palabras:
      "servidor caido no responde sin respuesta caída aviso correo una hora 60 minutos publicaciones pendientes server down not responding outage notice email one hour pending posts",
    enlace: {
      ruta: "/settings/preferences#avisos",
      texto: { es: "Ir a «Preferencias → Avisos»", en: "Go to “Preferences → Notices”" },
    },
  },
  {
    id: "varios-servidores",
    titulo: {
      es: "Varios servidores de la misma categoría",
      en: "Several servers in the same category",
    },
    resumen: {
      es: "El menú tiene una sección por categoría y arriba eliges con qué servidor trabajas.",
      en: "The menu has one section per category and at the top you choose which server to work with.",
    },
    cuerpo: {
      es: [
        "Cada servidor MCP conectado pertenece a una categoría (redes sociales, correo, notas…). El menú lateral muestra una sección por cada categoría que tenga al menos un servidor conectado; «Redes sociales» es la de Instagram.",
        "Se trabaja con un servidor a la vez. Si la categoría tiene uno solo, verás su nombre arriba. Si tiene varios, verás un desplegable «Servidor» con los pendientes de cada uno (y «sin conexión» si alguno no responde). El panel recuerda en este navegador cuál elegiste.",
        "Para cambiar la categoría de un servidor, abre su página en «Mis servidores MCP» → «Ajustes».",
      ],
      en: [
        "Each connected MCP server belongs to a category (social media, email, notes…). The side menu shows one section for each category that has at least one connected server; “Social media” is the Instagram one.",
        "You work with one server at a time. If the category has just one, you will see its name at the top. If it has several, you will see a “Server” drop-down with the pending items of each (and “offline” if one does not respond). The panel remembers in this browser which one you chose.",
        "To change a server’s category, open its page under “My MCP servers” → “Settings”.",
      ],
    },
    palabras:
      "servidor servidores categoria seccion selector desplegable redes sociales correo notas menu server category section selector dropdown",
    enlace: {
      ruta: "/servers",
      texto: { es: "Ir a Mis servidores MCP", en: "Go to My MCP servers" },
    },
  },
  {
    id: "servidores-mcp",
    titulo: {
      es: "Servidores MCP y la declaración de confianza",
      en: "MCP servers and the trust declaration",
    },
    resumen: {
      es: "Cómo añadir un servidor externo y qué firmas al hacerlo.",
      en: "How to add an external server and what you sign when you do.",
    },
    cuerpo: {
      es: [
        "En «Mis servidores MCP» ves tus servidores y su estado. «Explorar» muestra las herramientas que ofrece cada uno (puedes abrir varios a la vez y cerrarlos cuando quieras) y «Ver esquema» enseña qué datos acepta cada herramienta.",
        "Los servidores de la plataforma los opera JHesclusa. Un servidor EXTERNO lo opera un tercero: no lo hemos revisado ni lo avalamos. Por eso, antes de añadirlo, se te muestra un aviso y debes marcar la casilla de confianza con la dirección exacta y confirmar con tu contraseña. Guardamos esa declaración como constancia.",
        "Solo se admiten nombres de dominio públicos con HTTPS (puertos 443 u 8443): las direcciones IP, los nombres internos y las que no usan HTTPS se rechazan por seguridad. Para añadir uno necesitas tener activada la verificación en dos pasos y confirmar tu contraseña; puedes tener hasta 5 servidores externos.",
        "Al guardarlo se comprueba que responde como servidor MCP y se anotan sus herramientas: solo esas quedan permitidas. Si más adelante añade, quita o cambia herramientas, el servidor se marca «Reconfirmar» y NO se puede usar (tampoco desde tu agente) hasta que veas qué cambió y firmes de nuevo; las herramientas nuevas quedan bloqueadas hasta que las actives tú.",
        "El titular de JHesclusa puede desactivar un servidor externo para todos o bloquear un dominio entero si recibe avisos de abuso: el servidor deja de usarse al instante (tampoco desde tu agente), pero puedes quitarlo. En «Ajustes → Privacidad y datos» ves todas tus declaraciones (altas y reconfirmaciones) y puedes exportar el registro completo. Es un registro que no se puede borrar ni modificar: si quitas un servidor, su declaración queda marcada como revocada.",
      ],
      en: [
        "In “My MCP servers” you see your servers and their status. “Explore” shows the tools each one offers (you can open several at once and close them whenever you like) and “View schema” shows what data each tool accepts.",
        "Platform servers are operated by JHesclusa. An EXTERNAL server is operated by a third party: we have not reviewed it and do not endorse it. That is why, before adding it, you see a notice and must tick the trust box with the exact address and confirm with your password. We keep that declaration as a record.",
        "Only public domain names over HTTPS are accepted (ports 443 or 8443): IP addresses, internal names and addresses without HTTPS are rejected for safety. To add one you need two-step verification turned on and must confirm your password; you can have up to 5 external servers.",
        "When you save it we check that it answers as an MCP server and note its tools: only those are allowed. If it later adds, removes or changes tools, the server is marked “Reconfirm” and CANNOT be used (not even from your agent) until you see what changed and sign again; new tools stay blocked until you enable them.",
        "The owner of JHesclusa can disable an external server for everyone, or block a whole domain, if abuse is reported: the server stops being used immediately (not even from your agent), but you can still remove it. In “Settings → Privacy & data” you see all your declarations (additions and reconfirmations) and can export the whole record. It cannot be deleted or edited: if you remove a server, its declaration is marked as revoked.",
      ],
    },
    palabras:
      "servidor externo declaración confianza https ssrf herramientas esquema explorar añadir server external trust tools schema add",
    enlace: {
      ruta: "/servers",
      texto: { es: "Ir a «Mis servidores MCP»", en: "Go to “My MCP servers”" },
    },
  },
  {
    id: "servidor-multiuso",
    titulo: { es: "Servidor multiuso configurable", en: "Configurable multi-purpose server" },
    resumen: {
      es: "Un servidor de la plataforma que configuras por módulos, sin programar.",
      en: "A platform server you set up by modules, with no coding.",
    },
    cuerpo: {
      es: [
        "Desde el «Catálogo MCP» puedes configurar el servidor multiuso: eliges los módulos que necesitas (Instagram, webhook saliente, consulta a una API, notas y recordatorios) y tu agente solo verá las herramientas de los módulos que actives.",
        "Los datos secretos (tokens, claves) se guardan cifrados, solo se usan para tus llamadas y nunca se mezclan con los de otras personas. Al escribirlos se ocultan; el botón «Ver» los muestra unos segundos para que compruebes que los has pegado bien.",
        "¿No sabes de dónde sacar los datos que te pide cada módulo (la clave de Instagram, el código del bot de Telegram…)? Empieza por la guía [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio): te lleva paso a paso, también si no tienes experiencia técnica.",
      ],
      en: [
        "From the “MCP catalog” you can configure the multi-purpose server: choose the modules you need (Instagram, outgoing webhook, API lookup, notes and reminders) and your agent will only see the tools of the modules you turn on.",
        "Secret data (tokens, keys) is stored encrypted, used only for your calls and never mixed with other people’s. While you type them they are hidden; the “Show” button reveals them for a few seconds so you can check you pasted them correctly.",
        "Not sure where to get the details each module asks for (the Instagram key, the Telegram bot code…)? Start with the guide [Where to get the details for each service](/aprender/datos-de-cada-servicio): it walks you through step by step, even with no technical experience.",
      ],
    },
    palabras:
      "catálogo multiuso módulos webhook api notas instagram configurar secreto catalog modules notes configure secret",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-de-cada-servicio",
    titulo: {
      es: "De dónde saco los datos de cada servicio",
      en: "Where to get the details for each service",
    },
    resumen: {
      es: "Qué te pide cada servicio del servidor multiuso y en qué guía se explica cómo conseguirlo.",
      en: "What each service of the multi-purpose server asks for, and which guide shows how to get it.",
    },
    cuerpo: {
      es: [
        "Para usar un servicio desde JHesclusa necesitas darle a la plataforma unos datos de ese servicio (por ejemplo, la «llave» de tu cuenta de Instagram). Esos datos los das TÚ una sola vez al configurar el servicio, y JHesclusa los guarda cifrados. Esta guía es el mapa: te dice qué necesitas para cada uno y dónde se explica.",
        "Consejo: no hace falta conseguirlo todo. Configura solo los servicios que vayas a usar; los demás los puedes dejar para más adelante.",
        "## Qué necesita cada servicio",
        "• **Instagram** (publicar con tu cuenta): la clave de acceso de tu cuenta y su número de identificación. Es el más largo de conseguir: sigue la guía [Instagram: consigue tu clave de acceso y tu ID](/aprender/datos-instagram).\n• **Avisos al móvil con Telegram**: el código de tu bot y tu número de chat. Unos 5 minutos: sigue la guía [Avisos al móvil con Telegram](/aprender/datos-telegram).\n• **Avisos al móvil con ntfy**: un nombre secreto inventado por ti. Sin cuenta ni registro: sigue la guía [Avisos al móvil con ntfy](/aprender/datos-ntfy).\n• **Correo saliente**: una cuenta en Brevo o en Resend, una clave de esa cuenta y un remitente verificado: sigue la guía [Correo saliente: Brevo o Resend](/aprender/datos-correo).\n• **Webhook saliente**: la dirección web que te da tu automatización (Zapier, Make, n8n…): sigue la guía [Webhook saliente](/aprender/datos-webhook).\n• **Consulta a una API**: la dirección de la API y, si la pide, una clave: sigue la guía [Consulta a una API](/aprender/datos-api).\n• **Notas y recordatorios**: no necesita ningún dato; se activa y ya está.",
        "## Antes de empezar, tres reglas",
        "Ojo: una clave o un código de estos es como una contraseña. No los pegues en chats, correos ni redes sociales, ni se los des a nadie. Si crees que alguien los ha visto, genera unos nuevos en el servicio de origen.",
        "Consejo: guarda cada dato en un gestor de contraseñas (como Bitwarden o KeePassXC) en cuanto lo consigas. Así no tendrás que repetir los pasos si lo necesitas otra vez.",
        "Cuando los pegues en JHesclusa, el campo los oculta mientras escribes; el botón **Ver** los muestra unos segundos para comprobar que se han pegado bien. Después de guardarlos, JHesclusa no vuelve a enseñarlos.",
        "## Dónde se pegan",
        "1) Entra en el [Catálogo MCP](/catalog). 2) En el servidor multiuso, pulsa **Configurar**. 3) Elige el servicio que quieres (Instagram, avisos, correo…) y rellena sus campos con los datos que has conseguido. 4) Guarda: el servicio queda listo en «Mis servidores MCP».",
      ],
      en: [
        "To use a service from JHesclusa you need to give the platform some details of that service (for example, the “key” to your Instagram account). YOU give them once, when you set the service up, and JHesclusa stores them encrypted. This guide is the map: it tells you what you need for each one and where it is explained.",
        "Tip: you do not need to get everything. Set up only the services you will use; leave the others for later.",
        "## What each service needs",
        "• **Instagram** (publish with your account): your account’s access key and its identification number. It is the longest to get: follow the guide [Instagram: get your access key and ID](/aprender/datos-instagram).\n• **Phone notices with Telegram**: your bot’s code and your chat number. About 5 minutes: follow the guide [Phone notices with Telegram](/aprender/datos-telegram).\n• **Phone notices with ntfy**: a secret name you make up. No account or sign-up: follow the guide [Phone notices with ntfy](/aprender/datos-ntfy).\n• **Outgoing email**: an account with Brevo or Resend, a key from that account and a verified sender: follow the guide [Outgoing email: Brevo or Resend](/aprender/datos-correo).\n• **Outgoing webhook**: the web address your automation gives you (Zapier, Make, n8n…): follow the guide [Outgoing webhook](/aprender/datos-webhook).\n• **API lookup**: the API’s address and, if it asks for one, a key: follow the guide [API lookup](/aprender/datos-api).\n• **Notes and reminders**: needs no details; just turn it on.",
        "## Before you start, three rules",
        "Careful: a key or code like these is like a password. Do not paste them into chats, emails or social media, and do not give them to anyone. If you think someone has seen them, generate new ones at the original service.",
        "Tip: save each detail in a password manager (such as Bitwarden or KeePassXC) as soon as you get it. That way you will not need to repeat the steps if you need it again.",
        "When you paste them into JHesclusa, the field hides them while you type; the **Show** button reveals them for a few seconds so you can check they were pasted correctly. After saving, JHesclusa never shows them again.",
        "## Where to paste them",
        "1) Go to the [MCP catalog](/catalog). 2) On the multi-purpose server, press **Configure**. 3) Choose the service you want (Instagram, notices, email…) and fill in its fields with the details you got. 4) Save: the service is ready under “My MCP servers”.",
      ],
    },
    palabras:
      "datos credenciales claves conseguir de dónde sacar servicios multiuso mapa instagram telegram ntfy correo webhook api notas details credentials keys where get services map email",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-instagram",
    titulo: {
      es: "Instagram: consigue tu clave de acceso y tu ID",
      en: "Instagram: get your access key and ID",
    },
    resumen: {
      es: "Paso a paso, sin saber de programación, para publicar en tu Instagram desde JHesclusa.",
      en: "Step by step, no programming needed, to publish on your Instagram from JHesclusa.",
    },
    cuerpo: {
      es: [
        "Para que tu agente pueda proponer publicaciones en tu Instagram, JHesclusa necesita dos datos: la **clave de acceso** (un texto muy largo que le da permiso, como una llave) y el **ID de tu cuenta** (un número). Los dos se consiguen en Meta, la empresa dueña de Instagram y Facebook. Son unos 30 minutos la primera vez.",
        "Qué necesitas: un ordenador (con el móvil se hace mal), tu cuenta de Instagram, una cuenta de Facebook y unos 30 minutos tranquilos.",
        "Ojo: Meta cambia los nombres y la posición de sus botones con frecuencia. Si algún nombre de esta guía no aparece exactamente igual, busca el que más se parezca: el camino es el mismo.",
        "## Parte 1 · Prepara tu cuenta de Instagram",
        "1) Abre la app de Instagram en el móvil y entra en tu perfil. 2) Ve a **Ajustes y actividad** → **Tipo de cuenta y herramientas** → **Cambiar a cuenta profesional**. 3) Elige el tipo **Empresa** (el de Creador también sirve, pero Empresa es lo habitual) y termina el asistente.",
        "## Parte 2 · Vincúlala a una Página de Facebook",
        "1) Instagram solo deja publicar desde fuera si tu cuenta está unida a una **Página de Facebook** (no a tu perfil personal). Si no tienes una, créala en [facebook.com/pages/create](https://www.facebook.com/pages/create): basta con un nombre y una categoría. 2) En la app de Instagram: **Editar perfil** → **Página** → conecta o crea la Página de Facebook que acabas de preparar. 3) Comprueba que la cuenta de Facebook con la que vas a seguir es la que administra esa Página.",
        "## Parte 3 · Crea tu aplicación en Meta",
        "1) Entra en [developers.facebook.com](https://developers.facebook.com) con tu cuenta de Facebook y acepta las condiciones de desarrollador si te las pide. 2) Pulsa **Mis apps** → **Crear app**. Ponle un nombre que reconozcas (por ejemplo, el de tu marca más «Publicador»). 3) Cuando te pregunte para qué la quieres, elige el caso de uso **Administrar mensajes y contenido en Instagram**. 4) No hace falta publicar la app ni pasar ninguna revisión: puede quedarse en **modo desarrollo**, que es lo normal para usarla solo tú.",
        "## Parte 4 · Genera tu clave de acceso",
        "1) Abre el [Explorador de la API Graph](https://developers.facebook.com/tools/explorer). 2) A la derecha, en **Aplicación de Meta**, elige la app que acabas de crear. 3) En **Usuario o página**, elige **Token de usuario**. 4) En **Permisos**, añade estos cinco: **instagram_basic**, **instagram_content_publish**, **pages_show_list**, **pages_read_engagement** y **business_management**. 5) Pulsa **Generate Access Token** (Generar token de acceso). Meta te pedirá permiso: elige tu Página de Facebook y tu cuenta de Instagram, y acepta.",
        "Ojo: lo que acabas de generar dura solo una hora más o menos. Tienes que ampliarlo en la parte siguiente o dejará de funcionar y tus publicaciones fallarán.",
        "## Parte 5 · Haz que dure unos 60 días",
        "1) Copia la clave que aparece en el campo del Explorador. 2) Abre el [Depurador de tokens de acceso](https://developers.facebook.com/tools/debug/accesstoken), pega la clave y pulsa **Depurar**. 3) Abajo del todo, pulsa **Ampliar token de acceso** y copia la clave nueva que te da. Esa es la buena: dura unos 60 días.",
        "Consejo: apunta la fecha de hoy. Para renovarla, repite las partes 4 y 5 antes de que pasen los 60 días (con unas dos semanas de margen va bien). Apúntala también en tu calendario para no olvidarte.",
        "## Parte 6 · Averigua el ID de tu cuenta",
        "1) Vuelve al [Explorador de la API Graph](https://developers.facebook.com/tools/explorer). 2) En el campo de la dirección (donde pone «me?fields=id,name»), escribe: **me/accounts?fields=name,instagram_business_account** y pulsa **Enviar**. 3) En la respuesta, busca **instagram_business_account** y, dentro de él, **id**: ese número (de unas 17 cifras) es el ID de tu cuenta de Instagram.",
        "Consejo: si la respuesta sale vacía, casi siempre es porque la cuenta de Instagram no está unida a la Página (Parte 2) o porque falta marcar algún permiso (Parte 4).",
        "## Parte 7 · Pégalos en JHesclusa",
        "1) Entra en el [Catálogo MCP](/catalog) y, en el servidor multiuso, pulsa **Configurar**. 2) Elige el servicio **Instagram**. 3) En **Token de acceso de Instagram** pega la clave ampliada de la Parte 5. 4) En **ID de la cuenta de Instagram** pega el número de la Parte 6. 5) Si guardas tus fotos en una web propia, en **Dominios donde alojas tus fotos y vídeos** escribe ese dominio (por ejemplo, tuweb.es); si lo dejas vacío, vale cualquier dirección pública. 6) Guarda.",
        "## Antes de publicar: las fotos",
        "Las fotos tienen que estar en internet, en una dirección pública que empiece por https y termine en .jpg, y ser **JPEG** (no PNG ni WebP). Si no cumplen, Instagram las rechaza y la publicación falla. JHesclusa te avisa al aprobar si algo no cuadra. Los formatos, tamaños y límites exactos están en los [requisitos del contenido para Instagram](/legal/terminos#seccion-10).",
        "Ojo: la clave de acceso da permiso para publicar en tu cuenta. Trátala como una contraseña: no la pegues en chats ni la compartas, y guárdala en un gestor de contraseñas.",
        "Consejo: ¿listo? Lo siguiente es [conectar Claude Code](/aprender/conectar-claude-code) y [aprobar las publicaciones que proponga tu agente](/aprender/aprobar-publicaciones). Para los demás servicios, vuelve a [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "For your agent to propose posts on your Instagram, JHesclusa needs two details: the **access key** (a very long text that gives permission, like a key) and your **account ID** (a number). Both are obtained from Meta, the company that owns Instagram and Facebook. It takes about 30 minutes the first time.",
        "What you need: a computer (it is awkward on a phone), your Instagram account, a Facebook account and about 30 quiet minutes.",
        "Careful: Meta often changes the names and positions of its buttons. If a name in this guide does not appear exactly the same, look for the closest one: the path is the same.",
        "## Part 1 · Prepare your Instagram account",
        "1) Open the Instagram app on your phone and go to your profile. 2) Go to **Settings and activity** → **Account type and tools** → **Switch to professional account**. 3) Choose the **Business** type (Creator also works, but Business is the usual one) and finish the wizard.",
        "## Part 2 · Link it to a Facebook Page",
        "1) Instagram only allows publishing from outside if your account is linked to a **Facebook Page** (not to your personal profile). If you do not have one, create it at [facebook.com/pages/create](https://www.facebook.com/pages/create): a name and a category are enough. 2) In the Instagram app: **Edit profile** → **Page** → connect or create the Facebook Page you have just prepared. 3) Check that the Facebook account you will keep using is the one that manages that Page.",
        "## Part 3 · Create your app at Meta",
        "1) Go to [developers.facebook.com](https://developers.facebook.com) with your Facebook account and accept the developer terms if asked. 2) Press **My Apps** → **Create App**. Give it a name you will recognise (for example, your brand plus “Publisher”). 3) When it asks what you want it for, choose the use case **Manage messaging and content on Instagram**. 4) You do not need to publish the app or pass any review: it can stay in **development mode**, which is normal when only you use it.",
        "## Part 4 · Generate your access key",
        "1) Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer). 2) On the right, under **Meta App**, choose the app you have just created. 3) Under **User or Page**, choose **User Token**. 4) Under **Permissions**, add these five: **instagram_basic**, **instagram_content_publish**, **pages_show_list**, **pages_read_engagement** and **business_management**. 5) Press **Generate Access Token**. Meta will ask for permission: choose your Facebook Page and your Instagram account, and accept.",
        "Careful: what you have just generated lasts only about an hour. You must extend it in the next part or it will stop working and your posts will fail.",
        "## Part 5 · Make it last about 60 days",
        "1) Copy the key shown in the Explorer’s field. 2) Open the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken), paste the key and press **Debug**. 3) At the very bottom, press **Extend Access Token** and copy the new key it gives you. That is the good one: it lasts about 60 days.",
        "Tip: note today’s date. To renew it, repeat parts 4 and 5 before the 60 days are up (about two weeks of margin works well). Also note it in your calendar so you do not forget.",
        "## Part 6 · Find your account ID",
        "1) Go back to the [Graph API Explorer](https://developers.facebook.com/tools/explorer). 2) In the address field (where it says “me?fields=id,name”), type: **me/accounts?fields=name,instagram_business_account** and press **Submit**. 3) In the answer, find **instagram_business_account** and, inside it, **id**: that number (about 17 digits) is your Instagram account ID.",
        "Tip: if the answer is empty, it is almost always because the Instagram account is not linked to the Page (Part 2) or a permission is missing (Part 4).",
        "## Part 7 · Paste them into JHesclusa",
        "1) Go to the [MCP catalog](/catalog) and, on the multi-purpose server, press **Configure**. 2) Choose the **Instagram** service. 3) In **Instagram access token** paste the extended key from Part 5. 4) In **Instagram account ID** paste the number from Part 6. 5) If you keep your photos on your own website, in **Domains where you host your photos and videos** type that domain (for example, yoursite.com); if you leave it empty, any public address is accepted. 6) Save.",
        "## Before publishing: the photos",
        "Photos must be on the internet, at a public address that starts with https and ends in .jpg, and be **JPEG** (not PNG or WebP). If they do not comply, Instagram rejects them and the post fails. JHesclusa warns you when you approve if something does not fit. The exact formats, sizes and limits are in the [content requirements for Instagram](/legal/terminos#seccion-10).",
        "Careful: the access key gives permission to publish on your account. Treat it like a password: do not paste it into chats or share it, and keep it in a password manager.",
        "Tip: all set? Next up: [connect Claude Code](/aprender/conectar-claude-code) and [approve the posts your agent proposes](/aprender/aprobar-publicaciones). For the other services, go back to [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "instagram meta facebook página cuenta profesional empresa clave acceso id token graph explorador app desarrolladores publicar 60 días renovar page account professional business key access developers publish renew",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-telegram",
    titulo: { es: "Avisos al móvil con Telegram", en: "Phone notices with Telegram" },
    resumen: {
      es: "Crea tu propio bot de Telegram en 5 minutos para que tu agente te avise al móvil.",
      en: "Create your own Telegram bot in 5 minutes so your agent can notify your phone.",
    },
    cuerpo: {
      es: [
        "Con este servicio, tu agente puede mandarte un aviso al móvil (por ejemplo, «tengo una publicación lista para aprobar»). Usa Telegram: tú creas un «bot» (un contacto automático que solo te escribe a ti) y JHesclusa le da los mensajes. Los avisos van en una sola dirección: tú los recibes, no se responden desde Telegram.",
        "Qué necesitas: la app de Telegram en el móvil, con tu cuenta ya creada, y unos 5 minutos.",
        "## Parte 1 · Crea tu bot",
        "1) En Telegram, busca el contacto **BotFather** (el oficial lleva una marca azul de verificado) o abre [t.me/BotFather](https://t.me/BotFather). 2) Escríbele **/newbot** y envía el mensaje. 3) Te pedirá un nombre para el bot (el que verás en el chat; puedes poner el que quieras). 4) Luego te pedirá un nombre de usuario, que debe terminar en **bot** (por ejemplo, MisAvisosJH_bot). Si ya está cogido, prueba otro. 5) BotFather te contestará con un mensaje que incluye un texto largo con números, dos puntos y letras (algo como 123456789:AAH…): ese es el **código de tu bot**. Cópialo.",
        "Ojo: el código del bot da control sobre él. No lo compartas con nadie. Si se te escapa, escribe /revoke a BotFather para generar uno nuevo.",
        "## Parte 2 · Saluda a tu bot",
        "1) En el mensaje de BotFather pulsa el enlace de tu bot (aparece como t.me/TuNombre_bot) o búscalo por su nombre de usuario. 2) Pulsa **Iniciar** (o escribe «hola»). Esto es necesario: un bot no puede escribirte hasta que tú le hayas escrito primero.",
        "## Parte 3 · Configura el servicio en JHesclusa",
        "1) Entra en el [Catálogo MCP](/catalog) y, en el servidor multiuso, pulsa **Configurar**. 2) Elige **Avisos al móvil** y el canal **Telegram**. 3) En **Token del bot** pega el código de la Parte 1. 4) Pulsa **Detectar mi chat**: JHesclusa buscará tu mensaje de la Parte 2 y rellenará solo tu número de chat. 5) Guarda y pulsa **Enviar aviso de prueba**: te debe llegar un mensaje al móvil en unos segundos.",
        "Consejo: si «Detectar mi chat» no encuentra nada, vuelve a Telegram, escríbele otro mensaje a tu bot y prueba de nuevo.",
        "Ojo: los avisos son de texto plano, tienen un límite de unos 30 por hora y no llevan datos secretos. Pensados para avisarte, no para enviar información sensible.",
        "## Siguiente paso",
        "Consejo: ¿listo? Lo siguiente es [conectar Claude Code](/aprender/conectar-claude-code). Para los demás servicios, vuelve a [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "With this service, your agent can send a notice to your phone (for example, “I have a post ready to approve”). It uses Telegram: you create a “bot” (an automatic contact that only writes to you) and JHesclusa hands it the messages. Notices go one way: you receive them, they are not answered from Telegram.",
        "What you need: the Telegram app on your phone, with your account already created, and about 5 minutes.",
        "## Part 1 · Create your bot",
        "1) In Telegram, search for the contact **BotFather** (the official one has a blue verified mark) or open [t.me/BotFather](https://t.me/BotFather). 2) Write **/newbot** and send it. 3) It will ask for a name for the bot (the one you will see in the chat; anything you like). 4) Then it will ask for a username, which must end in **bot** (for example, MyNoticesJH_bot). If it is taken, try another. 5) BotFather will reply with a message that includes a long text with numbers, a colon and letters (something like 123456789:AAH…): that is your **bot code**. Copy it.",
        "Careful: the bot code gives control over it. Do not share it. If it leaks, write /revoke to BotFather to generate a new one.",
        "## Part 2 · Say hello to your bot",
        "1) In BotFather’s message press your bot’s link (it appears as t.me/YourName_bot) or search for it by username. 2) Press **Start** (or write “hello”). This is required: a bot cannot write to you until you have written to it first.",
        "## Part 3 · Set the service up in JHesclusa",
        "1) Go to the [MCP catalog](/catalog) and, on the multi-purpose server, press **Configure**. 2) Choose **Phone notices** and the **Telegram** channel. 3) In **Bot token** paste the code from Part 1. 4) Press **Detect my chat**: JHesclusa will look for your message from Part 2 and fill in your chat number by itself. 5) Save and press **Send test notification**: a message should reach your phone within seconds.",
        "Tip: if “Detect my chat” finds nothing, go back to Telegram, write another message to your bot and try again.",
        "Careful: notices are plain text, limited to about 30 per hour, and should not carry secret data. They are meant to alert you, not to send sensitive information.",
        "## What next",
        "Tip: all set? Next up: [connect Claude Code](/aprender/conectar-claude-code). For the other services, go back to [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "telegram bot botfather avisos móvil notificaciones chat token detectar notices phone notifications",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-ntfy",
    titulo: { es: "Avisos al móvil con ntfy", en: "Phone notices with ntfy" },
    resumen: {
      es: "La opción más rápida: sin cuenta ni registro, solo un nombre secreto.",
      en: "The quickest option: no account or sign-up, just a secret name.",
    },
    cuerpo: {
      es: [
        "ntfy es una aplicación gratuita para recibir avisos en el móvil. No tienes que registrarte: te suscribes a un «tema», que es un nombre. Cualquiera que sepa ese nombre puede leer y mandar avisos en él; por eso el tema tiene que ser un secreto largo e imposible de adivinar.",
        "Qué necesitas: un móvil y unos 3 minutos.",
        "## Parte 1 · Instala la app y suscríbete",
        "1) Instala la aplicación **ntfy** desde Google Play, F-Droid o la App Store. 2) Inventa un tema secreto de entre **16 y 64 caracteres**, mezclando letras y números (por ejemplo, jh-aviso-7Kq2xP9mT4vL8wZ3). No uses tu nombre ni nada que se pueda adivinar. 3) En la app, pulsa **+** (Suscribirse a un tema) y escribe tu tema. Déjala con el servidor por defecto (ntfy.sh).",
        "Ojo: el tema funciona como una contraseña. No lo compartas. Si crees que alguien lo conoce, inventa otro y vuelve a suscribirte.",
        "## Parte 2 · Configura el servicio en JHesclusa",
        "1) Entra en el [Catálogo MCP](/catalog) y, en el servidor multiuso, pulsa **Configurar**. 2) Elige **Avisos al móvil** y el canal **ntfy**. 3) En **Tema secreto** escribe exactamente el mismo tema. 4) Deja **Servidor** vacío (usará ntfy.sh), salvo que tengas un servidor ntfy propio. 5) Guarda y pulsa **Enviar aviso de prueba**: debe sonar el móvil en unos segundos.",
        "Consejo: puedes activar Telegram y ntfy a la vez; JHesclusa avisa por los dos.",
        "## Siguiente paso",
        "Consejo: ¿listo? Lo siguiente es [conectar Claude Code](/aprender/conectar-claude-code). Para los demás servicios, vuelve a [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "ntfy is a free app for receiving notices on your phone. You do not sign up: you subscribe to a “topic”, which is just a name. Anyone who knows that name can read and send notices on it, so the topic must be a long secret that cannot be guessed.",
        "What you need: a phone and about 3 minutes.",
        "## Part 1 · Install the app and subscribe",
        "1) Install the **ntfy** app from Google Play, F-Droid or the App Store. 2) Make up a secret topic of **16 to 64 characters**, mixing letters and numbers (for example, jh-notice-7Kq2xP9mT4vL8wZ3). Do not use your name or anything guessable. 3) In the app, press **+** (Subscribe to topic) and type your topic. Leave the default server (ntfy.sh).",
        "Careful: the topic works like a password. Do not share it. If you think someone knows it, make up another one and subscribe again.",
        "## Part 2 · Set the service up in JHesclusa",
        "1) Go to the [MCP catalog](/catalog) and, on the multi-purpose server, press **Configure**. 2) Choose **Phone notices** and the **ntfy** channel. 3) In **Secret topic** type exactly the same topic. 4) Leave **Server** empty (it will use ntfy.sh), unless you have your own ntfy server. 5) Save and press **Send test notification**: your phone should ring within seconds.",
        "Tip: you can turn on Telegram and ntfy at the same time; JHesclusa notifies through both.",
        "## What next",
        "Tip: all set? Next up: [connect Claude Code](/aprender/conectar-claude-code). For the other services, go back to [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "ntfy avisos móvil notificaciones tema secreto sin cuenta notices phone notifications topic",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-correo",
    titulo: { es: "Correo saliente: Brevo o Resend", en: "Outgoing email: Brevo or Resend" },
    resumen: {
      es: "Cómo conseguir la clave y el remitente para que tu agente pueda proponer correos.",
      en: "How to get the key and sender so your agent can propose emails.",
    },
    cuerpo: {
      es: [
        "Este servicio permite que tu agente prepare correos (siempre con tu aprobación antes de enviarlos). Los correos no salen de JHesclusa: salen de un proveedor de correo con tu cuenta. Hoy se admiten dos: **Brevo** y **Resend**. Elige uno; ambos tienen plan gratuito.",
        "Qué necesitas: una dirección de correo desde la que quieras enviar y, según el proveedor, acceso a la configuración de tu dominio (el «DNS»). Si no sabes qué es el DNS, empieza por Brevo.",
        "Consejo: Brevo suele permitir verificar una sola dirección de correo como remitente, sin tocar el dominio. Resend normalmente pide verificar un dominio completo, lo que exige añadir unos registros en el DNS. Si no controlas tu dominio, pide ayuda a quien lo gestione.",
        "## Opción A · Brevo",
        "1) Crea una cuenta en [brevo.com](https://www.brevo.com). 2) En el menú, entra en **Remitentes, dominios e IP dedicadas** (o **Senders & IP**) y añade tu dirección como remitente: Brevo te enviará un correo con un enlace para confirmarla. 3) Ve a **SMTP y API** → **Claves API** y pulsa **Generar una nueva clave API**. Dale un nombre (por ejemplo, JHesclusa) y copia la clave: solo se muestra una vez.",
        "## Opción B · Resend",
        "1) Crea una cuenta en [resend.com](https://resend.com). 2) En **Domains**, pulsa **Add Domain**, escribe tu dominio y añade en tu DNS los registros que te indica; espera a que aparezca como **Verified**. 3) En **API Keys**, pulsa **Create API Key**, elige permiso de **envío** (Sending access) y copia la clave: solo se muestra una vez.",
        "## Pégalo en JHesclusa",
        "1) Entra en el [Catálogo MCP](/catalog) y, en el servidor multiuso, pulsa **Configurar** y elige **Correo saliente**. 2) En **Proveedor** escribe **brevo** o **resend**, tal cual. 3) En **Clave de la API del proveedor** pega la clave. 4) En **Remitente** escribe la dirección verificada. 5) Opcional: un **Nombre del remitente** y los **Dominios de destino permitidos** (por ejemplo, para que tu agente solo pueda escribir a tu empresa). 6) Guarda.",
        "Ojo: la clave de la API permite enviar correos en tu nombre. No la compartas; si se filtra, bórrala en el proveedor y crea otra.",
        "Consejo: ¿listo? Lo siguiente es [conectar Claude Code](/aprender/conectar-claude-code). Para los demás servicios, vuelve a [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "This service lets your agent prepare emails (always with your approval before they are sent). Emails do not leave from JHesclusa: they leave from an email provider with your account. Two are supported today: **Brevo** and **Resend**. Pick one; both have a free plan.",
        "What you need: an email address you want to send from and, depending on the provider, access to your domain’s settings (the “DNS”). If you do not know what DNS is, start with Brevo.",
        "Tip: Brevo usually lets you verify a single email address as the sender, without touching the domain. Resend normally asks you to verify a whole domain, which requires adding some records in the DNS. If you do not control your domain, ask whoever manages it.",
        "## Option A · Brevo",
        "1) Create an account at [brevo.com](https://www.brevo.com). 2) In the menu, go to **Senders, domains & dedicated IPs** and add your address as a sender: Brevo will email you a link to confirm it. 3) Go to **SMTP & API** → **API keys** and press **Generate a new API key**. Name it (for example, JHesclusa) and copy the key: it is shown only once.",
        "## Option B · Resend",
        "1) Create an account at [resend.com](https://resend.com). 2) Under **Domains**, press **Add Domain**, type your domain and add the records it shows in your DNS; wait until it appears as **Verified**. 3) Under **API Keys**, press **Create API Key**, choose **Sending access** and copy the key: it is shown only once.",
        "## Paste it into JHesclusa",
        "1) Go to the [MCP catalog](/catalog) and, on the multi-purpose server, press **Configure** and choose **Outgoing email**. 2) In **Provider** type **brevo** or **resend**, exactly. 3) In **Provider API key** paste the key. 4) In **Sender** type the verified address. 5) Optional: a **Sender name** and **Allowed destination domains** (for example, so your agent can only write to your company). 6) Save.",
        "Careful: the API key lets anyone send emails in your name. Do not share it; if it leaks, delete it at the provider and create another.",
        "Tip: all set? Next up: [connect Claude Code](/aprender/conectar-claude-code). For the other services, go back to [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "correo email brevo resend clave api remitente dominio dns verificar enviar sender key domain verify send",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-webhook",
    titulo: { es: "Webhook saliente", en: "Outgoing webhook" },
    resumen: {
      es: "La dirección que te da tu automatización (Zapier, Make, n8n…) para recibir avisos de tu agente.",
      en: "The address your automation (Zapier, Make, n8n…) gives you to receive your agent’s notices.",
    },
    cuerpo: {
      es: [
        "Un webhook es una dirección web a la que se envían avisos para que otra herramienta haga algo con ellos: por ejemplo, anotar una fila en una hoja de cálculo o mandarte un mensaje. Con este servicio, tu agente puede proponer un aviso y, cuando tú lo apruebas, JHesclusa lo envía a TU dirección. El agente no puede elegir ni cambiar esa dirección.",
        "Qué necesitas: una herramienta de automatización con cuenta (Zapier, Make, n8n, IFTTT… sirve cualquiera que pueda «recibir un webhook»).",
        "## Parte 1 · Consigue la dirección",
        "1) En tu herramienta de automatización, crea un flujo nuevo. 2) Como primer paso (el «disparador»), elige el que se llama **Webhook** (en Zapier: «Webhooks by Zapier» → «Catch Hook»; en Make: «Webhooks» → «Custom webhook»; en n8n: el nodo «Webhook»). 3) La herramienta te muestra una dirección que empieza por **https://**: cópiala. 4) Deja el flujo activado o en «escuchando» para que pueda recibir.",
        "## Parte 2 · (Opcional) Un secreto de firma",
        "Si quieres que tu automatización compruebe que los avisos vienen de verdad de JHesclusa, inventa una frase larga (un secreto de firma). JHesclusa la usará para firmar cada aviso, y tu automatización, con la misma frase, podrá verificarlo. Si no sabes configurarlo, puedes dejarlo vacío.",
        "## Parte 3 · Pégalo en JHesclusa",
        "1) Entra en el [Catálogo MCP](/catalog) y, en el servidor multiuso, pulsa **Configurar** y elige **Webhook saliente**. 2) En **Dirección del webhook (HTTPS)** pega la dirección. 3) Si lo preparaste, en **Secreto de firma** escribe tu frase. 4) Guarda.",
        "Ojo: la dirección del webhook es secreta: quien la tenga puede mandarte avisos falsos. No la publiques.",
        "Consejo: el aviso es un objeto de datos (JSON). Al hacer la primera prueba, mira en tu herramienta qué datos le han llegado para construir el siguiente paso del flujo.",
        "## Siguiente paso",
        "Consejo: ¿listo? Lo siguiente es [conectar Claude Code](/aprender/conectar-claude-code). Para los demás servicios, vuelve a [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "A webhook is a web address to which notices are sent so another tool can do something with them: for example, add a row to a spreadsheet or send you a message. With this service, your agent can propose a notice and, when you approve it, JHesclusa sends it to YOUR address. The agent cannot choose or change that address.",
        "What you need: an automation tool with an account (Zapier, Make, n8n, IFTTT… any that can “receive a webhook” works).",
        "## Part 1 · Get the address",
        "1) In your automation tool, create a new flow. 2) As the first step (the “trigger”), choose the one called **Webhook** (in Zapier: “Webhooks by Zapier” → “Catch Hook”; in Make: “Webhooks” → “Custom webhook”; in n8n: the “Webhook” node). 3) The tool shows you an address starting with **https://**: copy it. 4) Leave the flow on or “listening” so it can receive.",
        "## Part 2 · (Optional) A signing secret",
        "If you want your automation to check that notices really come from JHesclusa, make up a long phrase (a signing secret). JHesclusa will use it to sign every notice, and your automation, with the same phrase, can verify it. If you do not know how to set that up, you can leave it empty.",
        "## Part 3 · Paste it into JHesclusa",
        "1) Go to the [MCP catalog](/catalog) and, on the multi-purpose server, press **Configure** and choose **Outgoing webhook**. 2) In **Webhook address (HTTPS)** paste the address. 3) If you prepared one, in **Signing secret** type your phrase. 4) Save.",
        "Careful: the webhook address is secret: whoever has it can send you fake notices. Do not publish it.",
        "Tip: the notice is a data object (JSON). On the first test, look in your tool at what data arrived so you can build the next step of the flow.",
        "## What next",
        "Tip: all set? Next up: [connect Claude Code](/aprender/conectar-claude-code). For the other services, go back to [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "webhook zapier make n8n ifttt automatización dirección https firma secreto aviso automation address signing secret",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "datos-api",
    titulo: { es: "Consulta a una API", en: "API lookup" },
    resumen: {
      es: "Dónde encontrar la dirección y la clave de una API para que tu agente pueda consultarla.",
      en: "Where to find an API’s address and key so your agent can query it.",
    },
    cuerpo: {
      es: [
        "Una API es la «puerta de servicio» que un sitio web ofrece para que otros programas le pidan datos (el tiempo, precios, tu agenda…). Con este servicio, tu agente puede consultar UNA API que tú eliges y solo esa: JHesclusa no le deja salir a ningún otro dominio.",
        "Qué necesitas: saber qué servicio quieres consultar y entrar en su cuenta de desarrolladores.",
        "## Parte 1 · Busca la dirección base",
        "1) Busca en internet el nombre del servicio seguido de «API docs» o «documentación API». 2) En esa documentación, busca la **dirección base** (a veces llamada «Base URL» o «Endpoint»). Es una dirección que empieza por **https://**, por ejemplo https://api.ejemplo.es/v1. Cópiala entera, sin añadir nada al final.",
        "## Parte 2 · Consigue una clave (si la pide)",
        "1) Entra en tu cuenta del servicio y busca una sección llamada **API**, **Desarrolladores**, **Developers** o **API keys**. 2) Pulsa **Crear clave** (o similar), ponle un nombre que reconozcas y copia el texto que te da. Algunas APIs públicas no piden clave: en ese caso, puedes saltarte este paso.",
        "Consejo: si el servicio te deja elegir permisos para la clave, marca solo **lectura**. Tu agente solo va a consultar datos, no a cambiarlos.",
        "## Parte 3 · Pégalo en JHesclusa",
        "1) Entra en el [Catálogo MCP](/catalog) y, en el servidor multiuso, pulsa **Configurar** y elige **Consulta a una API**. 2) En **Dirección base de la API** pega la dirección de la Parte 1. 3) Si el servicio pide clave, en **Token de acceso** pega la de la Parte 2 (JHesclusa la enviará como «Authorization: Bearer»). 4) Guarda.",
        "Ojo: algunas APIs piden la clave de otra manera (por ejemplo, dentro de la dirección). Si la documentación del servicio no dice que va como «Bearer», esta opción puede no servir para esa API.",
        "## Siguiente paso",
        "Consejo: ¿listo? Lo siguiente es [conectar Claude Code](/aprender/conectar-claude-code). Para los demás servicios, vuelve a [De dónde saco los datos de cada servicio](/aprender/datos-de-cada-servicio).",
      ],
      en: [
        "An API is the “service door” a website offers so other programs can ask it for data (the weather, prices, your calendar…). With this service, your agent can query ONE API of your choice and only that one: JHesclusa does not let it reach any other domain.",
        "What you need: to know which service you want to query and to enter its developer account.",
        "## Part 1 · Find the base address",
        "1) Search the internet for the service’s name followed by “API docs”. 2) In that documentation, look for the **base address** (sometimes called “Base URL” or “Endpoint”). It is an address starting with **https://**, for example https://api.example.com/v1. Copy it whole, without adding anything at the end.",
        "## Part 2 · Get a key (if it asks for one)",
        "1) Go to your account at the service and look for a section called **API**, **Developers** or **API keys**. 2) Press **Create key** (or similar), name it something you will recognise and copy the text it gives you. Some public APIs do not ask for a key: in that case, skip this step.",
        "Tip: if the service lets you choose permissions for the key, tick only **read**. Your agent will only query data, not change it.",
        "## Part 3 · Paste it into JHesclusa",
        "1) Go to the [MCP catalog](/catalog) and, on the multi-purpose server, press **Configure** and choose **API lookup**. 2) In **API base address** paste the address from Part 1. 3) If the service asks for a key, in **Access token** paste the one from Part 2 (JHesclusa will send it as “Authorization: Bearer”). 4) Save.",
        "Careful: some APIs ask for the key in another way (for example, inside the address). If the service’s documentation does not say it goes as “Bearer”, this option may not work for that API.",
        "## What next",
        "Tip: all set? Next up: [connect Claude Code](/aprender/conectar-claude-code). For the other services, go back to [Where to get the details for each service](/aprender/datos-de-cada-servicio).",
      ],
    },
    palabras:
      "api consulta dirección base url clave desarrolladores documentación bearer lookup base address key developers documentation",
    enlace: {
      ruta: "/catalog",
      texto: { es: "Ir al «Catálogo MCP»", en: "Go to the “MCP catalog”" },
    },
  },
  {
    id: "mi-cuenta",
    titulo: { es: "Seguridad de mi cuenta", en: "My account security" },
    resumen: {
      es: "Perfil, contraseña, verificación en dos pasos, sesiones y actividad de tu cuenta.",
      en: "Profile, password, two-step verification, sessions and your account’s activity.",
    },
    cuerpo: {
      es: [
        "En «Ajustes → Mi cuenta» tienes tu perfil: un nombre de usuario (el que ven los demás), un avatar a elegir entre los dibujos y las imágenes de JHesclusa (o tus iniciales) y, solo para moderación, tu nombre completo. Se editan con el botón «Editar» de la tarjeta; el lápiz junto a tu nombre en la barra lateral te lleva directo. El nombre completo no se muestra a nadie más; solo lo ve el equipo de moderación si hace falta, y al registrarte declaras que es real.",
        "La contraseña debe tener entre 12 y 128 caracteres e incluir mayúscula, minúscula, número y símbolo; al crearla o cambiarla, el «?» junto al campo despliega la lista de condiciones y marca con ✓ las que ya cumples. También puedes cambiar tu contraseña: al hacerlo eliges si se cierran todas las sesiones, solo las demás o ninguna (en «Preferencias» puedes dejar marcada tu opción habitual), y activar la verificación en dos pasos.",
        "Al activar la verificación en dos pasos eliges el método. «Aplicación autenticadora» (recomendado): escaneas un código QR con tu aplicación (o escribes la clave a mano si no puedes escanearlo) y se te muestran 10 códigos de recuperación, una sola vez: guárdalos en un lugar seguro; cada uno sirve una vez, por si pierdes el acceso a tu aplicación.",
        "«Código por correo» (solo para usuarios normales): al entrar, tras la contraseña, te mandamos a tu correo un código de 6 dígitos de un solo uso que caduca a los 10 minutos (puedes pedir otro). No hay códigos de recuperación: tu correo es la recuperación, así que protégelo bien. Este método no vale para añadir servidores externos, crear tokens de acceso ni recibir permisos de administración: para eso hace falta la aplicación autenticadora. Si pierdes el acceso a tu segundo factor, escribe a soporte: el titular comprobará tu identidad y podrá reiniciártelo.",
        "Si cambias de correo, el nuevo queda pendiente hasta que abras el enlace que te enviamos; tu correo anterior recibe un aviso con un enlace para revertir el cambio durante 7 días.",
        "Puedes ver tus sesiones abiertas y cerrar las demás en cualquier momento. «Actividad de mi cuenta» resume las últimas entradas y cambios, para que notes lo que no hayas hecho tú.",
        "Te recomendamos añadir un correo de recuperación (en «Mi cuenta», es opcional): un segundo correo tuyo, que confirmas con un enlace, para recuperar el acceso si pierdes el principal. Si usas el mismo que el de acceso, también vale. Al pedir recuperar la contraseña, el enlace va al correo que escribas y una copia al otro.",
        "Si alguien falla la contraseña varias veces seguidas, la cuenta se bloquea un rato: la pantalla te dice cuánto falta con una cuenta atrás. Si los fallos llegan a 10 seguidos (bloqueo de 5 minutos), además te avisamos por correo. Si entras desde un navegador que no reconocemos, también te mandamos un aviso.",
        "En «Ajustes → Preferencias» puedes elegir el idioma de las notificaciones por correo (español o inglés). Si no eliges, usamos el idioma que ves en pantalla y, en los avisos del sistema, el español.",
      ],
      en: [
        "In “Settings → My account” you have your profile: a username (the one others see), an avatar chosen from the drawings and JHesclusa images (or your initials) and, for moderation only, your full name. You edit them with the “Edit” button on the card; the pencil next to your name in the sidebar takes you straight there. Your full name is not shown to anyone else; only the moderation team sees it if needed, and when you register you declare that it is real.",
        "Your password must be 12 to 128 characters long and include an uppercase letter, a lowercase letter, a number and a symbol; when you create or change it, the “?” next to the field unfolds the list of conditions and ticks the ones you already meet. You can also change your password: when you do, you choose whether all sessions are closed, only the others or none (in “Preferences” you can pre-select your usual choice), and turn on two-step verification.",
        "When you turn on two-step verification you choose the method. “Authenticator app” (recommended): you scan a QR code with your app (or type the key by hand if you cannot scan it) and you are shown 10 recovery codes, only once: keep them somewhere safe; each works once, in case you lose access to your app.",
        "“Code by email” (regular users only): when you sign in, after the password, we email you a single-use 6-digit code that expires after 10 minutes (you can ask for another). There are no recovery codes: your email is the recovery, so protect it well. This method is not valid for adding external servers, creating access tokens or receiving administration permissions: those need the authenticator app. If you lose access to your second factor, write to support: the owner will verify your identity and can reset it for you.",
        "If you change your email, the new one stays pending until you open the link we send you; your old email gets a notice with a link to undo the change for 7 days.",
        "You can see your open sessions and close the others at any time. “Activity on my account” summarises recent sign-ins and changes, so you can spot anything you did not do.",
        "We recommend adding a recovery email (in “My account”, optional): a second email of yours, confirmed with a link, to regain access if you lose the main one. Using the same one as your sign-in email also works. When you ask to recover your password, the link goes to the address you type and a copy to the other one.",
        "If someone gets the password wrong several times in a row, the account is blocked for a while: the screen shows how long is left with a countdown. If the failures reach 10 in a row (a 5-minute block), we also notify you by email. If you sign in from a browser we do not recognise, we also send you a notice.",
        "In “Settings → Preferences” you can choose the language of email notifications (Spanish or English). If you do not choose, we use the language you see on screen and, for system notices, Spanish.",
      ],
    },
    palabras:
      "contraseña 2fa dos pasos verificación passkey sesión sesiones correo seguridad código recuperación password two-step session email security recovery idioma notificaciones language notifications correo recuperación recovery email bloqueo intentos lockout dispositivo device",
    enlace: {
      ruta: "/settings/account",
      texto: { es: "Ir a «Mi cuenta»", en: "Go to “My account”" },
    },
  },
  {
    id: "mis-datos-baja",
    titulo: {
      es: "Descargar mis datos y darme de baja",
      en: "Download my data and delete my account",
    },
    resumen: {
      es: "Tus derechos sobre tus datos y cómo funciona la baja.",
      en: "Your rights over your data and how deletion works.",
    },
    cuerpo: {
      es: [
        "«Descargar mis datos» (en JSON o en CSV, para abrirlo en una hoja de cálculo) te da un archivo con lo que tienes en JHesclusa: tu cuenta, tus servidores y declaraciones y los nombres de tus tokens. Nunca incluye contraseñas ni los valores de tus tokens ni las credenciales de tus servidores.",
        "«Borrar mi cuenta» pide tu contraseña y programa la baja con 14 días de gracia: durante ese tiempo puedes cancelarla desde el aviso de la pantalla, que te dice cuántos días quedan. Pasado el plazo se eliminan tus datos; solo se conserva lo mínimo que exige la ley o que hace falta para defender reclamaciones.",
        "Si pasas 12 meses sin conectarte, la cuenta se da de baja automáticamente (te avisamos a los 11 meses).",
      ],
      en: [
        "“Download my data” (as JSON or CSV, to open in a spreadsheet) gives you a file with what you have in JHesclusa: your account, your servers and declarations and the names of your tokens. It never includes passwords, token values or your servers’ credentials.",
        "“Delete my account” asks for your password and schedules the deletion with a 14-day grace period: during that time you can cancel it from the notice on the screen, which tells you how many days are left. After that your data is erased; only the bare minimum required by law or needed to defend claims is kept.",
        "If you do not connect for 12 months, the account is deleted automatically (we warn you at 11 months).",
      ],
    },
    palabras:
      "datos exportar descargar borrar baja cuenta privacidad rgpd data export delete account privacy gdpr",
    enlace: {
      ruta: "/settings/privacy",
      texto: { es: "Ir a «Privacidad y datos»", en: "Go to “Privacy & data”" },
    },
  },
  {
    id: "contenido-ilicito",
    titulo: { es: "Avisar de contenido ilícito", en: "Report illegal content" },
    resumen: {
      es: "Cómo notificarnos algo que creas ilícito.",
      en: "How to tell us about something you believe is illegal.",
    },
    cuerpo: {
      es: [
        "Cualquier persona, tenga o no cuenta, puede avisarnos de contenido que crea ilícito desde el enlace «Denuncias» del pie de página: indica qué contenido es, dónde está y por qué es ilícito. Tus datos son opcionales; si das tu correo, te enviaremos el acuse de recibo y nuestra decisión.",
        "Una persona revisará cada aviso sin demora indebida. Los avisos de mala fe reiterados pueden ignorarse.",
      ],
      en: [
        "Anyone, with or without an account, can tell us about content they believe is illegal from the “Reports” link in the footer: say what the content is, where it is and why it is illegal. Your details are optional; if you give your email, we will send you the acknowledgement and our decision.",
        "A person will review each report without undue delay. Repeated bad-faith reports may be ignored.",
      ],
    },
    palabras: "denuncia denunciar notificar ilícito contenido abuso report illegal abuse dsa",
    enlace: {
      ruta: "/legal/denuncias",
      texto: { es: "Ir al formulario de denuncias", en: "Go to the reporting form" },
    },
  },
  {
    id: "invitar-personas",
    titulo: { es: "Invitar a personas", en: "Invite people" },
    resumen: {
      es: "Cómo funcionan el enlace, el código y los tipos de cuenta.",
      en: "How the link, the code and the account types work.",
    },
    cuerpo: {
      es: [
        "El registro es solo por invitación: la persona recibe un enlace por correo y tú le entregas por OTRO canal (mensaje, llamada, en persona) un código que solo ves una vez al crear la invitación. Si se pierde, puedes regenerarlo: el anterior deja de valer.",
        "Eliges cuántos días valen el enlace y el código (de 1 a 7). Puedes reenviar el enlace hasta 3 veces y revocar la invitación mientras esté pendiente.",
        "Puedes invitar como usuario normal o como administrador con permisos concretos (y una fecha de caducidad del permiso). El permiso entra en vigor cuando la persona se registra y activa la verificación en dos pasos.",
        "Si el correo es de una cuenta que se borró por un incumplimiento, está bloqueado y no se puede invitar. No tienes que saberlo de antemano: al crear la invitación se comprueba solo. Si eres el titular, verás por qué y desde cuándo, y el botón «Levantar el bloqueo y volver a invitar» (con motivo y tu contraseña); si el correo no está bloqueado, ese botón no aparece.",
      ],
      en: [
        "Registration is by invitation only: the person receives a link by email and you give them, through ANOTHER channel (message, call, in person), a code you only see once when you create the invitation. If it is lost you can regenerate it: the old one stops working.",
        "You choose how many days the link and code are valid (1 to 7). You can resend the link up to 3 times and revoke the invitation while it is pending.",
        "You can invite as a normal user or as an administrator with specific permissions (and an expiry date for the permission). The permission takes effect when the person registers and turns on two-step verification.",
        "If the email belongs to an account that was deleted for a breach, it is blocked and cannot be invited. You do not need to know this in advance: it is checked automatically when you create the invitation. If you are the owner, you will see why and since when, and the “Lift the block and invite again” button (with a reason and your password); if the email is not blocked, that button does not appear.",
      ],
    },
    palabras:
      "invitación invitar código enlace registro caducidad administrador bloqueado desbloquear invitation invite code link registration expiry blocked unblock",
    enlace: {
      ruta: "/admin/invitations",
      texto: { es: "Ir a «Invitaciones»", en: "Go to “Invitations”" },
    },
    requiere: "invitations_send",
  },
  {
    id: "moderacion",
    titulo: { es: "Revisar casos de moderación", en: "Review moderation cases" },
    resumen: {
      es: "Qué hacer con cada caso y cuándo se bloquea una cuenta.",
      en: "What to do with each case and when an account is blocked.",
    },
    cuerpo: {
      es: [
        "Cada detección del sistema suspende la cuenta de forma temporal y espera tu revisión: nada se bloquea de forma definitiva sin que una persona lo decida. Revisa primero los casos críticos y el resto sin demora indebida; los textos legales no prometen un plazo fijo a los usuarios.",
        "Con cada caso ves la regla que saltó, los avisos que ya tiene la cuenta, un extracto mínimo del contenido y la declaración de la persona, si la envió. Puedes marcarlo como falso positivo (se reactiva sin aviso), reactivar con aviso o bloquear la cuenta. La motivación es obligatoria y se comunica a la persona afectada.",
        "Al tercer aviso la cuenta debe bloquearse: la opción de reactivar con aviso deja de estar disponible.",
      ],
      en: [
        "Every detection by the system temporarily suspends the account and waits for your review: nothing is permanently blocked unless a person decides it. Review critical cases first and the rest without undue delay; the legal texts do not promise users a fixed deadline.",
        "With each case you see the rule that triggered, the warnings the account already has, a minimal excerpt of the content and the person’s statement, if they sent one. You can mark it as a false positive (reactivated with no warning), reactivate with a warning or block the account. The reason is mandatory and is communicated to the person concerned.",
        "At the third warning the account must be blocked: the option to reactivate with a warning is no longer available.",
      ],
    },
    palabras:
      "moderación caso aviso bloquear suspender falso positivo regla plazo moderation case warning block suspend false positive rule",
    enlace: {
      ruta: "/admin/moderation",
      texto: { es: "Ir a «Moderación»", en: "Go to “Moderation”" },
    },
    requiere: "moderation_view",
  },
  {
    id: "usuarios-permisos",
    titulo: {
      es: "Usuarios y permisos de administración",
      en: "Users and administration permissions",
    },
    resumen: {
      es: "Cómo delegar la administración de forma temporal.",
      en: "How to delegate administration temporarily.",
    },
    cuerpo: {
      es: [
        "Solo tú ves «Usuarios». Puedes buscar por nombre o correo y gestionar cada cuenta: dar el rol de administrador a alguien (con los permisos de invitar y/o moderar), cambiarlo o quitarlo cuando quieras.",
        "Pensado para delegar sin compartir tu contraseña: elige una fecha de caducidad del rol (con atajos de 1 semana, 1 mes o 3 meses) y el permiso se pierde solo, o revócalo al instante. Quien administra necesita la verificación en dos pasos.",
        "Por privacidad, solo ves quién es la persona, su rol y cuándo se conectó por última vez: nunca lo que hace en la plataforma ni sus servidores.",
      ],
      en: [
        "Only you see “Users”. You can search by name or email and manage each account: give someone the administrator role (with the permissions to invite and/or moderate), change it or remove it whenever you want.",
        "Designed to delegate without sharing your password: choose an expiry date for the role (with shortcuts for 1 week, 1 month or 3 months) and the permission ends by itself, or revoke it immediately. Whoever administers needs two-step verification.",
        "For privacy, you only see who the person is, their role and when they last connected: never what they do on the platform or their servers.",
      ],
    },
    palabras:
      "usuarios administrador permisos delegar caducidad rol buscar users administrator permissions delegate expiry role search",
    enlace: { ruta: "/admin/users", texto: { es: "Ir a «Usuarios»", en: "Go to “Users”" } },
    requiere: "owner",
  },
];
