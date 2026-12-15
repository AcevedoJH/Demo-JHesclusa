/**
 * Aviso de que se ha vinculado (o desvinculado) una cuenta de Google, Microsoft o GitHub a la cuenta de la persona.
 * Es un aviso de SEGURIDAD: si no ha sido ella, debe cambiar la contraseña (cierra todas las sesiones).
 *
 * Usa el tipo `new_device` (aviso de seguridad de la cuenta) porque el Worker de avisos solo admite una lista cerrada
 * de tipos (doc 39) y así no hace falta tocarlo ni volver a desplegarlo.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

export interface DatosCuentaVinculada {
  para: string;
  /** Nombre legible del proveedor: «Google», «Microsoft» o «GitHub». */
  proveedor: string;
  accion: "vinculada" | "desvinculada";
  cuando: Date;
  idioma: "es" | "en";
  origen: string;
}

const utc = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function mensajeCuentaVinculada(d: DatosCuentaVinculada): MensajeCorreo {
  const es = d.idioma !== "en";
  const enlace = `${d.origen}/forgot-password`;
  const vinc = d.accion === "vinculada";
  const parrafos = es
    ? [
        vinc
          ? `Se ha vinculado una cuenta de ${d.proveedor} a tu cuenta de JHesclusa el ${utc(d.cuando)}. Desde ahora podrás entrar también con ella.`
          : `Se ha desvinculado la cuenta de ${d.proveedor} de tu cuenta de JHesclusa el ${utc(d.cuando)}.`,
        "Si has sido tú, no tienes que hacer nada.",
        "Si NO has sido tú, cambia tu contraseña ahora: al hacerlo se cierran todas las sesiones abiertas.",
      ]
    : [
        vinc
          ? `A ${d.proveedor} account was linked to your JHesclusa account on ${utc(d.cuando)}. From now on you can also sign in with it.`
          : `The ${d.proveedor} account was unlinked from your JHesclusa account on ${utc(d.cuando)}.`,
        "If it was you, there is nothing to do.",
        "If it was NOT you, change your password now: doing so closes all open sessions.",
      ];
  const asunto = es
    ? vinc
      ? `Has vinculado ${d.proveedor} a tu cuenta de JHesclusa`
      : `Has desvinculado ${d.proveedor} de tu cuenta de JHesclusa`
    : vinc
      ? `You linked ${d.proveedor} to your JHesclusa account`
      : `You unlinked ${d.proveedor} from your JHesclusa account`;
  return {
    para: d.para,
    tipo: "new_device",
    idioma: d.idioma,
    asunto,
    texto: [...parrafos, "", es ? "Cambiar la contraseña:" : "Change the password:", enlace].join(
      "\n",
    ),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Cambio en tus formas de entrar" : "Change to your sign-in methods",
      parrafos,
      boton: {
        texto: es ? "No he sido yo: cambiar la contraseña" : "It wasn't me: change the password",
        enlace,
      },
    }),
  };
}
