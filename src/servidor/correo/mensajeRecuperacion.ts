/**
 * Password recovery emails: the one with the link and the "your password has changed" notice.
 * Like the rest, they carry plain text (with the full link) and branded HTML (with a button and no link in view).
 * They never carry the password nor account data beyond the email they are written to.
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

/** Notice after the change: in case whoever did it is not the person (then they must act as soon as possible). */
export function mensajeClaveCambiada(
  para: string,
  cuando: Date,
  idioma: "es" | "en",
  origen: string,
  /** `true` if all sessions were closed; `false` if the person chose to keep them open. */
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
