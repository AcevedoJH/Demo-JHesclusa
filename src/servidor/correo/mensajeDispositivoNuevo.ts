/**
 * Notice of sign-in from a new device. Plain text + branded HTML. It carries the browser summary and the
 * time (UTC), never the IP nor session data; the button leads to "I forgot my password" (changing it closes
 * all sessions by default). No long links in view.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

export interface DatosDispositivoNuevo {
  para: string;
  resumen: string;
  cuando: Date;
  idioma: "es" | "en";
  origen: string;
}

const utc = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function mensajeDispositivoNuevo(d: DatosDispositivoNuevo): MensajeCorreo {
  const es = d.idioma !== "en";
  const enlace = `${d.origen}/forgot-password`;
  const parrafos = es
    ? [
        `Hemos detectado un acceso a tu cuenta de JHesclusa desde un dispositivo nuevo: ${d.resumen}, el ${utc(d.cuando)}.`,
        "Si has sido tú, no tienes que hacer nada.",
        "Si NO has sido tú, cambia tu contraseña ahora: al hacerlo se cierran todas las sesiones abiertas.",
      ]
    : [
        `We detected a sign-in to your JHesclusa account from a new device: ${d.resumen}, on ${utc(d.cuando)}.`,
        "If it was you, there is nothing to do.",
        "If it was NOT you, change your password now: doing so closes all open sessions.",
      ];
  return {
    para: d.para,
    tipo: "new_device",
    idioma: d.idioma,
    asunto: es ? "Nuevo acceso a tu cuenta de JHesclusa" : "New sign-in to your JHesclusa account",
    texto: [...parrafos, "", es ? "Cambiar la contraseña:" : "Change the password:", enlace].join(
      "\n",
    ),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Nuevo acceso a tu cuenta" : "New sign-in to your account",
      parrafos,
      boton: {
        texto: es ? "No he sido yo: cambiar la contraseña" : "It wasn't me: change the password",
        enlace,
      },
    }),
  };
}
