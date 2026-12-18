/**
 * Invitation email: neutral, WITHOUT the code (it goes through another channel), with links to
 * the Terms and the Privacy policy and the advice to ignore it if it was not expected. Two versions: plain text (with the
 * full link) and branded HTML (a "Create my account" button instead of the long link in view).
 *
 * It carries the NAME of whoever invites ("Javier has invited you…"): it builds trust (it shows a known person and not an
 * anonymous email) and it is safe because only the owner, or whoever they authorise, invites. Only the name that person has
 * in their account, never their email. If it is not known (deleted account), the usual neutral wording is used.
 */
import type { MensajeCorreo } from "../correo/enviador";
import { correoHtml } from "../correo/plantillaHtml";

/**
 * Leaves a name ready to go in a subject, a text or an HTML: without control or text-direction characters
 * (they can disguise or break the message), without the signs `< > " = :` (the notice Worker watches them inside HTML),
 * with normalised spaces and at most 60 characters. Returns `null` if nothing usable is left.
 */
export function nombreParaCorreo(nombre: string | null | undefined): string | null {
  if (!nombre) return null;
  const limpio = nombre
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>"=:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
  return limpio === "" ? null : limpio;
}

export function mensajeInvitacion(
  para: string,
  enlace: string,
  origen: string,
  caduca: Date,
  idioma: "es" | "en",
  /** Name of whoever invites (from their account). It is cleaned here; `null` = neutral wording. */
  invitador: string | null = null,
): MensajeCorreo {
  const fecha = caduca.toISOString().slice(0, 10);
  const quien = nombreParaCorreo(invitador);
  if (idioma === "en") {
    const titulo = quien
      ? `${quien} has invited you to JHesclusa`
      : "You have been invited to JHesclusa";
    return {
      para,
      tipo: "invitation",
      idioma: "en",
      asunto: quien ? titulo : "Your invitation to JHesclusa",
      texto: [
        quien
          ? `${quien} has invited you to JHesclusa (closed beta).`
          : "You have been invited to JHesclusa (closed beta).",
        "",
        `Open this link to create your account (valid until ${fecha}): ${enlace}`,
        "You will also need an invitation code that the person who invited you gives you separately.",
        "",
        `Terms: ${origen}/terms · Privacy: ${origen}/privacy`,
        "If you were not expecting this message, you can ignore it: nothing happens unless you use the link.",
      ].join("\n"),
      html: correoHtml({
        idioma: "en",
        origen,
        titulo,
        parrafos: [
          quien
            ? `${quien} has invited you to the JHesclusa closed beta. Press the button to create your account.`
            : "You have been invited to the JHesclusa closed beta. Press the button to create your account.",
          "You will also need an invitation code that the person who invited you gives you separately.",
        ],
        boton: { texto: "Create my account", enlace },
        notas: [
          `The link is valid until ${fecha}.`,
          "If you were not expecting this message, you can ignore it: nothing happens unless you use the button.",
        ],
      }),
    };
  }
  const titulo = quien ? `${quien} te ha invitado a JHesclusa` : "Te han invitado a JHesclusa";
  return {
    para,
    tipo: "invitation",
    idioma: "es",
    asunto: quien ? titulo : "Tu invitación a JHesclusa",
    texto: [
      quien
        ? `${quien} te ha invitado a JHesclusa (beta cerrada).`
        : "Te han invitado a JHesclusa (beta cerrada).",
      "",
      `Abre este enlace para crear tu cuenta (válido hasta el ${fecha}): ${enlace}`,
      "Necesitarás además un código de invitación que te entregará por otro canal quien te invitó.",
      "",
      `Términos: ${origen}/terms · Privacidad: ${origen}/privacy`,
      "Si no esperabas este mensaje, ignóralo: no pasa nada si no usas el enlace.",
    ].join("\n"),
    html: correoHtml({
      idioma: "es",
      origen,
      titulo,
      parrafos: [
        quien
          ? `${quien} te ha invitado a la beta cerrada de JHesclusa. Pulsa el botón para crear tu cuenta.`
          : "Te han invitado a la beta cerrada de JHesclusa. Pulsa el botón para crear tu cuenta.",
        "Necesitarás además un código de invitación que te entregará por otro canal quien te invitó.",
      ],
      boton: { texto: "Crear mi cuenta", enlace },
      notas: [
        `El enlace vale hasta el ${fecha}.`,
        "Si no esperabas este mensaje, ignóralo: no pasa nada si no usas el botón.",
      ],
    }),
  };
}
