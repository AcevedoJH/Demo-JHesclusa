/**
 * Correo de invitación (doc 23 §2.3, «Correo del enlace»): neutro, SIN el código (va por otro canal), con enlaces a
 * los Términos y a la Privacidad y la recomendación de ignorarlo si no se esperaba. Dos versiones: texto plano (con el
 * enlace completo) y HTML con la marca (un botón «Crear mi cuenta» en vez del enlace largo a la vista).
 *
 * Lleva el NOMBRE de quien invita («Javier te ha invitado…»): da confianza (se ve que es una persona conocida y no un
 * correo anónimo) y es seguro porque solo invita el titular o quien él autoriza. Solo el nombre que esa persona tiene
 * en su cuenta, nunca su correo. Si no se conoce (cuenta borrada), se usa la redacción neutra de siempre.
 */
import type { MensajeCorreo } from "../correo/enviador";
import { correoHtml } from "../correo/plantillaHtml";

/**
 * Deja un nombre listo para ir en un asunto, un texto o un HTML: sin caracteres de control ni de dirección de texto
 * (pueden disfrazar o romper el mensaje), sin los signos `< > " = :` (el Worker de avisos los vigila dentro del HTML),
 * con los espacios normalizados y como mucho 60 caracteres. Devuelve `null` si no queda nada utilizable.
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
  /** Nombre de quien invita (de su cuenta). Se limpia aquí; `null` = redacción neutra. */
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
