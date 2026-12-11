/**
 * Correos del «correo de recuperación» (doc 20 §3.3): el enlace para confirmarlo y la COPIA del enlace de
 * recuperación que va al otro de los dos correos de la cuenta. Texto plano + HTML con la marca, como los demás.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

const hastaTexto = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ") + " UTC";

/** Enlace para confirmar que la persona controla ese correo antes de usarlo para recuperar la contraseña. */
export function mensajeConfirmarCorreoRecuperacion(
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
      tipo: "verify_email",
      idioma: "en",
      asunto: "Confirm your JHesclusa recovery email",
      texto: [
        "Someone asked to use this address as the recovery email of a JHesclusa account. To confirm it, open:",
        enlace,
        "",
        `Valid until ${hasta}. If it was not you, ignore this message: nothing will be set up.`,
      ].join("\n"),
      html: correoHtml({
        idioma: "en",
        origen,
        titulo: "Confirm your recovery email",
        parrafos: [
          "Someone asked to use this address as the recovery email of a JHesclusa account. Press the button to confirm it.",
        ],
        boton: { texto: "Confirm recovery email", enlace },
        notas: [
          `The link is valid until ${hasta}.`,
          "If it was not you, ignore this message: nothing will be set up.",
        ],
      }),
    };
  return {
    para,
    tipo: "verify_email",
    idioma: "es",
    asunto: "Confirma tu correo de recuperación de JHesclusa",
    texto: [
      "Alguien ha pedido usar esta dirección como correo de recuperación de una cuenta de JHesclusa. Para confirmarlo, abre:",
      enlace,
      "",
      `Vale hasta el ${hasta}. Si no has sido tú, ignora este mensaje: no se configurará nada.`,
    ].join("\n"),
    html: correoHtml({
      idioma: "es",
      origen,
      titulo: "Confirma tu correo de recuperación",
      parrafos: [
        "Alguien ha pedido usar esta dirección como correo de recuperación de una cuenta de JHesclusa. Pulsa el botón para confirmarlo.",
      ],
      boton: { texto: "Confirmar correo de recuperación", enlace },
      notas: [
        `El enlace vale hasta el ${hasta}.`,
        "Si no has sido tú, ignora este mensaje: no se configurará nada.",
      ],
    }),
  };
}

/** Aviso a un correo de la cuenta de que se ha confirmado/quitado el correo de recuperación (por si no fue la persona). */
export function mensajeCorreoRecuperacionCambiado(
  para: string,
  quitado: boolean,
  idioma: "es" | "en",
  origen: string,
): MensajeCorreo {
  if (idioma === "en") {
    const frase = quitado
      ? "The recovery email of your JHesclusa account was removed."
      : "A recovery email was set on your JHesclusa account.";
    const nota = "If it was not you, change your password and write to us from the contact form.";
    return {
      para,
      tipo: "password_reset",
      idioma: "en",
      asunto: quitado ? "Recovery email removed" : "Recovery email set",
      texto: `${frase}\n\n${nota}`,
      html: correoHtml({
        idioma: "en",
        origen,
        titulo: quitado ? "Recovery email removed" : "Recovery email set",
        parrafos: [frase, nota],
      }),
    };
  }
  const frase = quitado
    ? "Se ha quitado el correo de recuperación de tu cuenta de JHesclusa."
    : "Se ha configurado un correo de recuperación en tu cuenta de JHesclusa.";
  const nota =
    "Si no has sido tú, cambia tu contraseña y escríbenos desde el formulario de contacto.";
  return {
    para,
    tipo: "password_reset",
    idioma: "es",
    asunto: quitado ? "Correo de recuperación quitado" : "Correo de recuperación configurado",
    texto: `${frase}\n\n${nota}`,
    html: correoHtml({
      idioma: "es",
      origen,
      titulo: quitado ? "Correo de recuperación quitado" : "Correo de recuperación configurado",
      parrafos: [frase, nota],
    }),
  };
}
