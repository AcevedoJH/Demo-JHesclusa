/**
 * Aviso a la persona cuando el titular le da, cambia o quita permisos de administración (doc 20 §3.10, regla 1).
 * Texto plano + HTML con la marca; sin enlaces largos (solo el botón al panel) ni datos de nadie más.
 */
import type { MensajeCorreo } from "./enviador";
import { fechaHoraCorreo } from "./fechaHora";
import { correoHtml } from "./plantillaHtml";

type Idioma = "es" | "en";

const NOMBRES: Record<Idioma, Record<string, string>> = {
  es: {
    users_view: "Usuarios: solo ver",
    users_manage: "Usuarios: ver y gestionar (suspender, reactivar, 2FA)",
    moderation_view: "Moderación: solo ver",
    moderation_manage: "Moderación: ver y gestionar (decidir y responder)",
    invitations_send: "Invitaciones: solo invitar",
    invitations_manage: "Invitaciones: invitar y gestionar (revocar y borrar)",
  },
  en: {
    users_view: "Users: view only",
    users_manage: "Users: view and manage (suspend, reactivate, 2FA)",
    moderation_view: "Moderation: view only",
    moderation_manage: "Moderation: view and manage (decide and reply)",
    invitations_send: "Invitations: invite only",
    invitations_manage: "Invitations: invite and manage (revoke and delete)",
  },
};

export interface DatosRolAdmin {
  para: string;
  /** `null` = se le han quitado todos los permisos. */
  permisos: readonly string[] | null;
  caducaEn: Date | null;
  idioma: Idioma;
  origen: string;
}

export function mensajeRolAdmin(d: DatosRolAdmin): MensajeCorreo {
  const es = d.idioma !== "en";
  // Solo se nombra el nivel más alto de cada área (el de abajo va implícito).
  const todos = d.permisos ?? [];
  const lista = todos
    .filter((p) => !(p === "users_view" && todos.includes("users_manage")))
    .filter((p) => !(p === "moderation_view" && todos.includes("moderation_manage")))
    .filter((p) => !(p === "invitations_send" && todos.includes("invitations_manage")))
    .map((p) => NOMBRES[d.idioma][p] ?? p);
  const base = { para: d.para, tipo: "moderation" as const, idioma: d.idioma };
  if (d.permisos === null) {
    const asunto = es
      ? "Tus permisos de administración de JHesclusa han terminado"
      : "Your JHesclusa administration permissions have ended";
    const parrafo = es
      ? "El titular te ha quitado los permisos de administración. Tu cuenta sigue funcionando con normalidad."
      : "The owner has removed your administration permissions. Your account keeps working as usual.";
    return {
      ...base,
      asunto,
      texto: parrafo,
      html: correoHtml({
        idioma: d.idioma,
        origen: d.origen,
        titulo: es ? "Permisos de administración retirados" : "Administration permissions removed",
        parrafos: [parrafo],
      }),
    };
  }
  const asunto = es
    ? "Tienes permisos de administración en JHesclusa"
    : "You have administration permissions on JHesclusa";
  const parrafos = [
    es
      ? `El titular te ha dado estos permisos: ${lista.join(", ")}.`
      : `The owner has given you these permissions: ${lista.join(", ")}.`,
    d.caducaEn
      ? es
        ? `Valen hasta el ${fechaHoraCorreo(d.caducaEn, "es")}.`
        : `They are valid until ${fechaHoraCorreo(d.caducaEn, "en")}.`
      : es
        ? "No tienen fecha de caducidad; el titular puede quitarlos cuando quiera."
        : "They have no expiry date; the owner can remove them at any time.",
    es
      ? "Solo verás las pantallas que tu permiso permite. Úsalo con confidencialidad y el mínimo necesario."
      : "You will only see the screens your permission allows. Use it confidentially and only as needed.",
  ];
  return {
    ...base,
    asunto,
    texto: parrafos.join("\n\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Nuevos permisos de administración" : "New administration permissions",
      parrafos,
      boton: { texto: es ? "Abrir JHesclusa" : "Open JHesclusa", enlace: d.origen },
    }),
  };
}
