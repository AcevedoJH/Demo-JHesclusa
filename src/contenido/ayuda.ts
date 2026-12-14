/**
 * Artículos de la AYUDA de la aplicación (pantalla «Ayuda», con buscador).
 *
 * Reglas para escribirlos (para no caer en redundancia):
 *  - Una sola fuente de verdad: lo que una pantalla ya explica de sobra (p. ej. el botón «Volver a
 *    pendiente») no se repite en un aviso de esa pantalla; la ayuda explica el «por qué» y el
 *    «cómo se hace paso a paso». Si una pantalla necesita una pista, enlaza aquí.
 *  - El comando de «Conectar Claude Code» vive SOLO en «Tokens y conexión» (es lo que se copia); aquí
 *    se explica cómo funciona el token y cómo se gestiona.
 *  - Los artículos de administración llevan `requiere`: quien no tiene el permiso NO los ve (ni
 *    sabe que existen), igual que el menú (doc 20 §3.10).
 *  - Cada artículo tiene `palabras` (en ambos idiomas) para que el buscador lo encuentre con otras
 *    palabras: «claude», «token», «contraseña»…
 */
import type { Requisito } from "@/lib/permisos";

export interface TextoDoble {
  es: string;
  en: string;
}

export interface ArticuloAyuda {
  id: string;
  titulo: TextoDoble;
  /** Frase corta que aparece bajo el título en la lista. */
  resumen: TextoDoble;
  /** Párrafos del artículo (cada elemento es un párrafo). */
  cuerpo: { es: string[]; en: string[] };
  /** Palabras clave extra para el buscador (se buscan en español e inglés). */
  palabras: string;
  /** Enlace a la pantalla de la que habla. */
  enlace?: { ruta: string; texto: TextoDoble };
  /** Si es de administración, qué hace falta para verlo. */
  requiere?: Requisito;
}

export const ARTICULOS_AYUDA: readonly ArticuloAyuda[] = [
  {
    id: "conectar-claude-code",
    titulo: { es: "Conectar Claude Code", en: "Connect Claude Code" },
    resumen: {
      es: "Cómo hace tu agente para usar tus servidores a través de JHesclusa.",
      en: "How your agent uses your servers through JHesclusa.",
    },
    cuerpo: {
      es: [
        "Claude Code se conecta a JHesclusa con SU PROPIA cuenta y SU PROPIA clave de Anthropic: JHesclusa nunca te pide ni guarda claves de Anthropic. Lo único que le das a Claude Code es un token de gateway, que le permite hablar con tus servidores a través del panel.",
        "1) En «Ajustes → Tokens y conexión» crea un token de gateway y cópialo: se muestra UNA sola vez. 2) En esa misma pantalla elige tu sistema operativo (Linux, macOS, Windows con PowerShell, o Windows con Git Bash/WSL) y el tipo de comando: «Sencillo» (más corto: cambias tú <TOKEN> por tu token) o «Con secretos ocultos» (la terminal te pide el token y lo que pegues no se ve en pantalla ni queda en el historial). 3) Copia el comando y ejecútalo en tu terminal. 4) En Claude Code escribe /mcp para comprobar que aparece conectado.",
        "Claude Code guarda el token en su propia configuración, así que no tienes que volver a pegarlo. JHesclusa solo guarda una huella del token (nunca el token entero): si lo pierdes, no se puede recuperar; revócalo y crea otro.",
        "Si sospechas que alguien tiene tu token, revócalo en «Ajustes → Tokens y conexión»: deja de valer al instante. Usa un token distinto por cada ordenador o agente para poder revocar solo el que haga falta.",
      ],
      en: [
        "Claude Code connects to JHesclusa with ITS OWN account and ITS OWN Anthropic key: JHesclusa never asks for or stores Anthropic keys. The only thing you give Claude Code is a gateway token, which lets it talk to your servers through the panel.",
        "1) In “Settings → Tokens & connection” create a gateway token and copy it: it is shown only ONCE. 2) On that same screen pick your operating system (Linux, macOS, Windows with PowerShell, or Windows with Git Bash/WSL) and the command type: “Simple” (shorter: you replace <TOKEN> with your token yourself) or “With hidden secrets” (the terminal asks for the token and what you paste is not shown on screen or kept in the history). 3) Copy the command and run it in your terminal. 4) In Claude Code type /mcp to check it shows as connected.",
        "Claude Code keeps the token in its own configuration, so you do not have to paste it again. JHesclusa only stores a fingerprint of the token (never the whole token): if you lose it, it cannot be recovered; revoke it and create another one.",
        "If you suspect someone has your token, revoke it in “Settings → Tokens & connection”: it stops working immediately. Use a different token for each computer or agent so you can revoke only the one you need.",
      ],
    },
    palabras:
      "claude code terminal comando mcp agente conectar conexión anthropic clave command connect agent",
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
      es: "Español o inglés, claro u oscuro, idioma de los correos y avisos de confirmación.",
      en: "Spanish or English, light or dark, email language and confirmation prompts.",
    },
    cuerpo: {
      es: [
        "JHesclusa está en español e inglés y tiene tema claro y oscuro (o el del sistema). Puedes cambiarlos cuando quieras desde la cabecera o desde «Ajustes → Preferencias»; se acuerda de tu elección en ese navegador.",
        "En «Ajustes → Preferencias» también eliges el idioma de los correos que te enviamos (recuperar la contraseña, avisos de seguridad…), cuándo quieres que te pida confirmación antes de ciertas acciones y cuántos días se conservan las publicaciones en la papelera.",
        "La aplicación está pensada para usarse con teclado y lector de pantalla (pauta WCAG 2.2 AA).",
      ],
      en: [
        "JHesclusa is available in Spanish and English and has light and dark themes (or your system’s). You can change them whenever you like from the header or from “Settings → Preferences”; your choice is remembered in that browser.",
        "In “Settings → Preferences” you also choose the language of the emails we send you (password recovery, security notices…), when you want to be asked for confirmation before certain actions, and how many days posts are kept in the trash.",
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
        "Hoy es un ejemplo de lo que vendrá: el servidor real se construirá más adelante.",
      ],
      en: [
        "From the “MCP catalog” you can configure the multi-purpose server: choose the modules you need (Instagram, outgoing webhook, API lookup, notes and reminders) and your agent will only see the tools of the modules you turn on.",
        "Secret data (tokens, keys) is stored encrypted, used only for your calls and never mixed with other people’s. While you type them they are hidden; the “Show” button reveals them for a few seconds so you can check you pasted them correctly.",
        "Today it is an example of what is coming: the real server will be built later.",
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
    id: "mi-cuenta",
    titulo: { es: "Seguridad de mi cuenta", en: "My account security" },
    resumen: {
      es: "Contraseña, verificación en dos pasos, passkeys y sesiones.",
      en: "Password, two-step verification, passkeys and sessions.",
    },
    cuerpo: {
      es: [
        "En «Ajustes → Mi cuenta» puedes cambiar tu contraseña (al hacerlo se cierran las demás sesiones), activar la verificación en dos pasos y añadir passkeys.",
        "Al activar la verificación en dos pasos eliges el método. «Aplicación autenticadora» (recomendado): escaneas un código QR con tu aplicación (o escribes la clave a mano si no puedes escanearlo) y se te muestran 10 códigos de recuperación, una sola vez: guárdalos en un lugar seguro; cada uno sirve una vez, por si pierdes el acceso a tu aplicación.",
        "«Código por correo» (solo para usuarios normales): al entrar, tras la contraseña, te mandamos a tu correo un código de 6 dígitos de un solo uso que caduca a los 10 minutos (puedes pedir otro). No hay códigos de recuperación: tu correo es la recuperación, así que protégelo bien. Este método no vale para añadir servidores externos, crear tokens de acceso ni recibir permisos de administración: para eso hace falta la aplicación autenticadora. Si pierdes el acceso a tu segundo factor, escribe a soporte: el titular comprobará tu identidad y podrá reiniciártelo.",
        "Si cambias de correo, el nuevo queda pendiente hasta que abras el enlace que te enviamos; tu correo anterior recibe un aviso con un enlace para revertir el cambio durante 7 días.",
        "Puedes ver tus sesiones abiertas y cerrar las demás en cualquier momento.",
        "Te recomendamos añadir un correo de recuperación (en «Mi cuenta», es opcional): un segundo correo tuyo, que confirmas con un enlace, para recuperar el acceso si pierdes el principal. Si usas el mismo que el de acceso, también vale. Al pedir recuperar la contraseña, el enlace va al correo que escribas y una copia al otro.",
        "Si alguien falla la contraseña varias veces seguidas, la cuenta se bloquea un rato: la pantalla te dice cuánto falta con una cuenta atrás. Si los fallos llegan a 10 seguidos (bloqueo de 5 minutos), además te avisamos por correo. Si entras desde un navegador que no reconocemos, también te mandamos un aviso.",
        "En «Ajustes → Preferencias» puedes elegir el idioma de las notificaciones por correo (español o inglés). Si no eliges, usamos el idioma que ves en pantalla y, en los avisos del sistema, el español.",
      ],
      en: [
        "In “Settings → My account” you can change your password (the other sessions are closed when you do), turn on two-step verification and add passkeys.",
        "When you turn on two-step verification you choose the method. “Authenticator app” (recommended): you scan a QR code with your app (or type the key by hand if you cannot scan it) and you are shown 10 recovery codes, only once: keep them somewhere safe; each works once, in case you lose access to your app.",
        "“Code by email” (regular users only): when you sign in, after the password, we email you a single-use 6-digit code that expires after 10 minutes (you can ask for another). There are no recovery codes: your email is the recovery, so protect it well. This method is not valid for adding external servers, creating access tokens or receiving administration permissions: those need the authenticator app. If you lose access to your second factor, write to support: the owner will verify your identity and can reset it for you.",
        "If you change your email, the new one stays pending until you open the link we send you; your old email gets a notice with a link to undo the change for 7 days.",
        "You can see your open sessions and close the others at any time.",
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
        "«Descargar mis datos (JSON)» te da un archivo con lo que tienes en JHesclusa: tu cuenta, tus servidores y declaraciones y los nombres de tus tokens. Nunca incluye contraseñas ni los valores de tus tokens ni las credenciales de tus servidores.",
        "«Borrar mi cuenta» pide tu contraseña y programa la baja con 14 días de gracia: durante ese tiempo puedes cancelarla desde el aviso de la pantalla. Pasado el plazo se eliminan tus datos; solo se conserva lo mínimo que exige la ley o que hace falta para defender reclamaciones.",
        "Si pasas 12 meses sin conectarte, la cuenta se da de baja automáticamente (te avisamos a los 11 meses).",
      ],
      en: [
        "“Download my data (JSON)” gives you a file with what you have in JHesclusa: your account, your servers and declarations and the names of your tokens. It never includes passwords, token values or your servers’ credentials.",
        "“Delete my account” asks for your password and schedules the deletion with a 14-day grace period: during that time you can cancel it from the notice on the screen. After that your data is erased; only the bare minimum required by law or needed to defend claims is kept.",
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
      ],
      en: [
        "Registration is by invitation only: the person receives a link by email and you give them, through ANOTHER channel (message, call, in person), a code you only see once when you create the invitation. If it is lost you can regenerate it: the old one stops working.",
        "You choose how many days the link and code are valid (1 to 7). You can resend the link up to 3 times and revoke the invitation while it is pending.",
        "You can invite as a normal user or as an administrator with specific permissions (and an expiry date for the permission). The permission takes effect when the person registers and turns on two-step verification.",
      ],
    },
    palabras:
      "invitación invitar código enlace registro caducidad administrador invitation invite code link registration expiry",
    enlace: {
      ruta: "/admin/invitations",
      texto: { es: "Ir a «Invitaciones»", en: "Go to “Invitations”" },
    },
    requiere: "invitations",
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
    requiere: "moderation",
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
