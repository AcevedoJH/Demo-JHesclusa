/**
 * Texto del correo de invitación (doc 23 §2.3, «Correo del enlace»): neutro, SIN el código (va por otro canal),
 * con enlaces a los Términos y a la Privacidad y la recomendación de ignorarlo si no se esperaba.
 */
import type { MensajeCorreo } from "../correo/enviador";

export function mensajeInvitacion(
  para: string,
  enlace: string,
  origen: string,
  caduca: Date,
  idioma: "es" | "en",
): MensajeCorreo {
  const fecha = caduca.toISOString().slice(0, 10);
  if (idioma === "en")
    return {
      para,
      tipo: "invitation",
      idioma: "en",
      asunto: "Your invitation to JHesclusa",
      texto: [
        "You have been invited to JHesclusa (closed beta).",
        "",
        `Open this link to create your account (valid until ${fecha}): ${enlace}`,
        "You will also need an invitation code that the person who invited you gives you separately.",
        "",
        `Terms: ${origen}/terms · Privacy: ${origen}/privacy`,
        "If you were not expecting this message, you can ignore it: nothing happens unless you use the link.",
      ].join("\n"),
    };
  return {
    para,
    tipo: "invitation",
    idioma: "es",
    asunto: "Tu invitación a JHesclusa",
    texto: [
      "Te han invitado a JHesclusa (beta cerrada).",
      "",
      `Abre este enlace para crear tu cuenta (válido hasta el ${fecha}): ${enlace}`,
      "Necesitarás además un código de invitación que te entregará por otro canal quien te invitó.",
      "",
      `Términos: ${origen}/terms · Privacidad: ${origen}/privacy`,
      "Si no esperabas este mensaje, ignóralo: no pasa nada si no usas el enlace.",
    ].join("\n"),
  };
}
