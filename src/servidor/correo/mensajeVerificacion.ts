/**
 * Correo de verificación de la dirección (BE-12 a4): breve, con un botón y sin datos de más. Lleva dos versiones:
 * texto plano (con el enlace completo) y HTML con la marca (con un botón en lugar del enlace a la vista).
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

export function mensajeVerificacion(
  para: string,
  enlace: string,
  caduca: Date,
  idioma: "es" | "en",
  /** Dirección base del panel (para el logo y los enlaces legales del HTML). */
  origen: string,
): MensajeCorreo {
  const hasta = caduca.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  if (idioma === "en")
    return {
      para,
      tipo: "verify_email",
      idioma: "en",
      asunto: "Confirm your email address on JHesclusa",
      texto: [
        "Open this link to confirm your email address:",
        enlace,
        "",
        `It is valid until ${hasta}. If you did not create an account, you can ignore this message.`,
      ].join("\n"),
      html: correoHtml({
        idioma: "en",
        origen,
        titulo: "Confirm your email address",
        parrafos: [
          "Press the button to confirm your email address and finish creating your account.",
        ],
        boton: { texto: "Confirm my email", enlace },
        notas: [
          `The link is valid until ${hasta}.`,
          "If you did not create an account, you can ignore this message.",
        ],
      }),
    };
  return {
    para,
    tipo: "verify_email",
    idioma: "es",
    asunto: "Confirma tu correo en JHesclusa",
    texto: [
      "Abre este enlace para confirmar tu dirección de correo:",
      enlace,
      "",
      `Vale hasta el ${hasta}. Si no has creado una cuenta, ignora este mensaje.`,
    ].join("\n"),
    html: correoHtml({
      idioma: "es",
      origen,
      titulo: "Confirma tu correo",
      parrafos: [
        "Pulsa el botón para confirmar tu dirección de correo y terminar de crear tu cuenta.",
      ],
      boton: { texto: "Confirmar mi correo", enlace },
      notas: [
        `El enlace vale hasta el ${hasta}.`,
        "Si no has creado una cuenta, ignora este mensaje.",
      ],
    }),
  };
}
