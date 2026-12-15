/**
 * Correos de «tu servidor no responde» y «tu servidor ha vuelto» (doc 32, BE-9/BE-17; ADR-046). Solo llevan el NOMBRE del
 * servidor y la duración: ni direcciones internas ni tokens. El tono es tranquilo (suele ser algo pasajero) y cada correo
 * termina con unas comprobaciones sencillas. Avisan de lo que importa de verdad: las publicaciones programadas no salen
 * si el servidor vuelve más de 60 minutos después de su hora (tolerancia del planificador). Salen con la plantilla HTML
 * del panel (`correoHtml`, un solo botón) y siempre con su alternativa en texto plano.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

/** Texto plano: línea en blanco entre párrafos, y las líneas de la lista numerada («1. …») juntas. */
function textoPlano(parrafos: string[]): string {
  return parrafos.map((p, i) => (i > 0 && !/^\d\. /.test(p) ? `\n${p}` : p)).join("\n");
}

/** Pie de ambos correos: por qué lo recibe y dónde se cambia (enlace directo a la casilla de Preferencias → Avisos). */
function pieAviso(es: boolean, origen: string) {
  const nota = es
    ? "Recibes este aviso porque lo tienes activado en Ajustes → Preferencias → Avisos."
    : "You get this notice because you have it turned on in Settings → Preferences → Notices.";
  const enlace = `${origen}/settings/preferences#avisos`;
  return {
    nota,
    enlace,
    texto: es ? "Cambiar este aviso en Preferencias" : "Change this notice in Preferences",
  };
}

export interface DatosServidorCaido {
  para: string;
  nombreServidor: string;
  /** Minutos que lleva caído (se redondea hacia abajo, mínimo 1). */
  minutos: number;
  idioma: "es" | "en";
  origen: string;
}

export function mensajeServidorCaido(d: DatosServidorCaido): MensajeCorreo {
  const es = d.idioma !== "en";
  const pie = pieAviso(es, d.origen);
  const min = Math.max(1, Math.floor(d.minutos));
  const parrafos = es
    ? [
        `Tu servidor «${d.nombreServidor}» lleva unos ${min} minutos sin responder al panel. Suele ser algo pasajero, como un reinicio o un corte de conexión, y no hace falta que hagas nada con urgencia.`,
        "Cuando vuelva a responder, el panel retomará lo que estaba pendiente. Solo las publicaciones cuya hora pasó hace más de 60 minutos antes de que vuelva no saldrán, y en ese caso podrás proponerlas de nuevo.",
        "Si quieres comprobarlo, esto es lo que puedes revisar:",
        "1. Si es un servidor tuyo, que esté encendido y con conexión a internet (por ejemplo, un ordenador que se haya reiniciado o suspendido).",
        "2. Si es de un tercero, si su proveedor ha publicado alguna incidencia.",
        "3. En el panel, el estado actual del servidor y lo que tienes programado para las próximas horas.",
        "Si es un servidor de la plataforma, ya lo estamos revisando. Te escribiremos de nuevo en cuanto vuelva a responder.",
      ]
    : [
        `Your server “${d.nombreServidor}” has not responded to the panel for about ${min} minutes. It is usually something temporary, such as a restart or a connection hiccup, and there is nothing urgent you need to do.`,
        "When it responds again, the panel will pick up whatever was pending. Only posts whose time passed more than 60 minutes before it comes back will not go out, and in that case you can propose them again.",
        "If you would like to check, this is what you can look at:",
        "1. If it is your own server, that it is switched on and online (for example, a computer that restarted or went to sleep).",
        "2. If it belongs to a third party, whether its provider has reported any incident.",
        "3. In the panel, the server's current status and what you have scheduled for the next few hours.",
        "If it is a platform server, we are already looking into it. We will write to you again as soon as it responds.",
      ];
  return {
    para: d.para,
    tipo: "service_down",
    idioma: d.idioma,
    asunto: es
      ? `Tu servidor «${d.nombreServidor}» no responde`
      : `Your server “${d.nombreServidor}” is not responding`,
    texto: [textoPlano(parrafos), "", pie.nota, pie.enlace, "", d.origen].join("\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Tu servidor no responde" : "Your server is not responding",
      parrafos,
      boton: { texto: es ? "Abrir el panel" : "Open the panel", enlace: `${d.origen}/servers` },
      notas: [pie.nota],
      enlaceNota: { texto: pie.texto, enlace: pie.enlace },
    }),
  };
}

export function mensajeServidorRecuperado(d: Omit<DatosServidorCaido, "minutos">): MensajeCorreo {
  const es = d.idioma !== "en";
  const pie = pieAviso(es, d.origen);
  const parrafos = es
    ? [
        `Tu servidor «${d.nombreServidor}» vuelve a responder y todo está de nuevo en marcha.`,
        "Por si quieres asegurarte, esto es lo que puedes revisar:",
        "1. En la bandeja, que lo que tenías programado sigue en cola.",
        "2. Las publicaciones cuya hora pasó hace más de 60 minutos antes de que volviera no salen: si echas alguna en falta, puedes proponerla de nuevo.",
        "3. Si el servidor se cae con frecuencia, conviene revisar su conexión o su alojamiento.",
      ]
    : [
        `Your server “${d.nombreServidor}” is responding again and everything is back on track.`,
        "Just to be sure, this is what you can look at:",
        "1. In the inbox, that what you had scheduled is still in the queue.",
        "2. Posts whose time passed more than 60 minutes before it came back do not go out: if you miss one, you can propose it again.",
        "3. If the server goes down often, it is worth checking its connection or hosting.",
      ];
  return {
    para: d.para,
    tipo: "service_down",
    idioma: d.idioma,
    asunto: es
      ? `Tu servidor «${d.nombreServidor}» ha vuelto`
      : `Your server “${d.nombreServidor}” is back`,
    texto: [textoPlano(parrafos), "", pie.nota, pie.enlace, "", d.origen].join("\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Tu servidor ha vuelto" : "Your server is back",
      parrafos,
      boton: { texto: es ? "Abrir el panel" : "Open the panel", enlace: `${d.origen}/servers` },
      notas: [pie.nota],
      enlaceNota: { texto: pie.texto, enlace: pie.enlace },
    }),
  };
}
