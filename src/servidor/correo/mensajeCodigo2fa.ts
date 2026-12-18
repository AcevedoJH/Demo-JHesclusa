/**
 * Email with the one-time code of two-step verification BY EMAIL (to enable it and to sign in).
 * The code goes in the body (not in the subject: subjects show in notifications and on lock screens).
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

export function mensajeCodigo2fa(d: {
  para: string;
  codigo: string;
  idioma: "es" | "en";
  origen: string;
  minutos: number;
}): MensajeCorreo {
  const es = d.idioma !== "en";
  const asunto = es ? "Tu código de verificación de JHesclusa" : "Your JHesclusa verification code";
  const parrafos = [
    es
      ? `Tu código para verificar tu identidad es: ${d.codigo}`
      : `Your code to verify your identity is: ${d.codigo}`,
    es
      ? `Caduca en ${d.minutos} minutos y solo sirve una vez.`
      : `It expires in ${d.minutos} minutes and works only once.`,
    es
      ? "Si no has sido tú, no lo compartas con nadie y cambia tu contraseña: alguien la conoce."
      : "If this wasn't you, don't share it with anyone and change your password: someone knows it.",
  ];
  return {
    para: d.para,
    tipo: "verify_email",
    idioma: d.idioma,
    asunto,
    texto: parrafos.join("\n\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Código de verificación" : "Verification code",
      parrafos,
    }),
  };
}
