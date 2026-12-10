/**
 * Correos de la recuperación de contraseña (doc 20 §3.3): el del enlace y el aviso de «tu contraseña ha cambiado».
 * Como el resto, llevan texto plano (con el enlace completo) y HTML con la marca (con un botón y sin enlace a la vista).
 * Nunca llevan la contraseña ni datos de la cuenta más allá del correo al que se escribe.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

const hastaTexto = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function mensajeRecuperacion(
  para: string,
  enlace: string,
  caduca: Date,
  idioma: "es" | "en",
  origen: string,
): MensajeCorreo {
  const hasta = hastaTexto(caduca);
  if (idioma === "en")
    return {
      para,
      tipo: "password_reset",
      idioma: "en",
      asunto: "Reset your JHesclusa password",
      texto: [
        "Open this link to choose a new password:",
        enlace,
        "",
        `It is valid until ${hasta} and works only once. If you did not ask for it, ignore this message: your password will not change.`,
      ].join("\n"),
      html: correoHtml({
        idioma: "en",
        origen,
        titulo: "Reset your password",
        parrafos: ["Press the button to choose a new password for your JHesclusa account."],
        boton: { texto: "Choose a new password", enlace },
        notas: [
          `The link is valid until ${hasta} and works only once.`,
          "If you did not ask for it, ignore this message: your password will not change.",
        ],
      }),
    };
  return {
    para,
    tipo: "password_reset",
    idioma: "es",
    asunto: "Restablece tu contraseña de JHesclusa",
    texto: [
      "Abre este enlace para elegir una contraseña nueva:",
      enlace,
      "",
      `Vale hasta el ${hasta} y solo se puede usar una vez. Si no lo has pedido, ignora este mensaje: tu contraseña no cambiará.`,
    ].join("\n"),
    html: correoHtml({
      idioma: "es",
      origen,
      titulo: "Restablece tu contraseña",
      parrafos: ["Pulsa el botón para elegir una contraseña nueva para tu cuenta de JHesclusa."],
      boton: { texto: "Elegir contraseña nueva", enlace },
      notas: [
        `El enlace vale hasta el ${hasta} y solo se puede usar una vez.`,
        "Si no lo has pedido, ignora este mensaje: tu contraseña no cambiará.",
      ],
    }),
  };
}

/** Aviso tras el cambio: por si quien lo ha hecho no es la persona (entonces debe actuar cuanto antes). */
export function mensajeClaveCambiada(
  para: string,
  cuando: Date,
  idioma: "es" | "en",
  origen: string,
  /** `true` si se cerraron todas las sesiones; `false` si la persona eligió mantenerlas abiertas. */
  sesionesCerradas: boolean,
): MensajeCorreo {
  const a = hastaTexto(cuando);
  const sesionesEn = sesionesCerradas
    ? "All your open sessions were closed."
    : "Your open sessions were kept open, as you chose. If it was not you, close them from My account.";
  const sesionesEs = sesionesCerradas
    ? "Se cerraron todas tus sesiones abiertas."
    : "Tus sesiones abiertas se mantuvieron, como elegiste. Si no has sido tú, ciérralas desde Mi cuenta.";
  if (idioma === "en")
    return {
      para,
      tipo: "password_reset",
      idioma: "en",
      asunto: "Your JHesclusa password has changed",
      texto: [
        `Your JHesclusa password was changed on ${a}. ${sesionesEn}`,
        "",
        "If it was not you, change it again and write to us from the contact form of JHesclusa as soon as possible.",
      ].join("\n"),
      html: correoHtml({
        idioma: "en",
        origen,
        titulo: "Your password has changed",
        parrafos: [
          `Your JHesclusa password was changed on ${a}. ${sesionesEn}`,
          "If it was not you, change it again and write to us from the contact form of JHesclusa as soon as possible.",
        ],
      }),
    };
  return {
    para,
    tipo: "password_reset",
    idioma: "es",
    asunto: "Tu contraseña de JHesclusa ha cambiado",
    texto: [
      `Tu contraseña de JHesclusa se cambió el ${a}. ${sesionesEs}`,
      "",
      "Si no has sido tú, cámbiala de nuevo y escríbenos cuanto antes desde el formulario de contacto de JHesclusa.",
    ].join("\n"),
    html: correoHtml({
      idioma: "es",
      origen,
      titulo: "Tu contraseña ha cambiado",
      parrafos: [
        `Tu contraseña de JHesclusa se cambió el ${a}. ${sesionesEs}`,
        "Si no has sido tú, cámbiala de nuevo y escríbenos cuanto antes desde el formulario de contacto de JHesclusa.",
      ],
    }),
  };
}
