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

const { nombre, nif, municipio, direccion, correoContacto } = TITULAR;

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
        titulo: "Quién es el responsable",
        texto: `El responsable del tratamiento de tus datos personales es ${nombre}, persona física, con NIF ${nif} y domicilio en ${direccion}. Puedes escribirle a ${correoContacto}: es el punto de contacto para ejercer tus derechos y para cualquier duda sobre esta política.\n\nNo hay delegado de protección de datos, porque la normativa no lo exige a esta escala.\n\nEsta política cubre JHesclusa (el panel, su pasarela con tu agente y las páginas públicas de este sitio). No cubre el portafolio personal del titular ni los servicios de otras empresas que puedes conectar o usar junto a JHesclusa (Instagram, Claude, servidores MCP externos, tu proveedor de acceso): cada uno tiene su propia política, y más abajo te explicamos qué ve cada uno.`,
        normas: ["rgpd", "lopdgdd"],
      },
      {
        titulo: "Lo esencial, en pocas palabras",
        texto:
          "• JHesclusa es un panel gratuito, solo para mayores de 18 años, con el que revisas y apruebas lo que tu agente de IA propone publicar.\n• No guardamos el contenido de tus publicaciones: vive en tu propio servidor MCP y el panel solo lo muestra mientras lo revisas.\n• No pedimos ni guardamos tus credenciales de Instagram o Meta ni de Anthropic (Claude). Las llamadas de tu agente llegan al panel con una clave propia de JHesclusa, de la que solo conservamos una huella.\n• No usamos analítica ni publicidad, no vendemos tus datos y no los empleamos para entrenar modelos de IA.\n• Guardamos solo lo necesario para que la cuenta funcione, sea segura y podamos demostrar que cumplimos la ley. Abajo tienes el detalle, dato por dato.",
        normas: [],
      },
      {
        titulo: "Qué datos tratamos, para qué, con qué base y cuánto tiempo",
        texto:
          "Los datos de cuenta son necesarios para darte el servicio: sin ellos no podemos crearla. No tratamos ningún dato basándonos en tu consentimiento; si algún día lo hiciéramos, te lo pediríamos aparte y podrías retirarlo cuando quisieras.\n\n• Cuenta y acceso: tu correo, tu nombre, tu rol, tu contraseña (guardada solo como una huella irreversible) y los datos de la verificación en dos pasos. Sirven para crear y gestionar tu cuenta. Base: ejecución del servicio que solicitas (RGPD, art. 6.1.b). Plazo: mientras la cuenta esté activa y 30 días más.\n• Sesiones y seguridad: el identificador de tu sesión, tu dirección IP, el navegador que usas, las fechas de acceso y los intentos fallidos. Sirven para proteger tu cuenta y detectar abusos. Base: interés legítimo en la seguridad del servicio (art. 6.1.f). Plazo: las sesiones, hasta que la cierres y 30 días más; los registros de acceso y seguridad, 90 días.\n• Registro de actividad de la cuenta: qué acción importante se hizo (por ejemplo, crear un token o aprobar una publicación), cuándo, sobre qué servidor y desde qué IP. Sirve para trazabilidad y seguridad. Base: interés legítimo y obligación de seguridad (art. 32). Plazo: 12 meses.\n• Servidores MCP que conectas: su nombre, dirección, tipo y estado, y las credenciales que nos das para llamarlos (guardadas cifradas). Sirven para prestarte el servicio. Base: ejecución del servicio (art. 6.1.b). Plazo: mientras el servidor siga conectado a tu cuenta.\n• Claves de acceso de tu agente (tokens): solo guardamos una huella del token, nunca su valor. Del uso guardamos qué herramienta se llamó, cuándo, con qué resultado y cuánto tardó; nunca los contenidos ni los argumentos. Base: ejecución del servicio y seguridad (art. 6.1.b y 6.1.f). Plazo: el token, hasta que lo revoques y 30 días más; la actividad, 90 días.\n• Papelera de publicaciones: la referencia de lo que envías a la papelera, para que puedas recuperarlo si fue un error. Base: ejecución del servicio (art. 6.1.b). Plazo: 30 días por defecto; puedes cambiarlo hasta un máximo de 90. Después se borra de forma definitiva.\n• Declaración de confianza de un servidor externo: quién la firmó, sobre qué servidor, qué versión del texto, tu IP, tu navegador y la fecha, con un sello que evita que se altere. Sirve para acreditar que elegiste y confiaste en un servidor de terceros. Base: interés legítimo en acreditar tu decisión y en defender posibles reclamaciones (art. 6.1.f). Plazo: mientras exista tu cuenta y, después, el tiempo en que podrían exigirse responsabilidades.\n• Edad: la fecha de nacimiento que declaras, la fecha y hora, la versión del texto aceptado y tu IP. No pedimos ni guardamos documentos de identidad. Sirve para comprobar el mínimo de 18 años y conservar la constancia de tu declaración. Base: interés legítimo y defensa de reclamaciones (art. 6.1.f). Plazo: mientras exista tu cuenta y, después, el tiempo en que podrían exigirse responsabilidades.\n• Moderación: el estado de tu cuenta, los avisos que hayas recibido (de 0 a 3), la versión y fecha de los términos que aceptaste, las denuncias y apelaciones, y los eventos de moderación (una huella del contenido y, solo si es grave, un extracto mínimo). Sirve para aplicar las normas con garantías y acreditar que actuamos con diligencia. Base: interés legítimo y cumplimiento de obligaciones legales (art. 6.1.f y 6.1.c). Plazo: el estado y los avisos, mientras exista la cuenta; los eventos de moderación, 12 meses.\n• Contacto y denuncias: tu correo, el asunto y el mensaje que nos envías. Sirven solo para responderte. Base: interés legítimo en atender tu consulta y, en las denuncias, obligación legal (art. 6.1.f y 6.1.c). Plazo: el necesario para atenderte y, después, bloqueado durante los plazos en que podrían exigirse responsabilidades.\n• Copias de seguridad: una copia cifrada de la base de datos, para poder recuperar el servicio ante un fallo. Base: interés legítimo en la continuidad del servicio (art. 6.1.f). Plazo: se rotan de forma escalonada y duran como máximo unos 95 días.\n• Preferencias de interfaz (tema e idioma): se guardan en tu propio navegador, no en nuestros servidores.",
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
        titulo: "Tus publicaciones y los datos de otras personas",
        texto:
          "Lo que tu agente propone y tú publicas es tu contenido y es responsabilidad tuya. Si en tus textos o imágenes aparecen datos de otras personas, eres tú quien decide cómo se tratan y quien debe contar con una base legal para ello. Respecto a ese contenido, JHesclusa solo actúa como intermediario técnico, por tu cuenta y siguiendo tus instrucciones (encargado del tratamiento, con las obligaciones del artículo 28 del RGPD que se recogen en los Términos de uso). No usamos ese contenido para ningún otro fin.\n\nNo envíes datos de salud ni otros datos especialmente protegidos de terceras personas si no tienes una base legal válida para hacerlo.",
        normas: ["rgpd"],
      },
      {
        titulo: "Servicios de terceros que tú eliges",
        texto:
          "• Servidores MCP externos: son de otras personas o empresas. Lo que tú o tu agente les enviéis lo tratan ellos con su propia política; no son encargados nuestros. Por eso, antes de añadirlos, firmas una declaración de confianza.\n• Instagram (Meta): tu servidor MCP publica en tu cuenta de Instagram con las credenciales que tú le das. JHesclusa no las ve ni las guarda. Meta es un responsable independiente.\n• Claude (Anthropic): usas Claude Code con tu propia suscripción. JHesclusa solo recibe las llamadas que Claude Code hace a nuestra pasarela y nunca recibe, pide ni guarda tus credenciales de Anthropic. Anthropic es un responsable independiente de lo que escribas en Claude.\n\nHesclusa no está afiliada, patrocinada ni respaldada por Meta, Instagram, Anthropic ni Claude, cuyos nombres son marcas de sus titulares y se usan solo para describir con qué funciona.",
        normas: [],
      },
      {
        titulo: "Quién más accede a tus datos",
        texto:
          "• Cloudflare: nos da el túnel de acceso, el DNS y el control de acceso, y aloja el guardián de secretos y las copias de seguridad cifradas. Como termina el cifrado en su red, puede ver el tráfico que pasa por ella. Actúa como encargado nuestro.\n• Nuestro servidor: el panel y su base de datos funcionan en un servidor del propio titular, en España.\n• Proveedor de correo electrónico: enviará las invitaciones, los avisos y los correos de recuperación de contraseña. Actúa como encargado nuestro, con el contrato que exige el artículo 28 del RGPD.\n• Proveedores de acceso (Google, Microsoft, GitHub) y reCAPTCHA: se explican en sus secciones.\n\nNo vendemos ni cedemos tus datos a nadie con fines comerciales. Solo los comunicamos a una autoridad cuando una norma nos obliga a ello.",
        normas: ["rgpd"],
      },
      {
        titulo: "Transferencias fuera de la Unión Europea",
        texto:
          "Algunos de los proveedores citados (Cloudflare, Google, Microsoft, GitHub) pueden tratar datos en Estados Unidos u otros países. Cuando ocurre, la transferencia se ampara en las garantías del capítulo V del RGPD: una decisión de adecuación (el Marco de Privacidad de Datos UE–EE. UU., para las empresas que están adheridas) o las cláusulas contractuales tipo de la Comisión Europea. Puedes pedirnos más información en el correo de contacto.",
        normas: ["rgpd"],
      },
      {
        titulo: "Decisiones automatizadas y moderación",
        texto:
          "Para proteger el servicio y a terceros, el contenido en tránsito se analiza de forma automática. Si el sistema detecta contenido no permitido, puede suspender tu cuenta de forma temporal de manera automática. Ninguna cuenta se bloquea de forma definitiva sin que una persona revise antes el caso, y siempre se te informa de qué ha pasado, por qué y cómo reclamar.\n\nTienes derecho a que una persona intervenga, a expresar tu punto de vista y a impugnar la decisión, escribiendo a " +
          correoContacto +
          " o por el formulario de reclamaciones. Los avisos y los criterios de moderación se explican en los Términos de uso.",
        normas: ["rgpd"],
      },
      {
        titulo: "Edad mínima",
        texto:
          "JHesclusa es solo para mayores de 18 años. No está dirigida a menores y no tratamos de forma consciente datos suyos. Por eso, al registrarte declaras tu fecha de nacimiento. Si descubrimos que una cuenta pertenece a una persona menor de 18 años, la bloqueamos y borramos sus datos, salvo los que haya que conservar para defendernos de reclamaciones.",
        normas: ["lopdgdd"],
      },
      {
        titulo: "Cómo protegemos tus datos",
        texto:
          "• Las credenciales de tus servidores se guardan cifradas, y las contraseñas y los tokens solo como huellas irreversibles.\n• Las comunicaciones van cifradas, el servidor no tiene puertos abiertos hacia Internet y el panel solo sale a Internet por una red filtrada que le impide alcanzar redes internas.\n• Exigimos verificación en dos pasos, limitamos los intentos de acceso y las peticiones, y registramos lo importante sin guardar secretos.\n• Las copias de seguridad van cifradas.\n\nSi hubiera una brecha de seguridad que te afectara, la comunicaríamos a la Agencia Española de Protección de Datos en un máximo de 72 horas cuando haya riesgo para ti y te avisaríamos directamente si el riesgo fuera alto.",
        normas: ["rgpd"],
      },
      {
        titulo: "Borrar tu cuenta y tus datos",
        texto:
          "Puedes pedir el borrado de tu cuenta desde el propio panel. Tiene 14 días de gracia, en los que puedes cancelarlo. Pasado ese plazo se borran tus datos. Desaparecen también de las copias de seguridad al rotarse (hasta unos 95 días). Solo conservamos, bloqueado, lo estrictamente necesario para cumplir una obligación legal o defendernos de reclamaciones, y solo durante el tiempo en que podrían exigirse responsabilidades.",
        normas: ["rgpd"],
      },
      {
        titulo: "Tus derechos y cómo ejercerlos",
        texto:
          "Tienes derecho a:\n\n• Acceder a tus datos y obtener una copia (puedes descargar los datos de tu cuenta en formato JSON desde el panel).\n• Rectificarlos si son inexactos.\n• Pedir su supresión.\n• Limitar su tratamiento en los casos que prevé la ley.\n• Oponerte al tratamiento basado en nuestro interés legítimo.\n• Recibirlos en un formato estructurado y de uso común (portabilidad).\n• No ser objeto de decisiones basadas únicamente en tratamientos automatizados que te afecten significativamente, sin intervención humana.\n\n" +
          `Para ejercerlos, escribe a ${correoContacto} desde la dirección de tu cuenta. Responderemos en un máximo de un mes, ampliable en dos meses más si la solicitud es compleja, y no te cobraremos nada. Si tenemos dudas razonables sobre quién eres, podremos pedirte que lo acredites.\n\nSi crees que no hemos atendido bien tus derechos, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).`,
        normas: ["rgpd", "lopdgdd"],
      },
      {
        titulo: "Cookies y almacenamiento local",
        texto:
          "Solo usamos una cookie técnica de sesión y guardamos en tu navegador tus preferencias de tema e idioma. No hay cookies de analítica ni de publicidad. El detalle está en la política de cookies.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cambios en esta política",
        texto:
          "Si cambiamos algo que te afecte de forma significativa, te lo diremos con antelación en el panel o por correo. La fecha de la última actualización figura al principio de esta página.",
        normas: [],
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
          "Al pulsar el botón de un proveedor sales un momento a su página para identificarte. Las cookies que use esa página las establece el proveedor, no nosotros, y se rigen por su política de cookies. En JHesclusa solo guardamos nuestra cookie técnica de sesión.",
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
        titulo: "Requisitos del contenido para Instagram",
        texto:
          "JHesclusa envía tus publicaciones a Instagram a la hora programada, y Instagram solo las publica si cumplen sus requisitos técnicos. Por eso el panel no te deja aprobar contenido que Instagram no aceptaría. Resumen según la documentación de Meta, revisada el 1 de diciembre de 2026 (puede cambiar): FOTOS: solo JPEG, máximo 8 MB, relación de aspecto entre 4:5 y 1,91:1. REELS (vídeo): MP4 o MOV, códec H.264 o HEVC, de 3 segundos a 15 minutos, máximo 300 MB, de 23 a 60 fotogramas por segundo; se recomienda 9:16. STORIES: foto JPEG (máximo 8 MB) o vídeo MP4/MOV de 3 a 60 segundos y máximo 100 MB; no admiten texto, texto alternativo ni enlaces. TEXTO: máximo 2200 caracteres, 30 hashtags y 20 menciones; el texto alternativo (máximo 1000 caracteres) solo vale en fotos. LÍMITE: Instagram permite como máximo 50 publicaciones por cuenta cada 24 horas. DÓNDE ALOJAR LOS ARCHIVOS: en una dirección pública de internet que empiece por https://, que lleve directamente al archivo (terminada en .jpg, .jpeg, .mp4 o .mov), con solo caracteres ASCII, sin usuario ni contraseña, sin redirecciones y accesible hasta que Instagram lo descargue. No se admiten enlaces de Google Drive, Dropbox, OneDrive, WeTransfer o similares, ni direcciones internas o privadas. JHesclusa no garantiza que Instagram publique si cambia sus reglas o rechaza el contenido por otros motivos (normas de la comunidad, música con derechos de autor, etc.).",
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
          "When you press a provider’s button you briefly leave for its page to identify yourself. Any cookies that page uses are set by the provider, not by us, and follow its cookie policy. On JHesclusa we only keep our own technical session cookie.",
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
        titulo: "Content requirements for Instagram",
        texto:
          "JHesclusa sends your posts to Instagram at the scheduled time, and Instagram only publishes them if they meet its technical requirements. That is why the panel does not let you approve content Instagram would not accept. Summary based on Meta’s documentation, reviewed on 1 December 2026 (it may change): PHOTOS: JPEG only, up to 8 MB, aspect ratio between 4:5 and 1.91:1. REELS (video): MP4 or MOV, H.264 or HEVC codec, from 3 seconds to 15 minutes, up to 300 MB, 23 to 60 frames per second; 9:16 is recommended. STORIES: JPEG photo (up to 8 MB) or MP4/MOV video of 3 to 60 seconds and up to 100 MB; they do not support text, alt text or links. TEXT: up to 2200 characters, 30 hashtags and 20 mentions; alt text (up to 1000 characters) only applies to photos. LIMIT: Instagram allows at most 50 posts per account every 24 hours. WHERE TO HOST FILES: at a public internet address starting with https://, pointing directly to the file (ending in .jpg, .jpeg, .mp4 or .mov), with ASCII characters only, no username or password, no redirects, and available until Instagram downloads it. Links from Google Drive, Dropbox, OneDrive, WeTransfer or similar, and internal or private addresses, are not accepted. JHesclusa does not guarantee that Instagram will publish if it changes its rules or rejects the content for other reasons (community guidelines, copyrighted music, etc.).",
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
