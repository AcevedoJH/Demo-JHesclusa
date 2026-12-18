/**
 * Notice to the person when the owner resets their two-step verification (because they lost the
 * device and the recovery codes). If they did not ask for it, they must change the password and report it.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

export function mensajeReinicio2fa(d: {
  para: string;
  idioma: "es" | "en";
  origen: string;
}): MensajeCorreo {
  const es = d.idioma !== "en";
  const asunto = es
    ? "Se ha reiniciado la verificación en dos pasos de tu cuenta de JHesclusa"
    : "Two-step verification was reset on your JHesclusa account";
  const parrafos = [
    es
      ? "El titular ha desactivado la verificación en dos pasos de tu cuenta, tras comprobar tu identidad. Ya puedes entrar solo con tu contraseña."
      : "The owner has turned off two-step verification on your account, after checking your identity. You can now sign in with your password alone.",
    es
      ? "Te recomendamos volver a activarla en cuanto entres (Cuenta → Seguridad) y guardar los códigos de recuperación en un lugar seguro."
      : "We recommend turning it back on as soon as you sign in (Account → Security) and keeping your recovery codes somewhere safe.",
    es
      ? "Si no pediste este cambio, cambia tu contraseña de inmediato y escríbenos."
      : "If you did not ask for this change, change your password right away and contact us.",
  ];
  return {
    para: d.para,
    tipo: "moderation",
    idioma: d.idioma,
    asunto,
    texto: parrafos.join("\n\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Verificación en dos pasos reiniciada" : "Two-step verification reset",
      parrafos,
      boton: { texto: es ? "Abrir JHesclusa" : "Open JHesclusa", enlace: d.origen },
    }),
  };
}
