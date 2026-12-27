/**
 * Content of the legal pages (structural draft).
 * Each page is composed of sections with a title, a text and the rules it cites.
 * Rules are indicated by registry KEY (normas.ts): the screen turns them
 * into direct links to the official text.
 * The owner's data comes from configuracion/titular.ts, never written here.
 * These texts are a sample draft: they will be written and reviewed by a professional before publishing.
 */
import { TITULAR } from "@/configuracion/titular";
import type { Idioma } from "@/lib/preferencias";
import type { ClaveNorma } from "./normas";

/** The four legal pages, with the name of their route (/legal/<key>). */
export type ClaveLegal = "aviso" | "privacidad" | "cookies" | "terminos" | "accesibilidad";
export const CLAVES_LEGALES: readonly ClaveLegal[] = [
  "aviso",
  "privacidad",
  "cookies",
  "terminos",
  "accesibilidad",
];

/**
 * Version date of each legal document (YYYY-MM-DD format), single and the same in Spanish and English.
 * The screen shows it in each language's format. While it is `null`, "pending
 * publication" is shown. All are 2026-12-14 (the day the site opened); when a
 * document changes, only its date is changed and it appears by itself in both languages. Change the date ONLY of the documents that change.
 */
export const FECHAS_LEGALES: Record<ClaveLegal, string | null> = {
  aviso: "2026-12-14",
  privacidad: "2026-12-22", // added agent connections through OAuth (ChatGPT)
  cookies: "2026-12-17", // added "Controls side" (jah-menu-lado)
  terminos: "2026-12-21",
  accesibilidad: "2026-12-14",
};

export interface SeccionLegal {
  titulo: string;
  texto: string;
  /** Rules cited in this section (shown as links). */
  normas: readonly ClaveNorma[];
}

export interface ContenidoLegal {
  titulo: string;
  secciones: readonly SeccionLegal[];
}

/** Returns all the legal pages in the requested language. */
export function contenidoLegal(idioma: Idioma): Record<ClaveLegal, ContenidoLegal> {
  return idioma === "en" ? EN : ES;
}

const { nombre, nif, direccion, correoContacto } = TITULAR;

const ES: Record<ClaveLegal, ContenidoLegal> = {
  aviso: {
    titulo: "Aviso legal",
    secciones: [
      {
        titulo: "Titular del servicio",
        texto: `En cumplimiento del artículo 10 de la Ley 34/2002 (LSSI-CE), se informa de que este servicio, JHesclusa, es titularidad de:\n\n• Titular: ${nombre}, persona física.\n• NIF: ${nif}.\n• Domicilio: ${direccion}.\n• Correo de contacto: ${correoContacto}.\n\nEl titular no es sociedad ni está inscrito en ningún registro mercantil, y no ejerce con este servicio ninguna actividad económica: es gratuito y sin ánimo de lucro.\n\nPunto de contacto único (Reglamento (UE) 2022/2065, arts. 11 y 12): las autoridades de los Estados miembros, la Comisión Europea y las personas que usan el servicio pueden comunicarse directamente con el titular en ${correoContacto}, en español o en inglés.`,
        normas: ["lssi"],
      },
      {
        titulo: "Objeto del servicio",
        texto:
          "JHesclusa es un panel para conectar un agente de inteligencia artificial mediante servidores MCP, revisar y aprobar las publicaciones de Instagram que el agente propone y programar su envío. Es un proyecto personal del titular, independiente de Meta, Instagram, Anthropic y Claude. Su funcionamiento detallado está en los [términos de uso](/legal/terminos).",
        normas: [],
      },
      {
        titulo: "Condiciones de acceso y uso",
        texto:
          "El registro es solo por invitación y exclusivamente para mayores de 18 años. El acceso y el uso del servicio atribuyen la condición de usuario y suponen la aceptación de los [términos de uso](/legal/terminos) y de la [política de privacidad](/legal/privacidad). El usuario se compromete a usar el servicio conforme a la ley, a la buena fe y a esos términos, y a no emplearlo para fines ilícitos.",
        normas: ["lssi", "condicionesGenerales"],
      },
      {
        titulo: "Propiedad intelectual e industrial",
        texto:
          "El código, el diseño, los textos, el logotipo y la marca JHesclusa pertenecen al titular, que se reserva todos los derechos. Que el código sea visible, si llegara a serlo, no concede licencia alguna para copiarlo, modificarlo, distribuirlo ni explotarlo. Las marcas y nombres de terceros (Meta, Instagram, Anthropic, Claude, Google, Microsoft, GitHub, Cloudflare y otros) pertenecen a sus titulares y se citan solo de forma descriptiva, sin que implique afiliación ni aval.\n\nEl contenido que el usuario gestiona sigue siendo suyo (ver los [términos de uso](/legal/terminos)). Si crees que algo del servicio infringe tus derechos, escríbenos a " +
          correoContacto +
          " o usa el formulario de [denuncias](/legal/denuncias).",
        normas: ["trlpi", "marcas"],
      },
      {
        titulo: "Exclusión de garantías y responsabilidad",
        texto:
          "El servicio se ofrece «tal cual» y con el mejor esfuerzo, sin garantía de disponibilidad ininterrumpida ni de ausencia de errores, y depende en parte de terceros (Instagram, proveedores de infraestructura) que el titular no controla. En la medida en que permite la ley, el titular no responde de los daños derivados de interrupciones, del contenido que aprueban los usuarios, de servidores MCP externos o de decisiones de terceros. Nada de esto limita los derechos que la ley reconoce a los consumidores ni la responsabilidad que no se puede excluir. El detalle está en los [términos de uso](/legal/terminos).",
        normas: ["trlgdcu"],
      },
      {
        titulo: "Enlaces a terceros",
        texto:
          "El servicio puede enlazar a páginas de terceros (por ejemplo, las normas citadas o los servicios de Google, Microsoft, GitHub o Meta). El titular no controla esos sitios ni responde de su contenido o de sus políticas; revisa sus condiciones antes de usarlos.",
        normas: ["lssi"],
      },
      {
        titulo: "Protección de datos y cookies",
        texto:
          "El tratamiento de datos personales se explica en la [política de privacidad](/legal/privacidad) y el uso de cookies y almacenamiento local, en la [política de cookies](/legal/cookies).",
        normas: ["rgpd"],
      },
      {
        titulo: "Ley aplicable y jurisdicción",
        texto:
          "Este aviso y el uso del servicio se rigen por la ley española. Si eres consumidor, conservas los derechos que la ley te reconoce, incluido el de acudir a los tribunales que te correspondan por tu domicilio. Para cualquier duda o reclamación, escríbenos primero a " +
          correoContacto +
          ".",
        normas: ["trlgdcu"],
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
          "• JHesclusa es un panel gratuito, solo para mayores de 18 años, con el que revisas y apruebas lo que tu agente de IA propone publicar.\n• Con tus propios servidores MCP, el contenido de tus publicaciones vive en ellos y el panel solo lo muestra mientras lo revisas. Si usas el servidor multiuso de JHesclusa (opcional), lo que tu agente propone se guarda en cola en nuestro servidor hasta que lo apruebas o lo rechazas, y se borra en los plazos que verás abajo.\n• No pedimos ni guardamos tus credenciales de Anthropic (Claude). Las llamadas de tu agente llegan al panel con una clave propia de JHesclusa, de la que solo conservamos una huella. Las credenciales de Instagram o Meta las gestionas tú en tus servidores; solo si activas esa función en el servidor multiuso de JHesclusa nos entregas tu token de Instagram, que guardamos cifrado.\n• No usamos analítica ni publicidad, no vendemos tus datos y no los empleamos para entrenar modelos de IA.\n• Guardamos solo lo necesario para que la cuenta funcione, sea segura y podamos demostrar que cumplimos la ley. Abajo tienes el detalle, dato por dato.",
        normas: [],
      },
      {
        titulo: "Qué datos tratamos, para qué, con qué base y cuánto tiempo",
        texto:
          "Los datos de cuenta son necesarios para darte el servicio: sin ellos no podemos crearla. No tratamos ningún dato basándonos en tu consentimiento; si algún día lo hiciéramos, te lo pediríamos aparte y podrías retirarlo cuando quisieras.\n\n• Cuenta y acceso: tu correo, tu nombre de usuario, tu avatar prediseñado, tu rol, tu contraseña (guardada solo como una huella irreversible) y los datos de la verificación en dos pasos. Sirven para crear y gestionar tu cuenta. Base: ejecución del servicio que solicitas (RGPD, art. 6.1.b). Plazo: mientras la cuenta esté activa y 30 días más.\n• Nombre completo real: lo indicas al registrarte, junto con la declaración firmada de que es verdadero y es tuyo (con su fecha y la versión de los textos). Lo usamos SOLO para moderación y para atender requerimientos legales: no se muestra a nadie (solo lo ve el titular al gestionar una cuenta), no se usa para publicidad ni para ningún otro fin, y solo podrá facilitarse a las autoridades competentes cuando la ley lo exija. Base: interés legítimo en la seguridad y la moderación del servicio (art. 6.1.f) y cumplimiento de obligaciones legales (art. 6.1.c). Plazo: mientras la cuenta esté activa y 30 días más (más tiempo solo si hay una medida de moderación o un procedimiento abierto, en los plazos de la sección de moderación). No hacemos verificación de identidad: el nombre es el que declaras.\n• Sesiones y seguridad: el identificador de tu sesión, tu dirección IP, el navegador que usas, las fechas de acceso y los intentos fallidos. Sirven para proteger tu cuenta y detectar abusos. Base: interés legítimo en la seguridad del servicio (art. 6.1.f). Plazo: las sesiones, hasta que la cierres y 30 días más; los registros de acceso y seguridad, 90 días. Si hay varios intentos fallidos seguidos contra tu cuenta, la bloqueamos un rato (y, si llegan a 10 seguidos, te avisamos también por correo). Esos intentos quedan anotados en un registro de seguridad (con la fecha y la IP de quien lo intentó; nunca lo que se escribió). Ese registro no forma parte de la descarga de tus datos (lo generan en parte terceros), pero puedes pedirnos información sobre él escribiéndonos. Solo lo consulta el titular del servicio, para atender tus peticiones, resolver dudas o investigar incidentes de seguridad, y cada consulta queda anotada.\n• Navegadores conocidos: para avisarte si alguien entra desde un navegador nuevo, tras iniciar sesión guardamos en tu navegador una cookie aleatoria y, en nuestro servidor, solo una huella de ella y un resumen del navegador («Firefox en Linux»); no guardamos la IP ni el texto completo del navegador. Si entras desde uno que no reconocemos y ya tenías otros, te mandamos un correo. Base: interés legítimo en la seguridad de tu cuenta (art. 6.1.f). Plazo: mientras exista la cuenta; puedes cerrar tus sesiones desde «Mi cuenta».\n• Correo de recuperación (opcional): un segundo correo que tú eliges para recuperar el acceso y recibir copia de los avisos de seguridad. Solo se usa tras confirmarlo con un enlace que te enviamos. Base: ejecución del servicio y seguridad (art. 6.1.b y 6.1.f). Plazo: hasta que lo quites o se borre la cuenta.\n• Idioma de las notificaciones (opcional): el idioma en que prefieres recibir los correos. Base: ejecución del servicio (art. 6.1.b). Plazo: mientras exista la cuenta.\n• Registro de actividad de la cuenta: qué acción importante se hizo (por ejemplo, crear un token o aprobar una publicación), cuándo, sobre qué servidor y desde qué IP. Sirve para trazabilidad y seguridad. Base: interés legítimo y obligación de seguridad (art. 32). Plazo: 12 meses.\n• Servidores MCP que conectas: su nombre, dirección, tipo y estado (y, si no responde, desde cuándo), y las credenciales que nos das para llamarlos (guardadas cifradas). Sirven para prestarte el servicio. Base: ejecución del servicio (art. 6.1.b). Plazo: mientras el servidor siga conectado a tu cuenta.\n• Claves de acceso de tu agente (tokens): solo guardamos una huella del token, nunca su valor. Del uso guardamos qué herramienta se llamó, cuándo, con qué resultado y cuánto tardó; nunca los contenidos ni los argumentos. Base: ejecución del servicio y seguridad (art. 6.1.b y 6.1.f). Plazo: el token, hasta que lo revoques y 30 días más; la actividad, 90 días.\n• Conexiones de agentes por OAuth (por ejemplo, ChatGPT): la aplicación a la que das acceso (su nombre y dominio), el servidor, los permisos que concedes (solo leer, o también proponer), las fechas de creación y de último uso y, si la revocas, la fecha de revocación; además, las credenciales temporales que el servicio de acceso emite para esa conexión. Al revocarla se borran esas credenciales y el acceso se corta al instante; el registro de la conexión se queda en tu lista hasta que la borres tú. Base: ejecución del servicio y seguridad (art. 6.1.b y 6.1.f). Plazo: la conexión, hasta que la revoques y la borres de la lista.\n• Papelera de publicaciones: la referencia de lo que envías a la papelera, para que puedas recuperarlo si fue un error. Base: ejecución del servicio (art. 6.1.b). Plazo: 30 días por defecto; puedes cambiarlo hasta un máximo de 90. Después se borra de forma definitiva.\n• Declaración de confianza de un servidor externo: quién la firmó, sobre qué servidor, qué versión del texto, tu IP, tu navegador y la fecha, con un sello que evita que se altere. Sirve para acreditar que elegiste y confiaste en un servidor de terceros. Base: interés legítimo en acreditar tu decisión y en defender posibles reclamaciones (art. 6.1.f). Plazo: mientras exista tu cuenta y, después, el tiempo en que podrían exigirse responsabilidades.\n• Edad: la fecha de nacimiento que declaras, la fecha y hora, la versión del texto aceptado y tu IP. No pedimos ni guardamos documentos de identidad. Sirve para comprobar el mínimo de 18 años y conservar la constancia de tu declaración. Base: interés legítimo y defensa de reclamaciones (art. 6.1.f). Plazo: mientras exista tu cuenta y, después, el tiempo en que podrían exigirse responsabilidades.\n• Moderación: el estado de tu cuenta, los avisos que hayas recibido (de 0 a 3), la versión y fecha de los [términos de uso](/legal/terminos) que aceptaste, las denuncias y apelaciones, y los eventos de moderación (una huella del contenido y, solo si es grave, un extracto mínimo). Sirve para aplicar las normas con garantías y acreditar que actuamos con diligencia. Base: interés legítimo y cumplimiento de obligaciones legales (art. 6.1.f y 6.1.c). Plazo: el estado y los avisos, mientras exista la cuenta; los eventos de moderación, 12 meses.\n• Contacto y denuncias: tu correo, el asunto y el mensaje que nos envías. Sirven solo para responderte. El envío pasa por un servicio propio (un Worker de Cloudflare) que comprueba el formulario, lo entrega al titular por correo mediante Resend (nuestro proveedor de correo para los formularios), te manda un acuse de recibo y guarda el mensaje en nuestra base de datos, sin tu dirección IP. Para evitar abusos, durante una hora se conserva una huella irreversible de tu correo (no el correo) que limita cuántos acuses se te pueden enviar, y Cloudflare cuenta los envíos por IP de forma temporal para limitarlos. Base: interés legítimo en atender tu consulta y, en las denuncias, obligación legal (art. 6.1.f y 6.1.c). Plazo: los mensajes de contacto, 12 meses desde que los recibimos; las denuncias, 12 meses desde que se resuelven o se rechazan (mientras estén abiertas se conservan, y revisamos las que llevan 90 días sin decisión); los avisos de abuso sexual infantil, mientras dure el procedimiento y el plazo que fije la autoridad y, después, bloqueados hasta que prescriban posibles responsabilidades. Cuando se borra un registro, puede quedar todavía en las copias de seguridad cifradas hasta unos 95 días más, hasta que se renuevan.\n• Servidor multiuso de JHesclusa (opcional; solo si activas alguna de sus funciones): (a) las credenciales que entregas para cada función (token de Instagram, token del bot de Telegram o tema de ntfy, clave del proveedor de correo, secreto de firma de un webhook o clave de una API), guardadas cifradas y usadas solo para ejecutar lo que tú pides o apruebas; (b) la configuración no secreta de cada función (por ejemplo, el identificador de tu chat de Telegram, las direcciones de destino de un webhook o de una API, el remitente del correo); (c) las propuestas de tu agente que esperan tu aprobación o que ya se ejecutaron: el texto y las direcciones de los archivos de una publicación de Instagram, los destinatarios, el asunto y el texto de un correo y el cuerpo de un webhook; (d) un registro técnico sin contenido (qué función se usó, cuándo y con qué resultado). Sirven para prestarte el servicio. Base: ejecución del servicio que solicitas (RGPD, art. 6.1.b); respecto al contenido que tú decides enviar, JHesclusa actúa como encargado del tratamiento (art. 28). Plazo: las credenciales y la configuración, hasta que desactivas la función o borras la cuenta; los correos y webhooks que nadie aprueba caducan a las 24 horas y el contenido de un correo rechazado se borra al instante; el contenido de los correos enviados o fallidos se conserva 30 días y el de las publicaciones de Instagram y los webhooks terminados, 90 días; el registro técnico, mientras exista tu cuenta. Los avisos al móvil (Telegram o ntfy) no se guardan: se envían en el momento y solo anotamos por qué canal y con qué resultado.\n• Copias de seguridad: una copia cifrada de la base de datos, para poder recuperar el servicio ante un fallo. Base: interés legítimo en la continuidad del servicio (art. 6.1.f). Plazo: se rotan de forma escalonada y duran como máximo unos 95 días.\n• Preferencias de interfaz (tema e idioma): se guardan en tu propio navegador, no en nuestros servidores.",
        normas: ["rgpd"],
      },
      {
        titulo: "Entrar con Google, Microsoft o GitHub (próximamente)",
        texto:
          "Todavía no está activo: hoy solo se entra con correo, contraseña y, si la tienes, verificación en dos pasos. Cuando se active, podrás VINCULAR a tu cuenta (desde «Mi cuenta») una cuenta de Google, Microsoft o GitHub para entrar con ella; el registro sigue siendo solo por invitación, con contraseña, y no se puede crear una cuenta con un proveedor (esa posibilidad se ofrecerá más adelante, cuando el servicio se abra al público, y entonces actualizaremos esta política). Para vincularla te pedimos tu contraseña y te enviamos un aviso por correo; también al desvincularla. Al elegir un proveedor, este te identifica y nos comunica únicamente tu identificador de usuario en él, tu nombre y tu correo con su estado de verificación: no recibimos tu contraseña, no accedemos a tus contactos, archivos ni repositorios y no guardamos los permisos que el proveedor nos entrega tras el acceso. De todo ello conservamos solo tu identificador en el proveedor, el correo que nos indica (y si lo da por verificado) y las fechas de vinculación y de último uso; el nombre no se guarda. Lo usamos solo para reconocer tu cuenta cuando entras con ese proveedor y para la seguridad del servicio. Esos datos se incluyen en la descarga de tus datos y se eliminan cuando desvinculas la cuenta o borras la tuya. Base jurídica: ejecución del servicio que solicitas (RGPD, art. 6.1.b) e interés legítimo en la seguridad (art. 6.1.f). El proveedor es un responsable independiente del tratamiento de tu cuenta con él y puede tratar datos fuera de la UE conforme a sus propias condiciones y política de privacidad, que no controlamos. Por ahora, los administradores y quienes tengan activada su propia verificación en dos pasos no pueden entrar con proveedor. Es opcional: puedes seguir entrando siempre con correo, contraseña y verificación en dos pasos.",
        normas: ["rgpd"],
      },
      {
        titulo: "Formularios de contacto y de denuncias, y protección frente al abuso (reCAPTCHA)",
        texto:
          "Si nos escribes, tratamos tu correo, el asunto y el mensaje solo para responderte; si usas el formulario de denuncias, los datos de la notificación que indicas (ver «[Denuncias de terceros](/legal/terminos)» en los términos de uso). Para protegernos del spam y del abuso, ambos formularios usan reCAPTCHA, un servicio de Google que analiza señales del dispositivo y de la navegación para distinguir personas de robots. Nosotros decidimos usarlo y somos responsables de esa decisión, con la finalidad de seguridad y prevención del fraude y del abuso; Google recibe esos datos directamente de tu navegador y los trata conforme a sus propias condiciones y política de privacidad, y puede usarlos también para mejorar el servicio. No le enviamos tu dirección IP desde nuestros servidores, y nosotros no guardamos el token que genera reCAPTCHA: se comprueba con Google en el momento del envío y se descarta. Como Google puede tratar esos datos en Estados Unidos u otros países, la transferencia se ampara en las garantías de su política (Marco de Privacidad de Datos UE–EE. UU. y cláusulas contractuales tipo). El plazo durante el que Google conserva esos datos lo fija Google en su propia política y no lo controlamos. Base: interés legítimo en la seguridad del servicio (RGPD, art. 6.1.f).",
        normas: ["rgpd"],
      },
      {
        titulo: "Tus publicaciones y los datos de otras personas",
        texto:
          "Lo que tu agente propone y tú publicas es tu contenido y es responsabilidad tuya. Si en tus textos o imágenes aparecen datos de otras personas, eres tú quien decide cómo se tratan y quien debe contar con una base legal para ello. Respecto a ese contenido, JHesclusa solo actúa como intermediario técnico, por tu cuenta y siguiendo tus instrucciones (encargado del tratamiento, con las obligaciones del artículo 28 del RGPD que se recogen en los [Términos de uso](/legal/terminos)). No usamos ese contenido para ningún otro fin. Con tus propios servidores MCP, el contenido vive en ellos; con el servidor multiuso de JHesclusa, lo guardamos en cola en nuestro servidor solo el tiempo necesario para ejecutarlo cuando lo apruebas (plazos en «Qué datos tratamos»).\n\nNo envíes datos de salud ni otros datos especialmente protegidos de terceras personas si no tienes una base legal válida para hacerlo.",
        normas: ["rgpd"],
      },
      {
        titulo: "Servicios de terceros que tú eliges",
        texto:
          "• Servidores MCP externos: son de otras personas o empresas. Lo que tú o tu agente les enviéis lo tratan ellos con su propia política; no son encargados nuestros. Por eso, antes de añadirlos, firmas una declaración de confianza.\n• Instagram (Meta): tu servidor MCP propio publica en tu cuenta de Instagram con las credenciales que tú le das y JHesclusa no las ve. Si usas la función de Instagram del servidor multiuso de JHesclusa, nos entregas tu token de Instagram: lo guardamos cifrado y solo lo usamos para publicar lo que apruebas. Meta es un responsable independiente.\n• Telegram y ntfy (avisos al móvil): si activas «Avisos al móvil», el texto de cada aviso viaja a Telegram (con tu propio bot) o a ntfy (ntfy.sh u otro servidor que elijas) para llegar a tu móvil. Los eliges tú y son responsables independientes, con su propia política.\n• Tu proveedor de correo (Brevo o Resend) y los destinos de webhooks y APIs: si activas «Correo saliente», «Webhook» o «Consulta a una API», lo que apruebas se envía con TU cuenta o clave a ese proveedor o a la dirección de destino que tú indicas. Son destinatarios independientes: no son nuestros encargados.\n• Claude (Anthropic): usas Claude Code con tu propia suscripción. JHesclusa solo recibe las llamadas que Claude Code hace a nuestra pasarela y nunca recibe, pide ni guarda tus credenciales de Anthropic. Anthropic es un responsable independiente de lo que escribas en Claude.\n• ChatGPT y Codex (OpenAI): si conectas ChatGPT (solo si la conexión está disponible para ti) o Codex a tu servidor, esa aplicación pide permiso en una pantalla de JHesclusa donde ves qué servidor y qué permisos concedes (solo lectura o también proponer), y puedes quitarlo cuando quieras en «Conexiones de agentes». Lo que las herramientas de tu servidor devuelvan a esa aplicación lo recibe OpenAI y lo trata como responsable independiente, con su propia política y bajo tu cuenta de OpenAI; JHesclusa nunca te pide ni guarda tus credenciales de OpenAI. Conéctalo solo con servidores cuyos datos aceptes enviar a OpenAI.\n\nJHesclusa no está afiliada, patrocinada ni respaldada por Meta, Instagram, Anthropic, OpenAI, ChatGPT, Codex ni Claude, cuyos nombres son marcas de sus titulares y se usan solo para describir con qué funciona.",
        normas: [],
      },
      {
        titulo: "Quién más accede a tus datos",
        texto:
          "• Cloudflare: nos da el túnel de acceso, el DNS y el control de acceso de administración, ejecuta el servicio que recibe los formularios de contacto y de denuncias (un Worker), y aloja el guardián de secretos y las copias de seguridad cifradas. Como termina el cifrado en su red, puede ver el tráfico que pasa por ella. Actúa como encargado nuestro.\n• Nuestro servidor: el panel y su base de datos funcionan en un servidor del propio titular, en España.\n• Brevo (empresa francesa, con servidores en la Unión Europea): enviará las invitaciones, los avisos, los correos de recuperación de contraseña y los códigos de verificación en dos pasos por correo (de un solo uso; caducan a los 10 minutos y los guardamos solo como huella irreversible). Actúa como encargado nuestro, con el contrato que exige el artículo 28 del RGPD.\n• Resend (proveedor de correo con sede en Estados Unidos): enviará el acuse de recibo de los formularios de contacto y de denuncias y el aviso al titular. Actúa como encargado nuestro, con el contrato que exige el artículo 28 del RGPD.\n• Google (reCAPTCHA): protege de robots los formularios de contacto y de denuncias; se explica en su sección. Proveedores de acceso (Google, Microsoft, GitHub; cuando se activen): se explican en la suya.\n\nNo vendemos ni cedemos tus datos a nadie con fines comerciales. Solo los comunicamos a una autoridad cuando una norma nos obliga a ello.",
        normas: ["rgpd"],
      },
      {
        titulo: "Transferencias fuera de la Unión Europea",
        texto:
          "Algunos de los proveedores citados (Cloudflare, Resend, Google por reCAPTCHA y, cuando se activen, Google, Microsoft y GitHub como proveedores de acceso) pueden tratar datos en Estados Unidos u otros países. Cuando ocurre, la transferencia se ampara en las garantías del capítulo V del RGPD: una decisión de adecuación (el Marco de Privacidad de Datos UE–EE. UU., para las empresas que están adheridas) o las cláusulas contractuales tipo de la Comisión Europea. Puedes pedirnos más información en el correo de contacto.",
        normas: ["rgpd"],
      },
      {
        titulo: "Decisiones automatizadas y moderación",
        texto:
          "Para proteger el servicio y a terceros, el contenido en tránsito se analiza de forma automática. Si el sistema detecta contenido no permitido, puede suspender tu cuenta de forma temporal de manera automática. Ninguna cuenta se bloquea de forma definitiva sin que una persona revise antes el caso, y siempre se te informa de qué ha pasado, por qué y cómo reclamar.\n\nTienes derecho a que una persona intervenga, a expresar tu punto de vista y a impugnar la decisión, escribiendo a " +
          correoContacto +
          " o desde el cuadro de texto de la pantalla de suspensión de tu cuenta, que revisa una persona. Los avisos y los criterios de moderación se explican en los Términos de uso.",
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
          "• Las credenciales de tus servidores se guardan cifradas, y las contraseñas y los tokens solo como huellas irreversibles.\n• Las comunicaciones van cifradas y los servicios que alojamos están aislados y protegidos.\n• Exigimos verificación en dos pasos con aplicación autenticadora a quien administra, y a las demás personas les ofrecemos activarla con una aplicación (recomendado) o con un código de un solo uso que mandamos a su correo (más cómodo, pero más débil: depende de la seguridad de tu buzón, y por eso no vale para añadir servidores externos, crear tokens ni recibir permisos de administración). Limitamos los intentos de acceso y las peticiones, y registramos lo importante sin guardar secretos.\n• Las copias de seguridad van cifradas.\n• El servidor multiuso no tiene puertos abiertos a Internet: solo se alcanza desde el panel. Lo que está pendiente de aprobar o ya enviado se borra en los plazos indicados.\n\nSi hubiera una brecha de seguridad que te afectara, la comunicaríamos a la Agencia Española de Protección de Datos en un máximo de 72 horas cuando haya riesgo para ti y te avisaríamos directamente si el riesgo fuera alto.",
        normas: ["rgpd"],
      },
      {
        titulo: "Borrar tu cuenta y tus datos",
        texto:
          "Puedes pedir el borrado de tu cuenta desde el propio panel. Tiene 14 días de gracia, en los que puedes cancelarlo. Pasado ese plazo se borran tus datos. Si pasas 12 meses sin iniciar sesión, te avisamos por correo a los 11 meses (con al menos 30 días de antelación); si no entras, la cuenta pasa a baja con esos mismos 14 días de gracia. Con iniciar sesión basta para que vuelva a contar como activa. Desaparecen también de las copias de seguridad al rotarse (hasta unos 95 días). Solo conservamos, bloqueado, lo estrictamente necesario para cumplir una obligación legal o defendernos de reclamaciones, y solo durante el tiempo en que podrían exigirse responsabilidades.",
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
          "Solo usamos cookies y almacenamiento técnicos: las cookies de sesión y de seguridad necesarias para que la cuenta funcione y las preferencias de la interfaz (tema, idioma, menú y orden de la bandeja) guardadas en tu propio navegador. No hay cookies de analítica ni de publicidad. El detalle, con los nombres y la duración, está en la [política de cookies](/legal/cookies).",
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
        titulo: "Qué son y quién las usa",
        texto:
          "Una cookie es un pequeño archivo que un sitio guarda en tu navegador; el almacenamiento local (localStorage) cumple una función parecida. Esta política te explica cuáles usa JHesclusa, para qué y cuánto duran. El responsable es el titular del servicio (datos en el [aviso legal](/legal/aviso)); el tratamiento de datos personales se explica en la [política de privacidad](/legal/privacidad).\n\nJHesclusa solo usa cookies y almacenamiento técnicos, necesarios para prestar el servicio que pides o para recordar tus preferencias. No usamos cookies de analítica, de publicidad ni de seguimiento, y no cedemos datos a redes publicitarias.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cookies que establece JHesclusa",
        texto:
          "• Sesión: te mantiene identificado tras iniciar sesión (y tras la verificación en dos pasos, si la tienes activada). Es HttpOnly, SameSite=Lax y, en producción, solo viaja por HTTPS. La sesión dura 7 días y se renueva mientras la usas; al cerrar sesión se elimina.\n• Seguridad CSRF (jah-csrf, con el prefijo __Host- en producción): protege los formularios frente a ataques desde otras webs. Se crea al cargar el panel y no contiene información personal.\n• Navegador conocido (jah_dispositivo, con el prefijo __Host- en producción): una cadena aleatoria que se guarda al iniciar sesión con éxito y dura 1 año. Sirve para reconocer tu navegador y avisarte por correo si alguien entra desde uno nuevo. Es HttpOnly; en nuestro servidor solo guardamos una huella suya. Puedes borrarla cuando quieras (la próxima vez te avisaremos como si fuera un navegador nuevo).\n\nSon cookies de «estricta necesidad»: sin ellas no podríamos darte el servicio ni protegerte.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Preferencias guardadas en tu navegador",
        texto:
          "Para recordar cómo prefieres usar el panel guardamos en el almacenamiento local de tu navegador unos valores que solo lee tu propio navegador y que no se envían a nuestros servidores:\n\n• Tema (jah-theme): claro, oscuro o el del sistema.\n• Idioma (jah-lang).\n• Menú lateral (jah-menu) y grupo «Ajustes» plegado o desplegado (jah-grupo-ajustes).\n• Orden de la bandeja de publicaciones (jah-orden-bandeja).\n• Accesibilidad (jah-a11y): menos animaciones, contraste alto, tamaño de texto y densidad, si los activas en Preferencias; se guardan también en tu cuenta y esta copia hace que se vean desde el primer instante.\n• Lado de los controles (jah-menu-lado): si el menú del móvil y el botón de accesibilidad van a la derecha o a la izquierda.\n• Cierre por inactividad (jah-ultima-actividad, en el almacenamiento local, y jah-motivo-salida, en el de sesión): el instante de tu última actividad, para que todas tus pestañas compartan el reloj, y el motivo de una salida automática, para decírtelo al volver al acceso.\n• Conectar Claude Code (jah-cc-sistema y jah-cc-modo): el sistema y el modo que eliges para generar el comando.\n• Espera tras intentos fallidos (jah-bloqueo-login, en el almacenamiento de sesión): hasta cuándo debes esperar para volver a probar y el correo escrito, para mostrar la cuenta atrás aunque recargues la página. Se borra al cerrar la pestaña.\n\nLas preferencias las guardas tú al elegir la opción, no contienen datos personales y permanecen hasta que las borres; la espera tras intentos fallidos y el motivo de una salida automática los guarda el panel y desaparecen al cerrar la pestaña. Todo ello es técnico o responde a lo que solicitas expresamente, así que no requiere consentimiento.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "reCAPTCHA (solo en los formularios de contacto y de denuncias)",
        texto:
          "Solo en las páginas de contacto y de denuncias se carga reCAPTCHA (Google) para distinguir a las personas de los robots y evitar el abuso de los formularios. Establece la cookie técnica _GRECAPTCHA, que Google usa en su análisis de riesgo, y puede cargar recursos desde el dominio www.google.com. Su finalidad es de seguridad y prevención del abuso, y Google la describe como necesaria para ese fin.\n\nNosotros decidimos usarlo; Google trata los datos que le comunica tu navegador (como tu IP) conforme a sus propias condiciones y política de privacidad. Está explicado en la [política de privacidad](/legal/privacidad). En el resto de JHesclusa no se carga reCAPTCHA, y en esos dos formularios aparece un aviso que lo indica.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Entrar con un proveedor (Google, Microsoft o GitHub; próximamente)",
        texto:
          "Todavía no está activo. Cuando lo esté, al pulsar el botón de un proveedor sales un momento a su página para identificarte. Las cookies que use esa página las establece el proveedor, no nosotros, y se rigen por su política de cookies. De nuestra parte, al iniciar ese proceso guardamos una cookie técnica y firmada (jah-social, HttpOnly, SameSite=Lax) que dura 10 minutos como máximo y sirve solo para comprobar que quien vuelve del proveedor es quien salió; no contiene datos personales y se borra al terminar. Es de «estricta necesidad» para esa función, que solicitas tú al pulsar el botón. Aparte de ella, solo guardamos nuestras cookies técnicas de sesión y seguridad.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cookies de la infraestructura (Cloudflare)",
        texto:
          "El servicio se publica a través de Cloudflare, que protege el acceso y filtra el tráfico malicioso. Cloudflare Access protege solo las áreas de administración: si accedes a ellas (titular y administradores delegados), establece una cookie técnica de autenticación (CF_Authorization). La portada, las páginas legales, los formularios y el resto del sitio no la usan, aunque Cloudflare puede establecer otras cookies técnicas de seguridad (por ejemplo, para distinguir robots). Son necesarias para la protección del servicio y las establece Cloudflare.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Por qué no te pedimos que las aceptes",
        texto:
          "La normativa (art. 22.2 de la LSSI-CE) exige consentimiento para las cookies, salvo las estrictamente necesarias para prestar un servicio que tú has pedido o para la comunicación entre tu navegador y el servidor. Todas las que usamos están en ese supuesto, por lo que no mostramos un banner de aceptación. Si algún día añadiéramos cookies que no sean estrictamente necesarias (por ejemplo, analítica), pediríamos antes tu consentimiento, con la opción de rechazarlas tan fácilmente como aceptarlas, y actualizaríamos esta política.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cómo gestionarlas o borrarlas",
        texto:
          "Puedes bloquear, ver y borrar cookies y almacenamiento local desde la configuración de tu navegador (suele estar en «Privacidad y seguridad»). Si bloqueas las técnicas, no podrás iniciar sesión ni usar el panel, y se perderán tus preferencias. Si borras los datos del sitio, tendrás que volver a iniciar sesión.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cambios en esta política",
        texto:
          "Si cambian las cookies o el almacenamiento que usamos, actualizaremos esta política antes de que el cambio llegue a producción. Para cualquier duda, escribe a " +
          correoContacto +
          ".",
        normas: ["lssi"],
      },
    ],
  },
  terminos: {
    titulo: "Términos de uso",
    secciones: [
      {
        titulo: "Qué es JHesclusa y quién puede usarlo",
        texto:
          "Estos términos regulan el uso de JHesclusa, un servicio que permite a una persona preparar publicaciones de Instagram (con ayuda de un agente de inteligencia artificial, como Claude, conectado mediante MCP), revisarlas y aprobarlas ella misma, y programar su publicación. Lo presta " +
          nombre +
          " (datos en el [aviso legal](/legal/aviso)). Al registrarte o usar el servicio aceptas estos términos y la [política de privacidad](/legal/privacidad).\n\n• El acceso es solo por invitación y el servicio es gratuito. No hay planes de pago ni se te cobrará nada.\n• Es un proyecto personal del titular, sin ánimo de lucro, pensado para crecer y mantenerse en el tiempo: se sigue desarrollando y mejorando.\n• Si no estás de acuerdo con estos términos, no uses el servicio.",
        normas: ["condicionesGenerales", "trlgdcu"],
      },
      {
        titulo: "Edad mínima y cuenta",
        texto:
          "Solo pueden usar JHesclusa personas de 18 años o más. En el registro indicas tu fecha de nacimiento y declaras que tienes al menos 18 años y que ese dato es verdadero. Conservamos esa declaración (fecha de nacimiento declarada, fecha y hora, versión de los textos e IP) como constancia, para poder acreditarla si fuera necesario. No te pedimos documento de identidad.\n\n• Si descubrimos que eres menor de edad, daremos de baja tu cuenta y borraremos tus datos, salvo lo mínimo que la ley nos obligue a conservar.\n• Debes dar datos verdaderos y mantenerlos al día. Al registrarte declaras, en una casilla aparte, que tu correo electrónico y tu nombre completo son verdaderos y son tuyos. El nombre completo se usa solo para moderación y requerimientos legales (ver la Política de privacidad). Si esa declaración resulta falsa, podremos suspender o bloquear la cuenta con arreglo a la sección de moderación, y el nombre podrá facilitarse a las autoridades competentes cuando la ley lo exija. Una persona, una cuenta; no cedas ni compartas tu acceso.\n• Eres responsable de custodiar tu contraseña, tu verificación en dos pasos y los tokens que generes. Si crees que alguien los conoce, revócalos o cambia la contraseña de inmediato y avísanos.\n• Puedes darte de baja cuando quieras desde tu cuenta; hay un periodo de gracia de 14 días en el que puedes arrepentirte (ver la [política de privacidad](/legal/privacidad)). Las cuentas sin acceso durante 12 meses se dan de baja, con aviso previo a los 11.",
        normas: ["rgpd"],
      },
      {
        titulo: "Acceso con la cuenta de un proveedor (próximamente)",
        texto:
          "Todavía no está activo. Cuando lo esté, podrás vincular a tu cuenta una de Google, Microsoft o GitHub para entrar con ella (opcional). Si lo haces, sigues sujeto a estos términos y también a las condiciones de ese proveedor, de las que no somos responsables. Eres responsable de proteger tu cuenta del proveedor (por ejemplo, con su verificación en dos pasos): quien acceda a ella podría entrar en tu cuenta aquí. El registro sigue siendo solo por invitación, con contraseña y con la edad mínima de 18 años; no se puede crear una cuenta con un proveedor. Cuando se abra el servicio al público, esta posibilidad podrá ampliarse y actualizaremos estos términos.",
        normas: [],
      },
      {
        titulo: "Qué haces tú y qué hace JHesclusa",
        texto:
          "JHesclusa es una herramienta: nada se publica en Instagram sin que tú lo apruebes. Un agente de IA (o tú mismo) propone publicaciones, tú las revisas en el panel y, solo si las apruebas, se programan y se envían a Instagram a la hora indicada.\n\n• Eres el único responsable del contenido que apruebas y publicas: debes tener los derechos y las bases legales para usarlo (imágenes, vídeos, música, textos, datos de otras personas) y cumplir la ley y las normas de Instagram y Meta.\n• Si el contenido está generado o manipulado con inteligencia artificial y la ley o Instagram exigen indicarlo, debes indicarlo tú. JHesclusa no etiqueta el contenido por ti.\n• Tienes que identificar las colaboraciones comerciales y los enlaces de afiliación como exige la normativa de publicidad.\n• No introduzcas datos de salud, de menores ni de terceros sin una base legal que lo permita.\n• No uses el servicio para publicar en cuentas que no sean tuyas o que no estés autorizado a gestionar.",
        normas: ["publicidad", "ia", "rgpd"],
      },
      {
        titulo: "Uso aceptable y contenido prohibido",
        texto:
          "Queda prohibido usar JHesclusa para:\n\n• Contenido ilícito: abuso sexual infantil, terrorismo, amenazas, incitación a la violencia o al odio, estafas o suplantación (phishing), y cualquier otro contenido contrario a la ley.\n• Infringir derechos de terceros (propiedad intelectual, marcas, imagen, intimidad o protección de datos) o las normas de Instagram y Meta.\n• Spam, publicidad engañosa, afiliación sin identificar o abuso de volumen.\n• Intentar saltarse los controles del servicio, acceder a datos de otras cuentas, sobrecargar la infraestructura o hacer pruebas de seguridad sin permiso escrito.\n• Revender el acceso o usarlo para una actividad que no sea la prevista.\n\nSi crees que hemos detectado algo por error, puedes reclamar (ver «Moderación, suspensión y baja»).",
        normas: ["lssi", "dsa", "competenciaDesleal", "trlpi", "marcas"],
      },
      {
        titulo: "Moderación, suspensión y baja",
        texto:
          "Para hacer cumplir estos términos, el servicio analiza automáticamente el contenido que pasa por él para detectar el que está prohibido (informamos de la lógica general, no del detalle de las reglas, para que no se pueda eludir). Ninguna decisión grave se toma solo por un sistema automático: toda detección la revisa una persona, el titular.\n\n• Si se detecta contenido no permitido, se bloquea ese contenido y tu cuenta se suspende temporalmente hasta la revisión humana. Te lo comunicamos con el mismo mensaje y por correo: «Cuenta suspendida temporalmente por posible incumplimiento de las condiciones de uso. Una persona revisará el caso».\n• Mientras dure la suspensión no puedes usar el panel, tus tokens dejan de funcionar y las publicaciones pendientes se pausan; tus datos se conservan para la revisión.\n• La revisión la hace una persona sin demora indebida; como referencia orientativa (no es un plazo garantizado), de 3 a 5 días hábiles, aunque depende de la carga y de la complejidad de cada caso, y puede variar. Puedes dar tu versión desde la propia pantalla de suspensión, que incluye un cuadro de texto para aportar la información que quieras y que revisa una persona; mientras tanto, la cuenta permanece suspendida.\n• Si fue un error o tu explicación es válida, se reactiva la cuenta. Si hubo incumplimiento, se reactiva con un aviso: al primero y al segundo, solo aviso; tras el tercero, bloqueo de la cuenta. Los avisos caducan a los 12 meses.\n• Las infracciones leves (spam, afiliación sin identificar, abuso de volumen) bloquean el contenido y avisan, sin suspender la cuenta.\n• En caso de infracción crítica podemos bloquear la cuenta directamente tras la revisión, conservar la evidencia mínima y comunicarlo a las autoridades cuando proceda.\n• En cada decisión te indicamos los hechos, la categoría aplicada, si se detectó de forma automática y cómo reclamar.\n\nReclamación: puedes reclamar contra cualquier suspensión, bloqueo o retirada de contenido escribiendo a " +
          correoContacto +
          " o desde el cuadro de texto de la pantalla de suspensión, que sigue disponible aunque tu cuenta esté suspendida. Respondemos de forma motivada y sin demora indebida. Si estimamos la reclamación, reactivamos la cuenta y retiramos el aviso. Esto no limita tu derecho a acudir a los tribunales o a la autoridad de protección de datos.\n\nPodemos suspender o dar de baja tu cuenta también si el servicio se interrumpe definitivamente o la cuenta es inactiva. Por incumplimiento, no hay reembolso ni compensación, aunque el servicio sea gratuito.",
        normas: ["dsa", "rgpd"],
      },
      {
        titulo: "Formularios públicos",
        texto:
          "El formulario de contacto y el de denuncias están protegidos contra el spam (ambos usan reCAPTCHA de Google) y limitan el número de envíos. Al usarlos aceptas el tratamiento descrito en la [política de privacidad](/legal/privacidad) y te comprometes a no enviar contraseñas, tokens ni avisos de mala fe. Si indicas un correo, recibirás un acuse de recibo con una referencia; atendemos las consultas lo antes posible, y reenviar varias veces el mismo formulario no la acelera (satura el buzón y puede retrasar la respuesta), por lo que podemos no enviarte más acuses.",
        normas: ["rgpd"],
      },
      {
        titulo: "Servidores MCP externos",
        texto:
          "Además del servidor de JHesclusa, puedes conectar servidores MCP de terceros. No los controlamos, no los avalamos y no respondemos de lo que hagan con los datos que les envíes.\n\n• Los añades bajo tu responsabilidad y solo tras firmar una declaración de confianza, que queda registrada.\n• No puedes registrar servidores que no tengas derecho a usar o que persigan fines ilícitos.\n• Los servidores externos son destinatarios independientes: no son nuestros subencargados.\n• Podemos desactivar o bloquear un servidor externo, y suspender la cuenta, si supone un riesgo para el servicio o para otras personas.",
        normas: ["rgpd"],
      },
      {
        titulo: "El servidor multiuso de JHesclusa",
        texto:
          "Además de tus propios servidores, puedes usar el servidor multiuso de JHesclusa, que ofrece funciones que activas una a una: publicar en Instagram, avisos al móvil (Telegram o ntfy), consulta a una API (solo lectura), correo saliente y webhook. Lo que tu agente propone en Instagram, correo y webhook queda en una cola y solo sale cuando tú lo apruebas; los avisos al móvil salen sin aprobación porque van a tu propio móvil.\n\n• Las credenciales que entregas se guardan cifradas y solo se usan para ejecutar lo que pides o apruebas. Puedes desactivar una función cuando quieras y se borran.\n• Uso responsable: no uses el correo ni los avisos para enviar spam, contenido ilícito, engañoso o que acose a otras personas, ni para tratar datos de salud de terceros sin base legal. Tú eres responsable de lo que apruebas y de a quién se lo envías.\n• Límites de uso: hasta 30 avisos al móvil por hora, hasta 20 correos al día con un máximo de 5 destinatarios cada uno, y los demás límites técnicos que veas en el panel.\n• Lo que los destinatarios y los servicios externos (Telegram, ntfy, tu proveedor de correo, los destinos de webhooks y APIs) hagan con lo que reciben queda fuera de nuestro control.\n• Es una función en beta: puede cambiar, fallar o dejar de ofrecerse, y no garantizamos que un envío llegue.",
        normas: ["rgpd", "condicionesGenerales"],
      },
      {
        titulo: "Requisitos del contenido para Instagram",
        texto:
          "JHesclusa envía tus publicaciones a Instagram a la hora programada, y Instagram solo las publica si cumplen sus requisitos técnicos. Por eso el panel no te deja aprobar contenido que Instagram no aceptaría. Resumen según la documentación de Meta, revisada el 1 de diciembre de 2026 (puede cambiar): FOTOS: solo JPEG, máximo 8 MB, relación de aspecto entre 4:5 y 1,91:1. REELS (vídeo): MP4 o MOV, códec H.264 o HEVC, de 3 segundos a 15 minutos, máximo 300 MB, de 23 a 60 fotogramas por segundo; se recomienda 9:16. STORIES: foto JPEG (máximo 8 MB) o vídeo MP4/MOV de 3 a 60 segundos y máximo 100 MB; no admiten texto, texto alternativo ni enlaces. TEXTO: máximo 2200 caracteres, 30 hashtags y 20 menciones; el texto alternativo (máximo 1000 caracteres) solo vale en fotos. LÍMITE: Instagram permite como máximo 50 publicaciones por cuenta cada 24 horas. DÓNDE ALOJAR LOS ARCHIVOS: en una dirección pública de internet que empiece por https://, que lleve directamente al archivo (terminada en .jpg, .jpeg, .mp4 o .mov), con solo caracteres ASCII, sin usuario ni contraseña, sin redirecciones y accesible hasta que Instagram lo descargue. No se admiten enlaces de Google Drive, Dropbox, OneDrive, WeTransfer o similares, ni direcciones internas o privadas. JHesclusa no garantiza que Instagram publique si cambia sus reglas o rechaza el contenido por otros motivos (normas de la comunidad, música con derechos de autor, etc.).",
        normas: [],
      },
      {
        titulo: "Tus datos y el contenido que gestionas",
        texto:
          "Tus publicaciones y tus archivos son tuyos. JHesclusa no guarda el contenido de las publicaciones más allá de lo necesario para programarlas y publicarlas (con el servidor multiuso se guarda en cola con los plazos de la [política de privacidad](/legal/privacidad)), y solo te pide una licencia limitada, gratuita y no exclusiva para tratarlo con esa finalidad.\n\nRespecto a los datos personales que incluyas en tus publicaciones o de otras personas, tú decides los fines y los medios, y nosotros los tratamos por tu cuenta como encargado del tratamiento (art. 28 RGPD), en los términos descritos en la [política de privacidad](/legal/privacidad). Si necesitas un contrato de encargo por escrito, pídelo a " +
          correoContacto +
          ".",
        normas: ["rgpd"],
      },
      {
        titulo: "Terceros: Instagram, Meta y Anthropic",
        texto:
          "JHesclusa es independiente. No está afiliado, patrocinado ni avalado por Meta, Instagram, Anthropic, OpenAI, ChatGPT, Codex ni Claude; esas marcas son de sus titulares y se citan solo para describir la compatibilidad. Usas Instagram bajo las condiciones de Meta, tu agente de IA bajo las de su proveedor y, si los activas, Telegram, ntfy, tu proveedor de correo y los destinos de tus webhooks y APIs bajo las suyas: son tu responsabilidad. Los formularios públicos de contacto y de denuncias usan además reCAPTCHA, de Google, bajo las condiciones de Google (ver la [política de privacidad](/legal/privacidad)).\n\nJHesclusa no intermedia en tus credenciales de proveedores de IA y no debes introducir en él claves o tokens de otros servicios fuera de lo previsto en la aplicación.",
        normas: [],
      },
      {
        titulo: "Disponibilidad y cambios en el servicio",
        texto:
          "El servicio se ofrece «tal cual» y con el mejor esfuerzo posible: puede tener interrupciones, errores o cambios, y puede depender de terceros (Instagram, proveedores de infraestructura) cuyas decisiones no controlamos. Podemos modificar, limitar o cerrar el servicio; si lo cerramos, te avisaremos con antelación razonable para que recuperes tus datos.\n\nSi Instagram cambia sus reglas, bloquea una publicación o la rechaza por otros motivos, no garantizamos que se publique.\n\nSi uno de tus servidores deja de responder y vuelve en menos de 1 hora, el panel retoma lo que estaba pendiente. Pasado ese tiempo, las publicaciones cuya hora pasó hace más de 60 minutos antes de que vuelva no se publican y tendrás que proponerlas de nuevo. Si lo tienes activado en tus preferencias, te avisamos por correo cuando un servidor lleva más de 1 hora sin responder; es un aviso de cortesía, sin garantía de entrega ni de puntualidad.",
        normas: ["condicionesGenerales"],
      },
      {
        titulo: "Responsabilidad",
        texto:
          "En la medida permitida por la ley, el titular no responde de los daños indirectos, de la pérdida de beneficios, de datos o de reputación, ni de lo que ocurra por el contenido que apruebes, por la acción de un agente de IA o de un servidor externo, ni por la caída de Instagram u otros terceros. Nada de esto limita la responsabilidad que la ley no permita excluir (por ejemplo, por dolo o negligencia grave).\n\nEres responsable frente al titular de los daños y reclamaciones de terceros que se deriven de tu incumplimiento de estos términos o de tu contenido, en la medida en que lo permita la ley.",
        normas: ["trlgdcu"],
      },
      {
        titulo: "Propiedad intelectual",
        texto:
          "El código, el diseño, los textos y la marca de JHesclusa pertenecen a su titular; todos los derechos reservados. Que el código pueda ser visible no te da licencia para copiarlo, modificarlo ni redistribuirlo. Las marcas de terceros son de sus titulares.",
        normas: ["trlpi", "marcas"],
      },
      {
        titulo: "Denuncias de terceros",
        texto:
          "Cualquier persona puede notificar contenido que considere ilícito a través del formulario público de denuncias, sin necesidad de cuenta. Indica qué contenido es, dónde está y por qué es ilícito, con tu nombre y correo (salvo en casos de abuso sexual infantil, donde son opcionales) y una declaración de buena fe. Acusamos recibo y actuamos sin demora indebida, y te comunicamos la decisión. Las denuncias de mala fe repetidas pueden ser ignoradas.",
        normas: ["dsa"],
      },
      {
        titulo: "Cambios en estos términos, ley aplicable y contacto",
        texto:
          "Podemos cambiar estos términos. Si el cambio es sustancial te avisaremos con antelación y pediremos que lo aceptes de nuevo; si no lo aceptas, podrás darte de baja.\n\nSe aplica la ley española. Si eres consumidor, conservas los derechos que la ley te reconoce, incluido el de acudir a los tribunales que te correspondan. Antes de acudir a ellos, escríbenos a " +
          correoContacto +
          " e intentaremos resolverlo.\n\nResolución de conflictos: no te obligamos a acudir a ningún procedimiento ni tribunal concreto, y la vía de reclamación interna descrita en la sección de moderación y el correo de contacto son gratuitos. Si eres consumidor, también puedes acudir a los órganos de resolución extrajudicial de litigios y de consumo que te correspondan, a la autoridad de protección de datos (en materia de datos personales) y a los juzgados y tribunales de tu domicilio. Si no eres consumidor, las partes se someten a los juzgados y tribunales que resulten competentes según la ley.",
        normas: ["trlgdcu"],
      },
    ],
  },
  accesibilidad: {
    titulo: "Declaración de accesibilidad",
    secciones: [
      {
        titulo: "Nuestro compromiso",
        texto:
          "JHesclusa quiere poder ser usado por el mayor número de personas posible, incluidas las personas con discapacidad. Nuestro objetivo es que el sitio y el panel cumplan las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2, nivel AA.\n\nEste servicio es gratuito, lo presta una persona física y no tiene carácter comercial. Según nuestro análisis, la normativa de accesibilidad de productos y servicios (Ley 11/2023, que traspone la Directiva europea 2019/882) puede no sernos exigible por tratarse de un servicio prestado por una microempresa o por un particular sin actividad económica; aun así, aplicamos voluntariamente estos criterios y esta página describe cómo.",
        normas: ["accesibilidad", "ley11_2023"],
      },
      {
        titulo: "Qué hacemos para que sea accesible",
        texto:
          "• Se puede usar solo con teclado, con un foco visible y un orden de tabulación lógico.\n• Los controles, enlaces y campos tienen nombres accesibles y etiquetas asociadas, y los mensajes de error y estado se anuncian a los lectores de pantalla.\n• Los textos y controles cumplen el contraste mínimo exigido, en tema claro y en tema oscuro; puedes elegir el tema y también el del sistema.\n• Respetamos la preferencia del sistema de reducir el movimiento: se desactivan las animaciones y el desplazamiento suave.\n• El diseño se adapta a pantallas pequeñas y al zoom del navegador sin perder contenido ni funciones.\n• Las páginas largas (como los términos de uso) llevan un índice con enlaces a cada sección.\n• El sitio está disponible en español y en inglés.",
        normas: ["accesibilidad", "ley11_2023"],
      },
      {
        titulo: "Cómo lo comprobamos",
        texto:
          "Cada cambio pasa por pruebas automáticas de accesibilidad (herramienta axe, criterios WCAG 2.2 AA) sobre las pantallas públicas, en tema claro y oscuro, y por pruebas de navegación con teclado. Las pruebas automáticas no detectan todos los problemas, y no se ha realizado una auditoría externa ni pruebas sistemáticas con usuarios que utilicen tecnologías de apoyo. Por eso puede haber barreras que todavía no conocemos.",
        normas: ["accesibilidad"],
      },
      {
        titulo: "Limitaciones conocidas",
        texto:
          "• Contenido de terceros: las páginas de acceso de Google, Microsoft y GitHub (cuando se activen), el reCAPTCHA de Google y el contenido que las personas usuarias suben o programan (por ejemplo, imágenes sin texto alternativo) no están bajo nuestro control.\n• Las publicaciones en Instagram quedan sujetas a la accesibilidad de esa plataforma; JHesclusa permite añadir texto alternativo en las fotos, pero no puede obligar a que sea adecuado.\n• Los documentos de las normas enlazadas son los de sus sitios oficiales.\n\nEstamos trabajando para corregir lo que encontremos.",
        normas: ["accesibilidad"],
      },
      {
        titulo: "Cuéntanos si encuentras una barrera",
        texto:
          "Si algo no funciona con tu tecnología de apoyo, no puedes acceder a un contenido o tienes una sugerencia, escríbenos a " +
          correoContacto +
          " o usa el [formulario de contacto](/contact). Indica la página, qué intentabas hacer, el navegador y, si lo usas, el lector de pantalla u otra herramienta. Te responderemos sin demora indebida e intentaremos darte una alternativa mientras corregimos el problema.\n\nSi no quedas conforme con la respuesta, puedes acudir a las autoridades competentes en materia de accesibilidad y de consumo.",
        normas: ["ley11_2023"],
      },
      {
        titulo: "Actualización de esta declaración",
        texto:
          "Revisamos esta página cuando cambia la interfaz o los resultados de las pruebas, y al menos una vez al año. Su fecha de última revisión figura al inicio.",
        normas: ["accesibilidad"],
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
        texto:
          "In compliance with article 10 of Law 34/2002 (LSSI-CE), you are informed that this service, JHesclusa, is owned by:\n\n• Owner: " +
          nombre +
          ", an individual.\n• Tax ID (NIF): " +
          nif +
          ".\n• Address: " +
          direccion +
          ".\n• Contact email: " +
          correoContacto +
          ".\n\nThe owner is not a company and is not registered in any commercial register, and carries out no economic activity with this service: it is free and non-profit.\n\nSingle point of contact (Regulation (EU) 2022/2065, arts. 11 and 12): the authorities of the Member States, the European Commission and the people who use the service can communicate directly with the owner at " +
          correoContacto +
          ", in Spanish or English.",
        normas: ["lssi"],
      },
      {
        titulo: "Purpose of the service",
        texto:
          "JHesclusa is a panel for connecting an artificial intelligence agent through MCP servers, reviewing and approving the Instagram posts that the agent proposes, and scheduling their delivery. It is a personal project of the owner, independent of Meta, Instagram, Anthropic and Claude. Its detailed operation is in the [terms of use](/legal/terminos).",
        normas: [],
      },
      {
        titulo: "Conditions of access and use",
        texto:
          "Registration is by invitation only and exclusively for people aged 18 or over. Accessing and using the service gives the status of user and implies acceptance of the [terms of use](/legal/terminos) and the [privacy policy](/legal/privacidad). The user agrees to use the service in accordance with the law, good faith and those terms, and not to use it for unlawful purposes.",
        normas: ["lssi", "condicionesGenerales"],
      },
      {
        titulo: "Intellectual and industrial property",
        texto:
          "The code, design, texts, logo and the JHesclusa mark belong to the owner, who reserves all rights. The fact that the code is visible, if it ever were, grants no licence to copy, modify, distribute or exploit it. The marks and names of third parties (Meta, Instagram, Anthropic, Claude, Google, Microsoft, GitHub, Cloudflare and others) belong to their owners and are cited only descriptively, without implying affiliation or endorsement.\n\nThe content the user manages remains theirs (see the [terms of use](/legal/terminos)). If you believe something in the service infringes your rights, write to us at " +
          correoContacto +
          " or use the [reporting](/legal/denuncias) form.",
        normas: ["trlpi", "marcas"],
      },
      {
        titulo: "Exclusion of warranties and liability",
        texto:
          "The service is offered “as is” and on a best-effort basis, with no guarantee of uninterrupted availability or absence of errors, and depends in part on third parties (Instagram, infrastructure providers) that the owner does not control. To the extent the law allows, the owner is not liable for damages arising from interruptions, from content approved by users, from external MCP servers or from decisions of third parties. None of this limits the rights the law gives consumers or liability that cannot be excluded. The detail is in the [terms of use](/legal/terminos).",
        normas: ["trlgdcu"],
      },
      {
        titulo: "Links to third parties",
        texto:
          "The service may link to third-party pages (for example, the cited rules or the services of Google, Microsoft, GitHub or Meta). The owner does not control those sites or answer for their content or policies; review their conditions before using them.",
        normas: ["lssi"],
      },
      {
        titulo: "Data protection and cookies",
        texto:
          "The processing of personal data is explained in the [privacy policy](/legal/privacidad) and the use of cookies and local storage in the [cookie policy](/legal/cookies).",
        normas: ["rgpd"],
      },
      {
        titulo: "Governing law and jurisdiction",
        texto:
          "This notice and the use of the service are governed by Spanish law. If you are a consumer, you keep the rights the law gives you, including the right to go to the courts that correspond to you by your domicile. For any question or complaint, please write to us first at " +
          correoContacto +
          ".",
        normas: ["trlgdcu"],
      },
    ],
  },
  privacidad: {
    titulo: "Privacy policy",
    secciones: [
      {
        titulo: "Who is responsible",
        texto:
          "The controller of your personal data is " +
          nombre +
          ", an individual, with tax ID (NIF) " +
          nif +
          " and address at " +
          direccion +
          ". You can write to " +
          correoContacto +
          ": it is the contact point for exercising your rights and for any question about this policy.\n\nThere is no data protection officer, because the rules do not require one at this scale.\n\nThis policy covers JHesclusa (the panel, its gateway with your agent and the public pages of this site). It does not cover the owner’s personal portfolio or the services of other companies that you can connect or use alongside JHesclusa (Instagram, Claude, external MCP servers, your sign-in provider): each has its own policy, and below we explain what each of them sees.",
        normas: ["rgpd", "lopdgdd"],
      },
      {
        titulo: "The essentials, in a few words",
        texto:
          "• JHesclusa is a free panel, only for people aged 18 or over, with which you review and approve what your AI agent proposes to publish.\n• With your own MCP servers, the content of your posts lives on them and the panel only shows it while you review it. If you use JHesclusa’s multi-purpose server (optional), what your agent proposes is queued on our server until you approve or reject it, and is deleted within the periods shown below.\n• We neither ask for nor store your Anthropic (Claude) credentials. Your agent’s calls reach the panel with a JHesclusa key of its own, of which we keep only a fingerprint. You manage your Instagram or Meta credentials on your own servers; only if you turn that feature on in JHesclusa’s multi-purpose server do you give us your Instagram token, which we store encrypted.\n• We use no analytics or advertising, we do not sell your data and we do not use it to train AI models.\n• We store only what is needed for the account to work, to be secure and for us to be able to show that we comply with the law. Below is the detail, item by item.",
        normas: [],
      },
      {
        titulo: "What data we process, why, on what basis and for how long",
        texto:
          "Account data is necessary to provide you with the service: without it we cannot create the account. We do not process any data on the basis of your consent; if we ever did, we would ask for it separately and you could withdraw it whenever you wished.\n\n• Account and access: your email, your username, your preset avatar, your role, your password (stored only as an irreversible fingerprint) and your two-step verification data. They are used to create and manage your account. Basis: performance of the service you request (GDPR, art. 6(1)(b)). Period: while the account is active and 30 days more.\n• Real full name: you give it when you sign up, together with a signed declaration that it is true and yours (with its date and the version of the texts). We use it ONLY for moderation and to meet legal requests: it is shown to nobody (only the owner sees it when managing an account), it is not used for advertising or any other purpose, and it may only be given to the competent authorities when the law requires it. Basis: legitimate interest in the security and moderation of the service (art. 6(1)(f)) and compliance with legal obligations (art. 6(1)(c)). Period: while the account is active and 30 days more (longer only if there is a moderation measure or an open procedure, within the periods in the moderation section). We do not verify identity: the name is the one you declare.\n• Sessions and security: your session identifier, your IP address, the browser you use, access dates and failed attempts. They are used to protect your account and detect abuse. Basis: legitimate interest in the security of the service (art. 6(1)(f)). Period: sessions, until you close them and 30 days more; access and security logs, 90 days. If there are several failed attempts in a row against your account, we block it for a while (and, if they reach 10 in a row, we also notify you by email). Those attempts are recorded in a security log (with the date and the IP of whoever tried; never what was typed). That log is not part of the download of your data (it is partly generated by third parties), but you can ask us for information about it by writing to us. Only the service owner consults it, to handle your requests, resolve questions or investigate security incidents, and every consultation is recorded.\n• Known browsers: to warn you if someone signs in from a new browser, after you sign in we store a random cookie in your browser and, on our server, only a fingerprint of it and a short summary of the browser (“Firefox on Linux”); we do not store the IP or the full browser string. If you sign in from one we do not recognise and you already had others, we send you an email. Basis: legitimate interest in the security of your account (art. 6(1)(f)). Period: while the account exists; you can close your sessions from “My account”.\n• Recovery email (optional): a second email you choose to regain access and to receive a copy of security notices. It is only used after you confirm it with a link we send you. Basis: performance of the service and security (art. 6(1)(b) and 6(1)(f)). Period: until you remove it or the account is deleted.\n• Notification language (optional): the language in which you prefer to receive emails. Basis: performance of the service (art. 6(1)(b)). Period: while the account exists.\n• Account activity log: which important action was taken (for example, creating a token or approving a post), when, on which server and from which IP. It is used for traceability and security. Basis: legitimate interest and security obligation (art. 32). Period: 12 months.\n• MCP servers you connect: their name, address, type and status (and, if it does not respond, since when), and the credentials you give us to call them (stored encrypted). They are used to provide you with the service. Basis: performance of the service (art. 6(1)(b)). Period: while the server remains connected to your account.\n• Your agent’s access keys (tokens): we store only a fingerprint of the token, never its value. Of its use we store which tool was called, when, with what result and how long it took; never the contents or the arguments. Basis: performance of the service and security (art. 6(1)(b) and 6(1)(f)). Period: the token, until you revoke it and 30 days more; the activity, 90 days.\n• Agent connections through OAuth (for example, ChatGPT): the app you give access to (its name and domain), the server, the permissions you grant (read only, or also propose), the creation and last-use dates and, if you revoke it, the revocation date; plus the temporary credentials that the sign-in service issues for that connection. Revoking it deletes those credentials and cuts access at once; the connection’s record stays in your list until you delete it. Basis: performance of the service and security (art. 6(1)(b) and 6(1)(f)). Period: the connection, until you revoke it and delete it from the list.\n• Post trash: the reference to what you send to the trash, so that you can recover it if it was a mistake. Basis: performance of the service (art. 6(1)(b)). Period: 30 days by default; you can change it up to a maximum of 90. After that it is permanently deleted.\n• Trust declaration for an external server: who signed it, for which server, which version of the text, your IP, your browser and the date, with a seal that prevents tampering. It is used to prove that you chose and trusted a third-party server. Basis: legitimate interest in proving your decision and in defending possible claims (art. 6(1)(f)). Period: while your account exists and, afterwards, for as long as liability could be claimed.\n• Age: the date of birth you declare, the date and time, the version of the text accepted and your IP. We do not ask for or store identity documents. It is used to check the minimum age of 18 and keep a record of your declaration. Basis: legitimate interest and defence of claims (art. 6(1)(f)). Period: while your account exists and, afterwards, for as long as liability could be claimed.\n• Moderation: your account status, the warnings you have received (from 0 to 3), the version and date of the [terms of use](/legal/terminos) you accepted, reports and appeals, and moderation events (a fingerprint of the content and, only if serious, a minimal extract). It is used to apply the rules with safeguards and to prove that we acted diligently. Basis: legitimate interest and compliance with legal obligations (art. 6(1)(f) and 6(1)(c)). Period: the status and warnings, while the account exists; moderation events, 12 months.\n• Contact and reports: your email, the subject and the message you send us. They are used only to reply to you. The submission goes through our own service (a Cloudflare Worker) that checks the form, delivers it to the owner by email through Resend (our email provider for the forms), sends you an acknowledgement and stores the message in our database, without your IP address. To prevent abuse, for one hour we keep an irreversible fingerprint of your email (not the email itself) that limits how many acknowledgements can be sent to you, and Cloudflare temporarily counts submissions per IP to limit them. Basis: legitimate interest in handling your enquiry and, for reports, legal obligation (art. 6(1)(f) and 6(1)(c)). Period: contact messages, 12 months from when we receive them; reports, 12 months from when they are resolved or rejected (while they are open they are kept, and we review those with no decision after 90 days); notices of child sexual abuse, for as long as the procedure lasts and the period set by the authority and, afterwards, blocked until possible liability expires. When a record is deleted it may remain in the encrypted backups for up to about 95 more days, until they are renewed.\n• JHesclusa multi-purpose server (optional; only if you turn on one of its features): (a) the credentials you provide for each feature (Instagram token, Telegram bot token or ntfy topic, email-provider key, a webhook signing secret or an API key), stored encrypted and used only to carry out what you ask for or approve; (b) the non-secret settings of each feature (for example, your Telegram chat ID, the destination addresses of a webhook or an API, the email sender); (c) your agent’s proposals that are waiting for your approval or have already been carried out: the text and file addresses of an Instagram post, the recipients, subject and text of an email, and the body of a webhook; (d) a technical log without content (which feature was used, when and with what result). They are used to provide you with the service. Basis: performance of the service you request (GDPR, art. 6(1)(b)); with regard to the content you decide to send, JHesclusa acts as processor (art. 28). Period: credentials and settings, until you turn the feature off or delete the account; emails and webhooks that nobody approves expire after 24 hours and the content of a rejected email is deleted immediately; the content of sent or failed emails is kept for 30 days and that of finished Instagram posts and webhooks for 90 days; the technical log, while your account exists. Phone notices (Telegram or ntfy) are not stored: they are sent at once and we only record through which channel and with what result.\n• Backups: an encrypted copy of the database, to be able to recover the service after a failure. Basis: legitimate interest in the continuity of the service (art. 6(1)(f)). Period: they are rotated in stages and last at most about 95 days.\n• Interface preferences (theme and language): they are stored in your own browser, not on our servers.",
        normas: ["rgpd"],
      },
      {
        titulo: "Signing in with Google, Microsoft or GitHub (coming soon)",
        texto:
          "It is not active yet: today you can only sign in with email, password and, if you have it, two-step verification. Once active, you will be able to LINK a Google, Microsoft or GitHub account to your account (from “My account”) and sign in with it; registration is still by invitation only, with a password, and an account cannot be created with a provider (that option will be offered later, when the service opens to the public, and we will then update this policy). To link it we ask for your password and send you a notice by email; the same when you unlink it. When you choose a provider, it identifies you and tells us only your user ID with it, your name and your email with its verification status: we do not receive your password, we do not access your contacts, files or repositories, and we do not keep the permissions the provider gives us after sign-in. Of all that we keep only your ID with the provider, the email it gives us (and whether it considers it verified) and the dates of linking and last use; the name is not stored. We use it only to recognise your account when you sign in with that provider and for the security of the service. That data is included in the download of your data and is deleted when you unlink the account or delete yours. Legal basis: performance of the service you request (GDPR, art. 6(1)(b)) and legitimate interest in security (art. 6(1)(f)). The provider is an independent controller of the processing of your account with it and may process data outside the EU under its own conditions and privacy policy, which we do not control. For now, administrators and people who have turned on their own two-step verification cannot sign in with a provider. It is optional: you can always keep signing in with email, password and two-step verification.",
        normas: ["rgpd"],
      },
      {
        titulo: "Contact and reporting forms, and abuse protection (reCAPTCHA)",
        texto:
          "If you write to us, we process your email, the subject and the message only to reply to you; if you use the reporting form, the details of the notice you give (see “[Reports from third parties](/legal/terminos)” in the terms of use). To protect ourselves from spam and abuse, both forms use reCAPTCHA, a Google service that analyses device and browsing signals to tell people from bots. We decided to use it and are responsible for that decision, for the purpose of security and fraud and abuse prevention; Google receives that data directly from your browser and processes it under its own terms and privacy policy, and may also use it to improve the service. We do not send it your IP address from our servers, and we do not store the token reCAPTCHA generates: it is checked with Google at the moment of submission and discarded. As Google may process that data in the United States or other countries, the transfer relies on the safeguards in its policy (the EU–US Data Privacy Framework and standard contractual clauses). How long Google keeps that data is set by Google in its own policy and we do not control it. Basis: legitimate interest in the security of the service (GDPR, art. 6(1)(f)).",
        normas: ["rgpd"],
      },
      {
        titulo: "Your posts and other people’s data",
        texto:
          "What your agent proposes and you publish is your content and your responsibility. If other people’s data appears in your texts or images, you decide how it is processed and you must have a legal basis for it. With regard to that content, JHesclusa acts only as a technical intermediary, on your behalf and following your instructions (processor, with the obligations of article 28 GDPR set out in the [Terms of use](/legal/terminos)). We do not use that content for any other purpose. With your own MCP servers, the content lives on them; with JHesclusa’s multi-purpose server, we keep it queued on our server only for as long as needed to carry it out once you approve it (periods in “What data we process”).\n\nDo not send health data or other specially protected data of third parties unless you have a valid legal basis to do so.",
        normas: ["rgpd"],
      },
      {
        titulo: "Third-party services you choose",
        texto:
          "• External MCP servers: they belong to other people or companies. What you or your agent send them is processed by them under their own policy; they are not our processors. That is why, before adding them, you sign a trust declaration.\n• Instagram (Meta): your own MCP server publishes to your Instagram account with the credentials you give it, and JHesclusa does not see them. If you use the Instagram feature of JHesclusa’s multi-purpose server, you give us your Instagram token: we store it encrypted and use it only to publish what you approve. Meta is an independent controller.\n• Telegram and ntfy (phone notices): if you turn on “Mobile notifications”, the text of each notice travels to Telegram (with your own bot) or to ntfy (ntfy.sh or another server you choose) to reach your phone. You choose them and they are independent controllers with their own policies.\n• Your email provider (Brevo or Resend) and the destinations of webhooks and APIs: if you turn on “Outgoing email”, “Webhook” or “API query”, what you approve is sent with YOUR account or key to that provider or to the destination address you give. They are independent recipients: they are not our processors.\n• Claude (Anthropic): you use Claude Code with your own subscription. JHesclusa only receives the calls that Claude Code makes to our gateway and never receives, requests or stores your Anthropic credentials. Anthropic is an independent controller of what you write in Claude.\n• ChatGPT and Codex (OpenAI): if you connect ChatGPT (only where the connection is available to you) or Codex to your server, that application asks for permission on a JHesclusa screen where you see which server and which permissions you grant (read-only or also propose), and you can remove it at any time under “Agent connections”. What your server's tools return to that application is received by OpenAI, which handles it as an independent controller under its own policy and your OpenAI account; JHesclusa never asks for or stores your OpenAI credentials. Connect it only to servers whose data you accept sending to OpenAI.\n\nJHesclusa is not affiliated with, sponsored by or endorsed by Meta, Instagram, Anthropic, OpenAI, ChatGPT, Codex or Claude, whose names are trademarks of their owners and are used only to describe what it works with.",
        normas: [],
      },
      {
        titulo: "Who else has access to your data",
        texto:
          "• Cloudflare: provides the access tunnel, DNS and administration access control, runs the service that receives the contact and reporting forms (a Worker), and hosts the secrets guardian and the encrypted backups. Because encryption terminates on its network, it can see the traffic that passes through it. It acts as our processor.\n• Our server: the panel and its database run on a server belonging to the owner, in Spain.\n• Brevo (a French company, with servers in the European Union): it will send invitations, notices, password recovery emails and two-step verification codes by email (single use; they expire after 10 minutes and we keep them only as an irreversible fingerprint). It acts as our processor, under the contract required by article 28 GDPR.\n• Resend (an email provider based in the United States): it will send the acknowledgement of the contact and reporting forms and the notice to the owner. It acts as our processor, under the contract required by article 28 GDPR.\n• Google (reCAPTCHA): protects the contact and reporting forms from bots; explained in its own section. Sign-in providers (Google, Microsoft, GitHub; once active): explained in theirs.\n\nWe do not sell or transfer your data to anyone for commercial purposes. We disclose it to an authority only when a rule obliges us to.",
        normas: ["rgpd"],
      },
      {
        titulo: "Transfers outside the European Union",
        texto:
          "Some of the providers mentioned (Cloudflare, Resend, Google through reCAPTCHA and, once active, Google, Microsoft and GitHub as sign-in providers) may process data in the United States or other countries. When that happens, the transfer relies on the safeguards of Chapter V GDPR: an adequacy decision (the EU–US Data Privacy Framework, for companies that have joined it) or the European Commission’s standard contractual clauses. You can ask us for more information at the contact email.",
        normas: ["rgpd"],
      },
      {
        titulo: "Automated decisions and moderation",
        texto:
          "To protect the service and third parties, content in transit is analysed automatically. If the system detects content that is not allowed, it can temporarily suspend your account automatically. No account is permanently blocked without a person reviewing the case first, and you are always told what happened, why and how to complain.\n\nYou have the right to have a person intervene, to express your point of view and to challenge the decision, by writing to " +
          correoContacto +
          " or from the text box on your account’s suspension screen, which a person reviews. Warnings and moderation criteria are explained in the Terms of use.",
        normas: ["rgpd"],
      },
      {
        titulo: "Minimum age",
        texto:
          "JHesclusa is only for people aged 18 or over. It is not aimed at minors and we do not knowingly process their data. That is why you declare your date of birth when you register. If we discover that an account belongs to a person under 18, we block it and delete their data, except what must be kept to defend against claims.",
        normas: ["lopdgdd"],
      },
      {
        titulo: "How we protect your data",
        texto:
          "• The credentials of your servers are stored encrypted, and passwords and tokens only as irreversible fingerprints.\n• Communications are encrypted and the services we host are isolated and protected.\n• We require two-step verification with an authenticator app for anyone who administers, and we offer everyone else a choice: an authenticator app (recommended) or a one-time code we email to you (more convenient but weaker: it depends on the security of your mailbox, so it is not valid for adding external servers, creating tokens or receiving administration permissions). We limit access attempts and requests, and we log what matters without storing secrets.\n• Backups are encrypted.\n• The multi-purpose server has no ports open to the Internet: it can only be reached from the panel. What is waiting for approval or has already been sent is deleted within the periods shown.\n\nIf there were a security breach affecting you, we would report it to the Spanish Data Protection Agency within 72 hours where there is a risk to you, and we would notify you directly if the risk were high.",
        normas: ["rgpd"],
      },
      {
        titulo: "Deleting your account and your data",
        texto:
          "You can ask for your account to be deleted from the panel itself. It has a 14-day grace period in which you can cancel it. After that period your data is deleted. If you go 12 months without signing in, we email you at 11 months (at least 30 days in advance); if you do not sign in, the account goes into deletion with that same 14-day grace period. Just signing in is enough for it to count as active again. It also disappears from backups as they rotate (up to about 95 days). We keep, blocked, only what is strictly necessary to comply with a legal obligation or defend against claims, and only for as long as liability could be claimed.",
        normas: ["rgpd"],
      },
      {
        titulo: "Your rights and how to exercise them",
        texto:
          "You have the right to:\n\n• Access your data and obtain a copy (you can download your account data in JSON format from the panel).\n• Rectify it if it is inaccurate.\n• Request its erasure.\n• Restrict its processing in the cases provided by law.\n• Object to processing based on our legitimate interest.\n• Receive it in a structured, commonly used format (portability).\n• Not be subject to decisions based solely on automated processing that significantly affect you, without human intervention.\n\nTo exercise them, write to " +
          correoContacto +
          " from your account’s address. We will reply within one month at most, extendable by two more months if the request is complex, and we will not charge you anything. If we have reasonable doubts about who you are, we may ask you to prove it.\n\nIf you believe we have not handled your rights properly, you can complain to the Spanish Data Protection Agency (www.aepd.es).",
        normas: ["rgpd", "lopdgdd"],
      },
      {
        titulo: "Cookies and local storage",
        texto:
          "We only use technical cookies and storage: the session and security cookies needed for the account to work and the interface preferences (theme, language, menu and inbox order) stored in your own browser. There are no analytics or advertising cookies. The detail, with names and durations, is in the [cookie policy](/legal/cookies).",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Changes to this policy",
        texto:
          "If we change something that affects you significantly, we will tell you in advance in the panel or by email. The date of the last update appears at the top of this page.",
        normas: [],
      },
    ],
  },
  cookies: {
    titulo: "Cookie policy",
    secciones: [
      {
        titulo: "What they are and who uses them",
        texto:
          "A cookie is a small file that a site stores in your browser; local storage (localStorage) serves a similar function. This policy explains which ones JHesclusa uses, what for and how long they last. The controller is the service owner (details in the [legal notice](/legal/aviso)); the processing of personal data is explained in the [privacy policy](/legal/privacidad).\n\nJHesclusa only uses technical cookies and storage, necessary to provide the service you request or to remember your preferences. We do not use analytics, advertising or tracking cookies, and we do not share data with advertising networks.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cookies set by JHesclusa",
        texto:
          "• Session: keeps you identified after signing in (and after two-step verification, if you have it enabled). It is HttpOnly, SameSite=Lax and, in production, travels only over HTTPS. The session lasts 7 days and is renewed while you use it; it is removed when you sign out.\n• CSRF security (jah-csrf, with the __Host- prefix in production): protects forms against attacks from other websites. It is created when the panel loads and contains no personal information.\n• Known browser (jah_dispositivo, with the __Host- prefix in production): a random string stored after a successful sign-in and lasting 1 year. It lets us recognise your browser and email you if someone signs in from a new one. It is HttpOnly; on our server we only store a fingerprint of it. You can delete it at any time (next time we will warn you as if it were a new browser).\n\nThey are “strictly necessary” cookies: without them we could not provide the service or protect you.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Preferences stored in your browser",
        texto:
          "To remember how you prefer to use the panel, we store in your browser’s local storage some values that only your own browser reads and that are not sent to our servers:\n\n• Theme (jah-theme): light, dark or the system’s.\n• Language (jah-lang).\n• Side menu (jah-menu) and the “Settings” group collapsed or expanded (jah-grupo-ajustes).\n• Order of the posts inbox (jah-orden-bandeja).\n• Accessibility (jah-a11y): less motion, high contrast, text size and density, if you turn them on in Preferences; they are also saved in your account and this copy makes them show from the very first instant.\n• Side of the controls (jah-menu-lado): whether the mobile menu and the accessibility button sit on the right or the left.\n• Inactivity sign-out (jah-ultima-actividad, in local storage, and jah-motivo-salida, in session storage): the moment of your last activity, so that all your tabs share the clock, and the reason for an automatic sign-out, to tell you when you come back to the sign-in page.\n• Connect Claude Code (jah-cc-sistema and jah-cc-modo): the system and mode you choose to generate the command.\n• Wait after failed attempts (jah-bloqueo-login, in session storage): until when you must wait to try again and the email typed, to show the countdown even if you reload the page. It is deleted when you close the tab.\n\nYou store the preferences yourself when you choose the option, they contain no personal data and they remain until you delete them; the wait after failed attempts and the reason for an automatic sign-out are stored by the panel and disappear when you close the tab. All of it is technical or responds to what you expressly request, so it does not require consent.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "reCAPTCHA (contact and reporting forms only)",
        texto:
          "Only on the contact and reporting pages is reCAPTCHA (Google) loaded, to tell people from bots and prevent abuse of the forms. It sets the technical cookie _GRECAPTCHA, which Google uses in its risk analysis, and may load resources from the www.google.com domain. Its purpose is security and abuse prevention, and Google describes it as necessary for that purpose.\n\nWe decided to use it; Google processes the data your browser sends it (such as your IP) under its own terms and privacy policy. This is explained in the [privacy policy](/legal/privacidad). reCAPTCHA is not loaded anywhere else in JHesclusa, and on those two forms a notice appears saying so.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Signing in with a provider (Google, Microsoft or GitHub; coming soon)",
        texto:
          "It is not active yet. Once it is, when you press a provider’s button you leave for a moment to its page to identify yourself. The cookies that page uses are set by the provider, not by us, and are governed by its cookie policy. For our part, when that process starts we store a signed technical cookie (jah-social, HttpOnly, SameSite=Lax) that lasts 10 minutes at most and is used only to check that whoever comes back from the provider is the one who left; it holds no personal data and is deleted when the process ends. It is “strictly necessary” for that function, which you request by pressing the button. Apart from it, we only store our own technical session and security cookies.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Infrastructure cookies (Cloudflare)",
        texto:
          "The service is published through Cloudflare, which protects access and filters malicious traffic. Cloudflare Access protects only the administration areas: if you access them (the owner and delegated administrators), it sets a technical authentication cookie (CF_Authorization). The home page, legal pages, forms and the rest of the site do not use it, although Cloudflare may set other technical security cookies (for example, to tell bots apart). They are necessary to protect the service and are set by Cloudflare.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Why we do not ask you to accept them",
        texto:
          "The rules (art. 22(2) LSSI-CE) require consent for cookies, except those strictly necessary to provide a service you have requested or for communication between your browser and the server. All the ones we use fall under that exception, so we do not show an acceptance banner. If one day we added cookies that are not strictly necessary (for example, analytics), we would ask for your consent first, with the option to reject them as easily as to accept them, and we would update this policy.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "How to manage or delete them",
        texto:
          "You can block, view and delete cookies and local storage from your browser settings (usually under “Privacy and security”). If you block the technical ones, you will not be able to sign in or use the panel, and your preferences will be lost. If you delete the site data, you will have to sign in again.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Changes to this policy",
        texto:
          "If the cookies or storage we use change, we will update this policy before the change reaches production. For any question, write to " +
          correoContacto +
          ".",
        normas: ["lssi"],
      },
    ],
  },
  terminos: {
    titulo: "Terms of use",
    secciones: [
      {
        titulo: "What JHesclusa is and who can use it",
        texto:
          "These terms govern the use of JHesclusa, a service that lets a person prepare Instagram posts (with the help of an artificial intelligence agent, such as Claude, connected through MCP), review and approve them themselves, and schedule their publication. It is provided by " +
          nombre +
          " (details in the [legal notice](/legal/aviso)). By registering or using the service you accept these terms and the [privacy policy](/legal/privacidad).\n\n• Access is by invitation only and the service is free. There are no paid plans and you will not be charged anything.\n• It is a personal, non-profit project of the owner, intended to grow and last over time: it continues to be developed and improved.\n• If you do not agree with these terms, do not use the service.",
        normas: ["condicionesGenerales", "trlgdcu"],
      },
      {
        titulo: "Minimum age and account",
        texto:
          "Only people aged 18 or over may use JHesclusa. When you register you state your date of birth and declare that you are at least 18 and that this information is true. We keep that declaration (declared date of birth, date and time, version of the texts and IP) as a record, so that it can be proved if necessary. We do not ask you for an identity document.\n\n• If we discover that you are a minor, we will close your account and delete your data, except the minimum the law requires us to keep.\n• You must give truthful data and keep it up to date. When you sign up you declare, in a separate checkbox, that your email address and your full name are true and are yours. The full name is used only for moderation and legal requests (see the Privacy Policy). If that declaration turns out to be false, we may suspend or block the account under the moderation section, and the name may be given to the competent authorities when the law requires it. One person, one account; do not transfer or share your access.\n• You are responsible for safeguarding your password, your two-step verification and the tokens you generate. If you think someone knows them, revoke them or change your password immediately and let us know.\n• You can close your account whenever you want from your account; there is a 14-day grace period in which you can change your mind (see the [privacy policy](/legal/privacidad)). Accounts with no access for 12 months are closed, with prior notice at 11.",
        normas: ["rgpd"],
      },
      {
        titulo: "Signing in with a provider’s account (coming soon)",
        texto:
          "It is not active yet. Once it is, you will be able to link a Google, Microsoft or GitHub account to your account to sign in with it (optional). If you do, you remain subject to these terms and also to that provider’s conditions, for which we are not responsible. You are responsible for protecting your provider account (for example, with its two-step verification): whoever gets into it could get into your account here. Registration is still by invitation only, with a password and the minimum age of 18; an account cannot be created with a provider. When the service opens to the public this option may be extended and we will update these terms.",
        normas: [],
      },
      {
        titulo: "What you do and what JHesclusa does",
        texto:
          "JHesclusa is a tool: nothing is published on Instagram unless you approve it. An AI agent (or you yourself) proposes posts, you review them in the panel and, only if you approve them, they are scheduled and sent to Instagram at the time indicated.\n\n• You are solely responsible for the content you approve and publish: you must have the rights and legal bases to use it (images, videos, music, texts, other people’s data) and comply with the law and the rules of Instagram and Meta.\n• If the content is generated or manipulated with artificial intelligence and the law or Instagram require it to be disclosed, you must disclose it. JHesclusa does not label content for you.\n• You must identify commercial collaborations and affiliate links as advertising rules require.\n• Do not enter health data, data about minors or data about third parties without a legal basis that allows it.\n• Do not use the service to publish on accounts that are not yours or that you are not authorised to manage.",
        normas: ["publicidad", "ia", "rgpd"],
      },
      {
        titulo: "Acceptable use and prohibited content",
        texto:
          "It is forbidden to use JHesclusa for:\n\n• Unlawful content: child sexual abuse, terrorism, threats, incitement to violence or hatred, scams or impersonation (phishing), and any other content contrary to the law.\n• Infringing third-party rights (intellectual property, trademarks, image, privacy or data protection) or the rules of Instagram and Meta.\n• Spam, misleading advertising, unidentified affiliate promotion or volume abuse.\n• Trying to bypass the service’s controls, accessing other accounts’ data, overloading the infrastructure or running security tests without written permission.\n• Reselling access or using it for an activity other than the one intended.\n\nIf you think we have detected something by mistake, you can complain (see “Moderation, suspension and closure”).",
        normas: ["lssi", "dsa", "competenciaDesleal", "trlpi", "marcas"],
      },
      {
        titulo: "Moderation, suspension and closure",
        texto:
          "To enforce these terms, the service automatically analyses the content that passes through it in order to detect what is prohibited (we explain the general logic, not the detail of the rules, so that they cannot be evaded). No serious decision is taken solely by an automated system: every detection is reviewed by a person, the owner.\n\n• If content that is not allowed is detected, that content is blocked and your account is temporarily suspended until a human review. We tell you with the same message and by email: “Account temporarily suspended for possible breach of the terms of use. A person will review the case.”\n• While the suspension lasts you cannot use the panel, your tokens stop working and pending posts are paused; your data is kept for the review.\n• A person carries out the review without undue delay; as an indicative reference (not a guaranteed deadline), 3 to 5 working days, although it depends on workload and the complexity of each case, and may vary. You can give your side from the suspension screen itself, which includes a text box where you can provide whatever information you wish and which a person reviews; in the meantime, the account stays suspended.\n• If it was a mistake or your explanation is valid, the account is reactivated. If there was a breach, it is reactivated with a warning: at the first and second, a warning only; after the third, the account is blocked. Warnings expire after 12 months.\n• Minor infringements (spam, unidentified affiliate promotion, volume abuse) block the content and issue a warning, without suspending the account.\n• In the case of a critical infringement we may block the account directly after the review, keep the minimum evidence and report it to the authorities where appropriate.\n• With each decision we tell you the facts, the category applied, whether it was detected automatically and how to complain.\n\nComplaint: you can complain against any suspension, block or removal of content by writing to " +
          correoContacto +
          " or from the text box on the suspension screen, which remains available even if your account is suspended. We reply with reasons and without undue delay. If we uphold the complaint, we reactivate the account and withdraw the warning. This does not limit your right to go to the courts or to the data protection authority.\n\nWe may also suspend or close your account if the service is permanently discontinued or the account is inactive. In case of breach, there is no refund or compensation, even though the service is free.",
        normas: ["dsa", "rgpd"],
      },
      {
        titulo: "Public forms",
        texto:
          "The contact form and the reporting form are protected against spam (both use Google reCAPTCHA) and limit the number of submissions. By using them you accept the processing described in the [privacy policy](/legal/privacidad) and agree not to send passwords, tokens or bad-faith reports. If you give an email address you will receive an acknowledgement with a reference; we handle enquiries as soon as possible, and sending the same form several times does not speed it up (it fills the inbox and may delay the reply), so we may not send you further acknowledgements.",
        normas: ["rgpd"],
      },
      {
        titulo: "External MCP servers",
        texto:
          "Besides JHesclusa’s own server, you can connect third-party MCP servers. We do not control them, we do not endorse them and we are not responsible for what they do with the data you send them.\n\n• You add them at your own responsibility and only after signing a trust declaration, which is recorded.\n• You may not register servers that you have no right to use or that pursue unlawful purposes.\n• External servers are independent recipients: they are not our sub-processors.\n• We may disable or block an external server, and suspend the account, if it poses a risk to the service or to other people.",
        normas: ["rgpd"],
      },
      {
        titulo: "JHesclusa’s multi-purpose server",
        texto:
          "Besides your own servers, you can use JHesclusa’s multi-purpose server, which offers features you turn on one by one: publishing to Instagram, phone notices (Telegram or ntfy), API queries (read-only), outgoing email and webhooks. What your agent proposes for Instagram, email and webhooks is queued and only goes out when you approve it; phone notices go out without approval because they go to your own phone.\n\n• The credentials you provide are stored encrypted and used only to carry out what you ask for or approve. You can turn a feature off at any time and they are deleted.\n• Responsible use: do not use email or notices to send spam, unlawful or misleading content, or to harass other people, nor to process third parties’ health data without a legal basis. You are responsible for what you approve and for whom you send it to.\n• Usage limits: up to 30 phone notices per hour, up to 20 emails per day with at most 5 recipients each, and the other technical limits you see in the panel.\n• What recipients and external services (Telegram, ntfy, your email provider, the destinations of webhooks and APIs) do with what they receive is outside our control.\n• It is a beta feature: it may change, fail or stop being offered, and we do not guarantee that a message will arrive.",
        normas: ["rgpd", "condicionesGenerales"],
      },
      {
        titulo: "Content requirements for Instagram",
        texto:
          "JHesclusa sends your posts to Instagram at the scheduled time, and Instagram only publishes them if they meet its technical requirements. That is why the panel does not let you approve content Instagram would not accept. Summary based on Meta’s documentation, reviewed on 1 December 2026 (it may change): PHOTOS: JPEG only, up to 8 MB, aspect ratio between 4:5 and 1.91:1. REELS (video): MP4 or MOV, H.264 or HEVC codec, from 3 seconds to 15 minutes, up to 300 MB, 23 to 60 frames per second; 9:16 is recommended. STORIES: JPEG photo (up to 8 MB) or MP4/MOV video of 3 to 60 seconds and up to 100 MB; they do not support text, alt text or links. TEXT: up to 2200 characters, 30 hashtags and 20 mentions; alt text (up to 1000 characters) only applies to photos. LIMIT: Instagram allows at most 50 posts per account every 24 hours. WHERE TO HOST FILES: at a public internet address starting with https://, pointing directly to the file (ending in .jpg, .jpeg, .mp4 or .mov), with ASCII characters only, no username or password, no redirects, and available until Instagram downloads it. Links from Google Drive, Dropbox, OneDrive, WeTransfer or similar, and internal or private addresses, are not accepted. JHesclusa does not guarantee that Instagram will publish if it changes its rules or rejects the content for other reasons (community guidelines, copyrighted music, etc.).",
        normas: [],
      },
      {
        titulo: "Your data and the content you manage",
        texto:
          "Your posts and your files are yours. JHesclusa does not store the content of posts beyond what is necessary to schedule and publish them (with the multi-purpose server it is queued for the periods in the [privacy policy](/legal/privacidad)), and only asks you for a limited, free, non-exclusive licence to process it for that purpose.\n\nWith regard to the personal data you include in your posts or that belongs to other people, you decide the purposes and means, and we process it on your behalf as processor (art. 28 GDPR), on the terms described in the [privacy policy](/legal/privacidad). If you need a written data processing agreement, ask for it at " +
          correoContacto +
          ".",
        normas: ["rgpd"],
      },
      {
        titulo: "Third parties: Instagram, Meta and Anthropic",
        texto:
          "JHesclusa is independent. It is not affiliated with, sponsored by or endorsed by Meta, Instagram, Anthropic, OpenAI, ChatGPT, Codex or Claude; those marks belong to their owners and are cited only to describe compatibility. You use Instagram under Meta’s conditions, your AI agent under those of its provider and, if you turn them on, Telegram, ntfy, your email provider and the destinations of your webhooks and APIs under theirs: they are your responsibility. The public contact and reporting forms also use reCAPTCHA, from Google, under Google’s terms (see the [privacy policy](/legal/privacidad)).\n\nJHesclusa does not act as an intermediary for your AI-provider credentials, and you must not enter in it keys or tokens for other services beyond what the application provides for.",
        normas: [],
      },
      {
        titulo: "Availability and changes to the service",
        texto:
          "The service is offered “as is” and on a best-effort basis: it may have interruptions, errors or changes, and may depend on third parties (Instagram, infrastructure providers) whose decisions we do not control. We may modify, limit or close the service; if we close it, we will give you reasonable notice so that you can recover your data.\n\nIf Instagram changes its rules, blocks a post or rejects it for other reasons, we do not guarantee that it will be published.\n\nIf one of your servers stops responding and comes back in under 1 hour, the panel picks up whatever was pending. After that, posts whose time passed more than 60 minutes before it comes back are not published and you will have to propose them again. If you have it turned on in your preferences, we email you when a server has not responded for more than 1 hour; it is a courtesy notice, with no guarantee of delivery or timeliness.",
        normas: ["condicionesGenerales"],
      },
      {
        titulo: "Liability",
        texto:
          "To the extent permitted by law, the owner is not liable for indirect damages, loss of profits, data or reputation, nor for what happens because of the content you approve, because of the action of an AI agent or an external server, or because of the failure of Instagram or other third parties. None of this limits liability that the law does not allow to be excluded (for example, for wilful misconduct or gross negligence).\n\nYou are liable to the owner for damages and third-party claims arising from your breach of these terms or from your content, to the extent the law allows.",
        normas: ["trlgdcu"],
      },
      {
        titulo: "Intellectual property",
        texto:
          "The code, design, texts and the JHesclusa mark belong to its owner; all rights reserved. The fact that the code may be visible does not give you a licence to copy, modify or redistribute it. Third-party marks belong to their owners.",
        normas: ["trlpi", "marcas"],
      },
      {
        titulo: "Reports from third parties",
        texto:
          "Anyone can notify content they consider unlawful through the public reporting form, without needing an account. State what the content is, where it is and why it is unlawful, with your name and email (except in cases of child sexual abuse, where they are optional) and a statement of good faith. We acknowledge receipt and act without undue delay, and we tell you the decision. Repeated bad-faith reports may be ignored.",
        normas: ["dsa"],
      },
      {
        titulo: "Changes to these terms, governing law and contact",
        texto:
          "We may change these terms. If the change is substantial we will notify you in advance and ask you to accept it again; if you do not accept it, you can close your account.\n\nSpanish law applies. If you are a consumer, you keep the rights the law gives you, including the right to go to the courts that correspond to you. Before going to them, write to us at " +
          correoContacto +
          " and we will try to resolve it.\n\nDispute resolution: we do not require you to use any specific procedure or court, and the internal complaint route described in the moderation section and the contact email are free of charge. If you are a consumer, you may also go to the out-of-court dispute resolution and consumer bodies that apply to you, to the data protection authority (for personal data matters) and to the courts of your place of residence. If you are not a consumer, the parties submit to the courts that are competent under the law.",
        normas: ["trlgdcu"],
      },
    ],
  },
  accesibilidad: {
    titulo: "Accessibility statement",
    secciones: [
      {
        titulo: "Our commitment",
        texto:
          "JHesclusa aims to be usable by as many people as possible, including people with disabilities. Our goal is for the site and the panel to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA.\n\nThis service is free, is provided by an individual and is not commercial. In our assessment, the accessibility rules for products and services (Spanish Law 11/2023, which transposes European Directive 2019/882) may not apply to us, because this is a service run by a microenterprise or by an individual with no economic activity; we nevertheless apply these criteria voluntarily, and this page describes how.",
        normas: ["accesibilidad", "ley11_2023"],
      },
      {
        titulo: "What we do to make it accessible",
        texto:
          "• It can be used with the keyboard alone, with a visible focus and a logical tab order.\n• Controls, links and fields have accessible names and associated labels, and error and status messages are announced to screen readers.\n• Text and controls meet the minimum contrast, in light and dark themes; you can choose the theme or follow your system.\n• We respect the system preference to reduce motion: animations and smooth scrolling are turned off.\n• The layout adapts to small screens and browser zoom without losing content or functions.\n• Long pages (such as the terms of use) have a contents list linking to each section.\n• The site is available in Spanish and English.",
        normas: ["accesibilidad", "ley11_2023"],
      },
      {
        titulo: "How we check it",
        texto:
          "Every change goes through automated accessibility tests (axe, WCAG 2.2 AA criteria) on the public screens, in light and dark themes, and through keyboard navigation tests. Automated tests do not catch every problem, and there has been no external audit or systematic testing with users of assistive technologies. There may therefore be barriers we do not yet know about.",
        normas: ["accesibilidad"],
      },
      {
        titulo: "Known limitations",
        texto:
          "• Third-party content: the sign-in pages of Google, Microsoft and GitHub (once active), Google reCAPTCHA and content that users upload or schedule (for example, images without alternative text) are outside our control.\n• Instagram posts are subject to that platform’s accessibility; JHesclusa lets you add alternative text to photos but cannot make sure it is adequate.\n• The legal texts we link to are those of their official websites.\n\nWe are working to fix what we find.",
        normas: ["accesibilidad"],
      },
      {
        titulo: "Tell us if you find a barrier",
        texto:
          "If something does not work with your assistive technology, you cannot access some content, or you have a suggestion, write to us at " +
          correoContacto +
          " or use the [contact form](/contact). Tell us the page, what you were trying to do, your browser and, if you use one, your screen reader or other tool. We will reply without undue delay and try to offer an alternative while we fix the problem.\n\nIf you are not satisfied with the reply, you can turn to the competent accessibility and consumer authorities.",
        normas: ["ley11_2023"],
      },
      {
        titulo: "Updates to this statement",
        texto:
          "We review this page whenever the interface or test results change, and at least once a year. The date of the last review is shown at the top.",
        normas: ["accesibilidad"],
      },
    ],
  },
};
