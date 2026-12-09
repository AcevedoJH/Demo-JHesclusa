/** Texto del correo de verificación de la dirección (BE-12 a4): breve, con enlace y sin datos de más. */
import type { MensajeCorreo } from "./enviador";

export function mensajeVerificacion(
  para: string,
  enlace: string,
  caduca: Date,
  idioma: "es" | "en",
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
  };
}
