/**
 * Aviso de acceso desde un dispositivo nuevo. Texto plano + HTML con la marca. Lleva el resumen del navegador y la
 * hora (UTC), nunca la IP ni datos de la sesión; el botón lleva a «he olvidado mi contraseña» (cambiarla cierra
 * todas las sesiones por defecto). Sin enlaces largos a la vista.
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
