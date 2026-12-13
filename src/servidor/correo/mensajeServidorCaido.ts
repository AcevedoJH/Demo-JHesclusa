/**
 * Correos de «tu servidor está caído» y «tu servidor ha vuelto» (doc 32, BE-9/BE-17; ADR-046). Solo llevan el NOMBRE del
 * servidor y la duración: ni direcciones internas ni tokens. Avisan de lo que importa de verdad: las publicaciones
 * programadas no salen si el servidor vuelve más de 60 minutos después de su hora (tolerancia del planificador).
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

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
  const min = Math.max(1, Math.floor(d.minutos));
  const parrafos = es
    ? [
        `Tu servidor «${d.nombreServidor}» lleva unos ${min} minutos sin responder.`,
        "Mientras esté caído no podrá enviar nada. Si vuelve más de 60 minutos después de la hora de una publicación programada, esa publicación NO saldrá.",
        "Si es un servidor de la plataforma, ya lo estamos revisando. Si es uno tuyo, comprueba que está encendido y accesible.",
        "Te avisaremos de nuevo cuando vuelva a responder.",
      ]
    : [
        `Your server “${d.nombreServidor}” has not responded for about ${min} minutes.`,
        "While it is down it cannot send anything. If it comes back more than 60 minutes after the time of a scheduled post, that post will NOT go out.",
        "If it is a platform server, we are already looking into it. If it is your own, check that it is running and reachable.",
        "We will let you know again when it responds.",
      ];
  return {
    para: d.para,
    tipo: "service_down",
    idioma: d.idioma,
    asunto: es
      ? `Tu servidor «${d.nombreServidor}» no responde`
      : `Your server “${d.nombreServidor}” is not responding`,
    texto: [...parrafos, "", d.origen].join("\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Tu servidor no responde" : "Your server is not responding",
      parrafos,
      boton: { texto: es ? "Abrir el panel" : "Open the panel", enlace: `${d.origen}/servers` },
    }),
  };
}

export function mensajeServidorRecuperado(d: Omit<DatosServidorCaido, "minutos">): MensajeCorreo {
  const es = d.idioma !== "en";
  const parrafos = es
    ? [
        `Tu servidor «${d.nombreServidor}» vuelve a responder.`,
        "Revisa en el panel que lo que tenías programado sigue en marcha: las publicaciones cuya hora pasó más de 60 minutos antes no salen.",
      ]
    : [
        `Your server “${d.nombreServidor}” is responding again.`,
        "Check in the panel that what you had scheduled is still on track: posts whose time passed more than 60 minutes ago do not go out.",
      ];
  return {
    para: d.para,
    tipo: "service_down",
    idioma: d.idioma,
    asunto: es
      ? `Tu servidor «${d.nombreServidor}» ha vuelto`
      : `Your server “${d.nombreServidor}” is back`,
    texto: [...parrafos, "", d.origen].join("\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Tu servidor ha vuelto" : "Your server is back",
      parrafos,
      boton: { texto: es ? "Abrir el panel" : "Open the panel", enlace: `${d.origen}/servers` },
    }),
  };
}
