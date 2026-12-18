/**
 * Emails for the email-address change. Three messages:
 *   - `mensajeConfirmarCorreoNuevo`: to the NEW email, with the link to confirm (24 h).
 *   - `mensajeCorreoCambiado`: to the OLD email, when the change is already in force: warns and gives a link to REVERT it (7 days).
 *   - `mensajeCambioRevertido`: to the OLD email, when someone has reverted it.
 * All with plain text (full link) and branded HTML (button, no link in view). No passwords nor more
 * account data than the addresses involved.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

const utc = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
type Idioma = "es" | "en";

export function mensajeConfirmarCorreoNuevo(
  para: string,
  enlace: string,
  caduca: Date,
  idioma: Idioma,
  origen: string,
): MensajeCorreo {
  const hasta = utc(caduca);
  if (idioma === "en")
    return {
      para,
      tipo: "verify_email",
      idioma: "en",
      asunto: "Confirm your new email address on JHesclusa",
      texto: [
        "Open this link to confirm this address as the new email of your JHesclusa account:",
        enlace,
        "",
        `It is valid until ${hasta}. If you did not ask for this change, ignore this message: nothing will change.`,
      ].join("\n"),
      html: correoHtml({
        idioma,
        origen,
        titulo: "Confirm your new email",
        parrafos: ["Press the button to use this address as the email of your JHesclusa account."],
        boton: { texto: "Confirm the change", enlace },
        notas: [
          `The link is valid until ${hasta}.`,
          "If you did not ask for this change, ignore this message: nothing will change.",
        ],
      }),
    };
  return {
    para,
    tipo: "verify_email",
    idioma: "es",
    asunto: "Confirma tu nuevo correo en JHesclusa",
    texto: [
      "Abre este enlace para confirmar esta dirección como el nuevo correo de tu cuenta de JHesclusa:",
      enlace,
      "",
      `Vale hasta el ${hasta}. Si no has pedido este cambio, ignora este mensaje: no cambiará nada.`,
    ].join("\n"),
    html: correoHtml({
      idioma,
      origen,
      titulo: "Confirma tu nuevo correo",
      parrafos: [
        "Pulsa el botón para usar esta dirección como el correo de tu cuenta de JHesclusa.",
      ],
      boton: { texto: "Confirmar el cambio", enlace },
      notas: [
        `El enlace vale hasta el ${hasta}.`,
        "Si no has pedido este cambio, ignora este mensaje: no cambiará nada.",
      ],
    }),
  };
}

/** Notice to the old email: the change is done and can be undone for 7 days. */
export function mensajeCorreoCambiado(
  para: string,
  enlaceRevertir: string,
  hasta: Date,
  idioma: Idioma,
  origen: string,
): MensajeCorreo {
  const limite = utc(hasta);
  if (idioma === "en")
    return {
      para,
      tipo: "password_reset", // account security notice (the list of kinds is closed)
      idioma: "en",
      asunto: "The email of your JHesclusa account has changed",
      texto: [
        "The email address of your JHesclusa account was changed. From now on you sign in with the new address.",
        "",
        "If it was you, there is nothing to do. If it was NOT you, undo the change with this link:",
        enlaceRevertir,
        "",
        `The link is valid until ${limite}. After undoing it, change your password too.`,
      ].join("\n"),
      html: correoHtml({
        idioma,
        origen,
        titulo: "Your account email has changed",
        parrafos: [
          "The email address of your JHesclusa account was changed. From now on you sign in with the new address.",
          "If it was you, there is nothing to do. If it was not you, undo the change now.",
        ],
        boton: { texto: "Undo the change", enlace: enlaceRevertir },
        notas: [`The link is valid until ${limite}. After undoing it, change your password too.`],
      }),
    };
  return {
    para,
    tipo: "password_reset", // account security notice (the list of kinds is closed)
    idioma: "es",
    asunto: "El correo de tu cuenta de JHesclusa ha cambiado",
    texto: [
      "La dirección de correo de tu cuenta de JHesclusa ha cambiado. A partir de ahora entras con la dirección nueva.",
      "",
      "Si has sido tú, no tienes que hacer nada. Si NO has sido tú, deshaz el cambio con este enlace:",
      enlaceRevertir,
      "",
      `El enlace vale hasta el ${limite}. Después de deshacerlo, cambia también tu contraseña.`,
    ].join("\n"),
    html: correoHtml({
      idioma,
      origen,
      titulo: "El correo de tu cuenta ha cambiado",
      parrafos: [
        "La dirección de correo de tu cuenta de JHesclusa ha cambiado. A partir de ahora entras con la dirección nueva.",
        "Si has sido tú, no tienes que hacer nada. Si no has sido tú, deshaz el cambio ahora.",
      ],
      boton: { texto: "Deshacer el cambio", enlace: enlaceRevertir },
      notas: [
        `El enlace vale hasta el ${limite}. Después de deshacerlo, cambia también tu contraseña.`,
      ],
    }),
  };
}

export function mensajeCambioRevertido(
  para: string,
  idioma: Idioma,
  origen: string,
): MensajeCorreo {
  if (idioma === "en")
    return {
      para,
      tipo: "password_reset",
      idioma: "en",
      asunto: "The email change on your JHesclusa account was undone",
      texto: [
        "The email change on your JHesclusa account was undone and this address is your account email again. All open sessions were closed.",
        "",
        "Because someone could have had access to your account, change your password now using “Forgot your password?” on the sign-in page.",
      ].join("\n"),
      html: correoHtml({
        idioma,
        origen,
        titulo: "The email change was undone",
        parrafos: [
          "This address is your JHesclusa account email again, and all open sessions were closed.",
          "Because someone could have had access to your account, change your password now using “Forgot your password?” on the sign-in page.",
        ],
      }),
    };
  return {
    para,
    tipo: "password_reset",
    idioma: "es",
    asunto: "Se ha deshecho el cambio de correo de tu cuenta de JHesclusa",
    texto: [
      "Se ha deshecho el cambio de correo de tu cuenta de JHesclusa: esta dirección vuelve a ser la de tu cuenta y se han cerrado todas las sesiones abiertas.",
      "",
      "Como alguien pudo tener acceso a tu cuenta, cambia ya tu contraseña con «¿Has olvidado tu contraseña?» en la página de acceso.",
    ].join("\n"),
    html: correoHtml({
      idioma,
      origen,
      titulo: "Se ha deshecho el cambio de correo",
      parrafos: [
        "Esta dirección vuelve a ser la de tu cuenta de JHesclusa y se han cerrado todas las sesiones abiertas.",
        "Como alguien pudo tener acceso a tu cuenta, cambia ya tu contraseña con «¿Has olvidado tu contraseña?» en la página de acceso.",
      ],
    }),
  };
}
