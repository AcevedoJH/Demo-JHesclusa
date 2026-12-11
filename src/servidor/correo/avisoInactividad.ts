/**
 * Correo de «tu cuenta lleva casi un año sin actividad» (doc 20 §3.8b). Bilingüe (es + en en el mismo mensaje) salvo
 * que la persona haya elegido idioma de notificaciones: entonces solo en ese. Sin enlaces con token: solo la dirección del panel. Dice QUÉ pasa,
 * CUÁNDO y CÓMO evitarlo (basta con iniciar sesión).
 */
export interface DatosAvisoInactividad {
  urlPanel: string;
  /** Fecha (AAAA-MM-DD) a partir de la cual la cuenta pasaría a baja si no entra. */
  fechaLimite: string;
  /** Días de gracia que tendrá después (14). */
  diasGracia: number;
}

export function componerAvisoInactividad(
  d: DatosAvisoInactividad,
  idioma: "es" | "en" | null = null,
): {
  asunto: string;
  texto: string;
} {
  const es = [
    "Hola,",
    "",
    "Llevas casi un año sin entrar en JHesclusa. Para no guardar datos de cuentas abandonadas, las cuentas con 12 meses sin actividad pasan a baja.",
    "",
    `Si no inicias sesión antes del ${d.fechaLimite}, tu cuenta pasará a baja programada y, tras ${d.diasGracia} días más de gracia, se borrará junto con tus servidores, tokens y datos.`,
    "",
    `Para conservarla basta con iniciar sesión: ${d.urlPanel}`,
    "Puedes descargar tus datos desde «Mi cuenta» cuando quieras.",
    "",
    "Si ya no la quieres, no tienes que hacer nada.",
  ].join("\n");
  const en = [
    "Hello,",
    "",
    "You have not signed in to JHesclusa for almost a year. To avoid keeping data from abandoned accounts, accounts with 12 months of no activity are closed.",
    "",
    `If you do not sign in before ${d.fechaLimite}, your account will be scheduled for deletion and, after ${d.diasGracia} more days of grace, it will be deleted together with your servers, tokens and data.`,
    "",
    `To keep it, just sign in: ${d.urlPanel}`,
    "You can download your data from “My account” whenever you like.",
    "",
    "If you no longer want it, you do not need to do anything.",
  ].join("\n");
  const asuntoEs = "Tu cuenta de JHesclusa lleva casi un año inactiva";
  const asuntoEn = "Your JHesclusa account has been inactive for almost a year";
  if (idioma === "es") return { asunto: asuntoEs, texto: es };
  if (idioma === "en") return { asunto: asuntoEn, texto: en };
  return {
    asunto: `${asuntoEs} / ${asuntoEn}`,
    texto: `${es}\n\n----------\n\n${en}`,
  };
}
