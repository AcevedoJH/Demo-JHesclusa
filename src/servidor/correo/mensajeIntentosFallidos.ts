/**
 * Aviso de «varios intentos fallidos de entrar en tu cuenta» (2026-12-11, idea del titular): se envía cuando la cuenta
 * acaba de quedar bloqueada temporalmente por contraseñas incorrectas. No lleva IP ni datos del intento: solo dice
 * qué pasó y qué hacer.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

const duracion = (s: number, idioma: "es" | "en") => {
  if (s >= 3600) return idioma === "es" ? `${Math.round(s / 3600)} h` : `${Math.round(s / 3600)} h`;
  return idioma === "es" ? `${Math.round(s / 60)} min` : `${Math.round(s / 60)} min`;
};

export function mensajeIntentosFallidos(
  para: string,
  bloqueoSegundos: number,
  idioma: "es" | "en",
  origen: string,
): MensajeCorreo {
  const espera = duracion(bloqueoSegundos, idioma);
  if (idioma === "en") {
    const frase = `Someone tried to sign in to your JHesclusa account with a wrong password several times in a row. For your security, new attempts are blocked for ${espera}.`;
    const nota =
      "If it was you, wait and try again (or use “Forgot your password?”). If it was not you, nothing was accessed, but we recommend changing your password and turning on two-step verification.";
    return {
      para,
      tipo: "password_reset",
      idioma: "en",
      asunto: "Several failed sign-in attempts on your JHesclusa account",
      texto: `${frase}\n\n${nota}`,
      html: correoHtml({
        idioma: "en",
        origen,
        titulo: "Several failed sign-in attempts",
        parrafos: [frase, nota],
      }),
    };
  }
  const frase = `Alguien ha intentado entrar en tu cuenta de JHesclusa con una contraseña incorrecta varias veces seguidas. Por tu seguridad, los nuevos intentos quedan bloqueados durante ${espera}.`;
  const nota =
    "Si has sido tú, espera y vuelve a probar (o usa «¿Has olvidado tu contraseña?»). Si no has sido tú, no se ha accedido a nada, pero te recomendamos cambiar tu contraseña y activar la verificación en dos pasos.";
  return {
    para,
    tipo: "password_reset",
    idioma: "es",
    asunto: "Varios intentos fallidos de entrar en tu cuenta de JHesclusa",
    texto: `${frase}\n\n${nota}`,
    html: correoHtml({
      idioma: "es",
      origen,
      titulo: "Varios intentos fallidos de entrar",
      parrafos: [frase, nota],
    }),
  };
}
