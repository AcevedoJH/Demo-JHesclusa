/**
 * Envío de correo del panel (invitaciones, verificación…). Hoy el panel NO tiene proveedor de correo: el envío real
 * llegará con BE-17 (formulario de contacto y Worker). Mientras tanto se trabaja contra esta INTERFAZ:
 *
 *  - `EnviadorSinProveedor` (el de ahora) no manda nada y lo dice: `entregado: false`. Quien lo usa debe darle al
 *    titular otra forma de hacer llegar el mensaje (p. ej., el enlace de la invitación, para que lo pase por otro canal).
 *  - Cuando haya proveedor, se escribe otra clase que cumpla `EnviadorCorreo` y se cambia en `arranque.ts`: nada más.
 *
 * El texto de un mensaje NUNCA se registra (lleva enlaces con tokens).
 */
/**
 * Tipo de aviso: lista CERRADA que el Worker de avisos también conoce (doc 39 §2, `KINDS`). Sirve para los
 * límites y las estadísticas del Worker; nunca cambia el contenido. `service_down` es el aviso a una PERSONA de que su servidor lleva rato caído (normal: no usa la reserva ni es solo-titular). `server_down` y `emergency` son emergencias: pueden usar
 * la reserva de los últimos 20 correos del día.
 */
export type TipoAviso =
  | "verify_email"
  | "invitation"
  | "moderation"
  | "password_reset"
  | "inactivity"
  | "new_device"
  | "report_ack"
  | "server_down"
  | "service_down"
  | "emergency"
  | "quota_warning";

export interface MensajeCorreo {
  para: string;
  asunto: string;
  /** Texto plano. Siempre se envía: es la alternativa del HTML y lo que ven los clientes sin formato. */
  texto: string;
  /** Versión con formato (opcional), hecha con `correoHtml()` de `plantillaHtml.ts`. */
  html?: string;
  /** Qué clase de aviso es (obligatorio: cada llamada debe decirlo). */
  tipo: TipoAviso;
  /** Idioma del texto; por defecto `es` (los mensajes bilingües, como el aviso de medida, van como `es`). */
  idioma?: "es" | "en";
}

export interface EnviadorCorreo {
  /** `entregado: true` solo si el proveedor aceptó el mensaje. */
  enviar(mensaje: MensajeCorreo): Promise<{ entregado: boolean }>;
}

export class EnviadorSinProveedor implements EnviadorCorreo {
  async enviar(): Promise<{ entregado: boolean }> {
    return { entregado: false };
  }
}
