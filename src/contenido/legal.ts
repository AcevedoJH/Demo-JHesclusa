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
export type ClaveLegal = "aviso" | "privacidad" | "cookies" | "terminos" | "accesibilidad";
export const CLAVES_LEGALES: readonly ClaveLegal[] = [
  "aviso",
  "privacidad",
  "cookies",
  "terminos",
  "accesibilidad",
];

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
        texto: `En cumplimiento del artículo 10 de la Ley 34/2002 (LSSI-CE), se informa de que este servicio, JHesclusa, es titularidad de:\n\n• Titular: ${nombre}, persona física.\n• NIF: ${nif}.\n• Domicilio: ${direccion}.\n• Correo de contacto: ${correoContacto}.\n\nEl titular no es sociedad ni está inscrito en ningún registro mercantil, y no ejerce con este servicio ninguna actividad económica: es gratuito y sin ánimo de lucro.`,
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
          "El servicio se ofrece «tal cual» y con el mejor esfuerzo, sin garantía de disponibilidad ininterrumpida ni de ausencia de errores, y depende en parte de terceros (Instagram, proveedores de infraestructura) que el titular no controla. En la medida que permite la ley, el titular no responde de los daños derivados de interrupciones, del contenido que aprueban los usuarios, de servidores MCP externos o de decisiones de terceros. Nada de esto limita los derechos que la ley reconoce a los consumidores ni la responsabilidad que no se puede excluir. El detalle está en los [términos de uso](/legal/terminos).",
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
          "• JHesclusa es un panel gratuito, solo para mayores de 18 años, con el que revisas y apruebas lo que tu agente de IA propone publicar.\n• No guardamos el contenido de tus publicaciones: vive en tu propio servidor MCP y el panel solo lo muestra mientras lo revisas.\n• No pedimos ni guardamos tus credenciales de Instagram o Meta ni de Anthropic (Claude). Las llamadas de tu agente llegan al panel con una clave propia de JHesclusa, de la que solo conservamos una huella.\n• No usamos analítica ni publicidad, no vendemos tus datos y no los empleamos para entrenar modelos de IA.\n• Guardamos solo lo necesario para que la cuenta funcione, sea segura y podamos demostrar que cumplimos la ley. Abajo tienes el detalle, dato por dato.",
        normas: [],
      },
      {
        titulo: "Qué datos tratamos, para qué, con qué base y cuánto tiempo",
        texto:
          "Los datos de cuenta son necesarios para darte el servicio: sin ellos no podemos crearla. No tratamos ningún dato basándonos en tu consentimiento; si algún día lo hiciéramos, te lo pediríamos aparte y podrías retirarlo cuando quisieras.\n\n• Cuenta y acceso: tu correo, tu nombre, tu rol, tu contraseña (guardada solo como una huella irreversible) y los datos de la verificación en dos pasos. Sirven para crear y gestionar tu cuenta. Base: ejecución del servicio que solicitas (RGPD, art. 6.1.b). Plazo: mientras la cuenta esté activa y 30 días más.\n• Sesiones y seguridad: el identificador de tu sesión, tu dirección IP, el navegador que usas, las fechas de acceso y los intentos fallidos. Sirven para proteger tu cuenta y detectar abusos. Base: interés legítimo en la seguridad del servicio (art. 6.1.f). Plazo: las sesiones, hasta que la cierres y 30 días más; los registros de acceso y seguridad, 90 días.\n• Registro de actividad de la cuenta: qué acción importante se hizo (por ejemplo, crear un token o aprobar una publicación), cuándo, sobre qué servidor y desde qué IP. Sirve para trazabilidad y seguridad. Base: interés legítimo y obligación de seguridad (art. 32). Plazo: 12 meses.\n• Servidores MCP que conectas: su nombre, dirección, tipo y estado, y las credenciales que nos das para llamarlos (guardadas cifradas). Sirven para prestarte el servicio. Base: ejecución del servicio (art. 6.1.b). Plazo: mientras el servidor siga conectado a tu cuenta.\n• Claves de acceso de tu agente (tokens): solo guardamos una huella del token, nunca su valor. Del uso guardamos qué herramienta se llamó, cuándo, con qué resultado y cuánto tardó; nunca los contenidos ni los argumentos. Base: ejecución del servicio y seguridad (art. 6.1.b y 6.1.f). Plazo: el token, hasta que lo revoques y 30 días más; la actividad, 90 días.\n• Papelera de publicaciones: la referencia de lo que envías a la papelera, para que puedas recuperarlo si fue un error. Base: ejecución del servicio (art. 6.1.b). Plazo: 30 días por defecto; puedes cambiarlo hasta un máximo de 90. Después se borra de forma definitiva.\n• Declaración de confianza de un servidor externo: quién la firmó, sobre qué servidor, qué versión del texto, tu IP, tu navegador y la fecha, con un sello que evita que se altere. Sirve para acreditar que elegiste y confiaste en un servidor de terceros. Base: interés legítimo en acreditar tu decisión y en defender posibles reclamaciones (art. 6.1.f). Plazo: mientras exista tu cuenta y, después, el tiempo en que podrían exigirse responsabilidades.\n• Edad: la fecha de nacimiento que declaras, la fecha y hora, la versión del texto aceptado y tu IP. No pedimos ni guardamos documentos de identidad. Sirve para comprobar el mínimo de 18 años y conservar la constancia de tu declaración. Base: interés legítimo y defensa de reclamaciones (art. 6.1.f). Plazo: mientras exista tu cuenta y, después, el tiempo en que podrían exigirse responsabilidades.\n• Moderación: el estado de tu cuenta, los avisos que hayas recibido (de 0 a 3), la versión y fecha de los [términos de uso](/legal/terminos) que aceptaste, las denuncias y apelaciones, y los eventos de moderación (una huella del contenido y, solo si es grave, un extracto mínimo). Sirve para aplicar las normas con garantías y acreditar que actuamos con diligencia. Base: interés legítimo y cumplimiento de obligaciones legales (art. 6.1.f y 6.1.c). Plazo: el estado y los avisos, mientras exista la cuenta; los eventos de moderación, 12 meses.\n• Contacto y denuncias: tu correo, el asunto y el mensaje que nos envías. Sirven solo para responderte. Base: interés legítimo en atender tu consulta y, en las denuncias, obligación legal (art. 6.1.f y 6.1.c). Plazo: el necesario para atenderte y, después, bloqueado durante los plazos en que podrían exigirse responsabilidades.\n• Copias de seguridad: una copia cifrada de la base de datos, para poder recuperar el servicio ante un fallo. Base: interés legítimo en la continuidad del servicio (art. 6.1.f). Plazo: se rotan de forma escalonada y duran como máximo unos 95 días.\n• Preferencias de interfaz (tema e idioma): se guardan en tu propio navegador, no en nuestros servidores.",
        normas: ["rgpd"],
      },
      {
        titulo: "Entrar con Google, Microsoft o GitHub",
        texto:
          "Puedes iniciar sesión con tu cuenta de Google, Microsoft o GitHub, siempre que tengas una invitación (el registro sigue siendo solo por invitación y el correo de esa cuenta debe ser el de la invitación). Al elegir un proveedor, este te identifica y nos comunica únicamente tu identificador de usuario en ese proveedor, tu nombre y tu correo verificado: no recibimos tu contraseña, no accedemos a tus contactos, archivos ni repositorios y no conservamos los permisos que el proveedor nos entrega tras el acceso. Usamos esos datos solo para crear y gestionar tu cuenta y para la seguridad del servicio. Base jurídica: ejecución del servicio que solicitas (RGPD, art. 6.1.b) e interés legítimo en la seguridad (art. 6.1.f). El proveedor es un responsable independiente del tratamiento de tu cuenta con él y puede tratar datos fuera de la UE conforme a sus propias condiciones y política de privacidad, que no controlamos. Si prefieres no usar un proveedor, puedes entrar con correo, contraseña y verificación en dos pasos.",
        normas: ["rgpd"],
      },
      {
        titulo: "Formularios de contacto y de denuncias, y protección frente al abuso (reCAPTCHA)",
        texto:
          "Si nos escribes, tratamos tu correo, el asunto y el mensaje solo para responderte; si usas el formulario de denuncias, los datos de la notificación que indicas (ver «[Denuncias de terceros](/legal/terminos)» en los términos de uso). Para protegernos del spam y del abuso, ambos formularios usan reCAPTCHA, un servicio de Google que analiza señales del dispositivo y de la navegación para distinguir personas de robots. Nosotros somos los responsables de ese tratamiento y Google actúa como encargado, con la finalidad de seguridad y prevención del fraude y del abuso. Base: interés legítimo en la seguridad del servicio (RGPD, art. 6.1.f).",
        normas: ["rgpd"],
      },
      {
        titulo: "Tus publicaciones y los datos de otras personas",
        texto:
          "Lo que tu agente propone y tú publicas es tu contenido y es responsabilidad tuya. Si en tus textos o imágenes aparecen datos de otras personas, eres tú quien decide cómo se tratan y quien debe contar con una base legal para ello. Respecto a ese contenido, JHesclusa solo actúa como intermediario técnico, por tu cuenta y siguiendo tus instrucciones (encargado del tratamiento, con las obligaciones del artículo 28 del RGPD que se recogen en los [Términos de uso](/legal/terminos)). No usamos ese contenido para ningún otro fin.\n\nNo envíes datos de salud ni otros datos especialmente protegidos de terceras personas si no tienes una base legal válida para hacerlo.",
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
        titulo: "Qué son y quién las usa",
        texto:
          "Una cookie es un pequeño archivo que un sitio guarda en tu navegador; el almacenamiento local (localStorage) cumple una función parecida. Esta política te explica cuáles usa JHesclusa, para qué y cuánto duran. El responsable es el titular del servicio (datos en el [aviso legal](/legal/aviso)); el tratamiento de datos personales se explica en la [política de privacidad](/legal/privacidad).\n\nJHesclusa solo usa cookies y almacenamiento técnicos, necesarios para prestar el servicio que pides o para recordar tus preferencias. No usamos cookies de analítica, de publicidad ni de seguimiento, y no cedemos datos a redes publicitarias.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cookies que establece JHesclusa",
        texto:
          "• Sesión: te mantiene identificado tras iniciar sesión (y tras la verificación en dos pasos, si la tienes activada). Es HttpOnly, SameSite=Lax y, en producción, solo viaja por HTTPS. La sesión dura 7 días y se renueva mientras la usas; al cerrar sesión se elimina.\n• Seguridad CSRF (jah-csrf, con el prefijo __Host- en producción): protege los formularios frente a ataques desde otras webs. Se crea al cargar el panel y no contiene información personal.\n\nSon cookies de «estricta necesidad»: sin ellas no podríamos darte el servicio ni protegerte.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Preferencias guardadas en tu navegador",
        texto:
          "Para recordar cómo prefieres usar el panel guardamos en el almacenamiento local de tu navegador unos valores que solo lee tu propio navegador y que no se envían a nuestros servidores:\n\n• Tema (jah-theme): claro, oscuro o el del sistema.\n• Idioma (jah-lang).\n• Menú lateral (jah-menu) y grupo «Ajustes» plegado o desplegado (jah-grupo-ajustes).\n• Orden de la bandeja de publicaciones (jah-orden-bandeja).\n\nLos guardas tú al elegir la opción, no contienen datos personales y permanecen hasta que los borres. Al ser preferencias que solicitas expresamente, no requieren consentimiento.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "reCAPTCHA (solo en los formularios de contacto y de denuncias)",
        texto:
          "Solo en las páginas de contacto y de denuncias se carga reCAPTCHA (Google) para distinguir a las personas de los robots y evitar el abuso de los formularios. Establece la cookie técnica _GRECAPTCHA, que Google usa en su análisis de riesgo, y puede cargar recursos desde el dominio www.google.com. Su finalidad es de seguridad y prevención del abuso, y Google la describe como necesaria para ese fin.\n\nNosotros somos los responsables de ese tratamiento y Google actúa como encargado, y tu navegador le comunicará datos como tu IP. Está explicado en la [política de privacidad](/legal/privacidad). En el resto de JHesclusa no se carga reCAPTCHA, y en esos dos formularios aparece un aviso que lo indica.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Entrar con un proveedor (Google, Microsoft o GitHub)",
        texto:
          "Al pulsar el botón de un proveedor sales un momento a su página para identificarte. Las cookies que use esa página las establece el proveedor, no nosotros, y se rigen por su política de cookies. En JHesclusa solo guardamos nuestras cookies técnicas de sesión y seguridad.",
        normas: ["lssi", "eprivacy"],
      },
      {
        titulo: "Cookies de la infraestructura (Cloudflare)",
        texto:
          "El servicio se publica a través de Cloudflare, que protege el acceso y filtra el tráfico malicioso. Mientras el acceso al sitio esté protegido con Cloudflare Access, este puede establecer una cookie técnica de autenticación (CF_Authorization) y otras de seguridad. Son necesarias para la protección del servicio y las establece Cloudflare.",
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
          "Solo pueden usar JHesclusa personas de 18 años o más. En el registro indicas tu fecha de nacimiento y declaras que tienes al menos 18 años y que ese dato es verdadero. Conservamos esa declaración (fecha de nacimiento declarada, fecha y hora, versión de los textos e IP) como constancia, para poder acreditarla si fuera necesario. No te pedimos documento de identidad.\n\n• Si descubrimos que eres menor de edad, daremos de baja tu cuenta y borraremos tus datos, salvo lo mínimo que la ley nos obligue a conservar.\n• Debes dar datos verdaderos y mantenerlos al día. Una persona, una cuenta; no cedas ni compartas tu acceso.\n• Eres responsable de custodiar tu contraseña, tu verificación en dos pasos y los tokens que generes. Si crees que alguien los conoce, revócalos o cambia la contraseña de inmediato y avísanos.\n• Puedes darte de baja cuando quieras desde tu cuenta; hay un periodo de gracia de 14 días en el que puedes arrepentirte (ver la [política de privacidad](/legal/privacidad)). Las cuentas sin acceso durante 12 meses se dan de baja, con aviso previo a los 11.",
        normas: ["rgpd"],
      },
      {
        titulo: "Acceso con la cuenta de un proveedor",
        texto:
          "Si entras con Google, Microsoft o GitHub, sigues sujeto a estos términos y también a las condiciones de ese proveedor, de las que no somos responsables. Eres responsable de proteger tu cuenta del proveedor (por ejemplo, con su verificación en dos pasos): quien acceda a ella podría entrar en tu cuenta aquí. Con este método se siguen exigiendo la invitación y la edad mínima de 18 años.",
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
          "Para hacer cumplir estos términos, el servicio analiza automáticamente el contenido que pasa por él para detectar el que está prohibido (informamos de la lógica general, no del detalle de las reglas, para que no se pueda eludir). Ninguna decisión grave se toma solo por un sistema automático: toda detección la revisa una persona, el titular.\n\n• Si se detecta contenido no permitido, se bloquea ese contenido y tu cuenta se suspende temporalmente hasta la revisión humana. Te lo comunicamos con el mismo mensaje y por correo: «Cuenta suspendida temporalmente por posible incumplimiento de las condiciones de uso. Una persona revisará el caso».\n• Mientras dure la suspensión no puedes usar el panel, tus tokens dejan de funcionar y las publicaciones pendientes se pausan; tus datos se conservan para la revisión.\n• La revisión la hace una persona sin demora indebida; el tiempo depende de la carga y de la complejidad de cada caso, y puede variar. Puedes dar tu versión desde la propia pantalla de suspensión; mientras tanto, la cuenta permanece suspendida.\n• Si fue un error o tu explicación es válida, se reactiva la cuenta. Si hubo incumplimiento, se reactiva con un aviso: al primero y al segundo, solo aviso; tras el tercero, bloqueo de la cuenta. Los avisos caducan a los 12 meses.\n• Las infracciones leves (spam, afiliación sin identificar, abuso de volumen) bloquean el contenido y avisan, sin suspender la cuenta.\n• En caso de infracción crítica podemos bloquear la cuenta directamente tras la revisión, conservar la evidencia mínima y comunicarlo a las autoridades cuando proceda.\n• En cada decisión te indicamos los hechos, la categoría aplicada, si se detectó de forma automática y cómo reclamar.\n\nReclamación: puedes reclamar contra cualquier suspensión, bloqueo o retirada de contenido escribiendo a " +
          correoContacto +
          " o desde el formulario disponible aunque tu cuenta esté suspendida. Respondemos de forma motivada y sin demora indebida. Si estimamos la reclamación, reactivamos la cuenta y retiramos el aviso. Esto no limita tu derecho a acudir a los tribunales o a la autoridad de protección de datos.\n\nPodemos suspender o dar de baja tu cuenta también si el servicio se interrumpe definitivamente o la cuenta es inactiva. Por incumplimiento, no hay reembolso ni compensación, aunque el servicio sea gratuito.",
        normas: ["dsa", "rgpd"],
      },
      {
        titulo: "Formularios públicos",
        texto:
          "El formulario de contacto y el de denuncias están protegidos contra el spam (ambos usan reCAPTCHA de Google). Al usarlos aceptas el tratamiento descrito en la [política de privacidad](/legal/privacidad) y te comprometes a no enviar contraseñas, tokens ni avisos de mala fe.",
        normas: ["rgpd"],
      },
      {
        titulo: "Servidores MCP externos",
        texto:
          "Además del servidor de JHesclusa, puedes conectar servidores MCP de terceros. No los controlamos, no los avalamos y no respondemos de lo que hagan con los datos que les envíes.\n\n• Los añades bajo tu responsabilidad y solo tras firmar una declaración de confianza, que queda registrada.\n• No puedes registrar servidores que no tengas derecho a usar o que persigan fines ilícitos.\n• Los servidores externos son destinatarios independientes: no son nuestros subencargados.\n• Podemos desactivar o bloquear un servidor externo, y suspender la cuenta, si supone un riesgo para el servicio o para otras personas.",
        normas: ["rgpd"],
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
          "Tus publicaciones y tus archivos son tuyos. JHesclusa no guarda el contenido de las publicaciones más allá de lo necesario para programarlas y publicarlas (ver la [política de privacidad](/legal/privacidad)), y solo te pide una licencia limitada, gratuita y no exclusiva para tratarlo con esa finalidad.\n\nRespecto a los datos personales que incluyas en tus publicaciones o de otras personas, tú decides los fines y los medios, y nosotros los tratamos por tu cuenta como encargado del tratamiento (art. 28 RGPD), en los términos descritos en la [política de privacidad](/legal/privacidad). Si necesitas un contrato de encargo por escrito, pídelo a " +
          correoContacto +
          ".",
        normas: ["rgpd"],
      },
      {
        titulo: "Terceros: Instagram, Meta y Anthropic",
        texto:
          "JHesclusa es independiente. No está afiliado, patrocinado ni avalado por Meta, Instagram, Anthropic ni Claude; esas marcas son de sus titulares y se citan solo para describir la compatibilidad. Usas Instagram bajo las condiciones de Meta y tu agente de IA bajo las de su proveedor: son tu responsabilidad.\n\nJHesclusa no intermedia en tus credenciales de proveedores de IA y no debes introducir en él claves o tokens de otros servicios fuera de lo previsto en la aplicación.",
        normas: [],
      },
      {
        titulo: "Disponibilidad y cambios en el servicio",
        texto:
          "El servicio se ofrece «tal cual» y con el mejor esfuerzo posible: puede tener interrupciones, errores o cambios, y puede depender de terceros (Instagram, proveedores de infraestructura) cuyas decisiones no controlamos. Podemos modificar, limitar o cerrar el servicio; si lo cerramos, te avisaremos con antelación razonable para que recuperes tus datos.\n\nSi Instagram cambia sus reglas, bloquea una publicación o la rechaza por otros motivos, no garantizamos que se publique.",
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
          " e intentaremos resolverlo.",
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
          "• Contenido de terceros: las páginas de acceso de Google, Microsoft y GitHub, el reCAPTCHA de Google y el contenido que las personas usuarias suben o programan (por ejemplo, imágenes sin texto alternativo) no están bajo nuestro control.\n• Las publicaciones en Instagram quedan sujetas a la accesibilidad de esa plataforma; JHesclusa permite añadir texto alternativo en las fotos, pero no puede obligar a que sea adecuado.\n• Los documentos de las normas enlazadas son los de sus sitios oficiales.\n\nEstamos trabajando para corregir lo que encontremos.",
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
        titulo: "Contact and reporting forms, and abuse protection (reCAPTCHA)",
        texto:
          "If you write to us, we process your email, the subject and the message only to reply to you; if you use the reporting form, the details of the notice you give (see “Reports from third parties” in the terms of use). To protect ourselves from spam and abuse, both forms use reCAPTCHA, a Google service that analyses device and browsing signals to tell people from bots. We are the controller of that processing and Google acts as processor, for the purpose of security and fraud and abuse prevention. Basis: legitimate interest in the security of the service (GDPR, art. 6(1)(f)).",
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
        titulo: "reCAPTCHA (contact and reporting forms only)",
        texto:
          "Only on the contact and reporting pages, reCAPTCHA (Google) is loaded; it sets the technical cookie _GRECAPTCHA for its risk analysis, for security and abuse-prevention purposes; Google describes it as necessary. Loading it may use the www.google.com domain. You can delete it from your browser.",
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
          "The contact form and the reporting form are protected against spam (both use Google reCAPTCHA). By using them you accept the processing described in the privacy policy and agree not to send passwords, tokens or bad-faith reports.",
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
          "• Third-party content: the sign-in pages of Google, Microsoft and GitHub, Google reCAPTCHA and content that users upload or schedule (for example, images without alternative text) are outside our control.\n• Instagram posts are subject to that platform’s accessibility; JHesclusa lets you add alternative text to photos but cannot make sure it is adequate.\n• The legal texts we link to are those of their official websites.\n\nWe are working to fix what we find.",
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
