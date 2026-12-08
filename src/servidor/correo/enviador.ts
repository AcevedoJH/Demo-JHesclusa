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
export interface MensajeCorreo {
  para: string;
  asunto: string;
  /** Texto plano. */
  texto: string;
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
